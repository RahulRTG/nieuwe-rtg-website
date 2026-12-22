#!/usr/bin/env node
'use strict';
/* Echte proef van de overgang PostgreSQL 16 -> 19, door de ECHTE Compose heen.
 *
 * Geen nagebouwde docker run-regels: elke stap is `docker compose` op
 * docker-compose.yml zelf, in een eigen wegwerpproject, met de images die dat
 * bestand vastpint. De bestaande installatie is de databasedienst zoals hij
 * tot deze overgang in docker-compose.yml stond, draaiend onder dezelfde
 * projectnaam: precies wat de nieuwe Compose op een host aantreft. Hij is
 * gevuld met het schema van de app zelf, aangemaakt door de servercode, en met
 * tabellen die de lastige types raken.
 *
 * Wat hij bewijst:
 *   0. de overgangswacht geeft bij elke stand van de twee volumes zijn eigen code;
 *   1. op een draaiende installatie weigert de voorcontrole zonder iets stil te
 *      leggen, start er geen tweede 16 op dezelfde gegevensmap, en komt de oude
 *      database na een stop ongewijzigd terug; daarna start 19 NIET leeg;
 *   2. het overzetten weigert zolang er nog iemand verbonden is, en bij alles
 *      wat niet mee zou gaan: een rol, een andere database, tabellen in de
 *      database postgres, een instelling per database. Ook een lege bron
 *      weigert. In het nieuwe volume staat dan nog niets;
 *   3. raakt er onderweg iets kwijt (een rij weg, een waarde anders, een rij
 *      dubbel, een index, trigger, functie, standaardwaarde of voorwaarde), dan
 *      ziet de vergelijking dat stuk voor stuk en volgt er geen markering;
 *      evenmin als 19 niet opkomt, de app er niet in zou komen of 19 niet netjes
 *      afsluit;
 *   4. na het overzetten is de inhoud per tabel gelijk, lopen reeksen door,
 *      werken de triggers, en werkt het wachtwoord over het netwerk;
 *   5. een tweede keer overzetten wordt geweigerd en laat 19 met rust;
 *   6. een back-up die nog met 16 is gemaakt, is op 19 terug te zetten;
 *   7. heeft 16 na de overgang nog gedraaid, dan start er niets vanzelf, en is
 *      de stand van 16 daarna alsnog over te zetten;
 *   8. is de oude server niet netjes gestopt, dan blijft zijn slot liggen: de
 *      oude 16 start dan pas na een uitdrukkelijk woord, en herstelt zichzelf;
 *   9. een database op 19 die niet van een poging is, wordt niet gewist; twee
 *      pogingen tegelijk kunnen niet; een poging die met SIGKILL eindigt
 *      blokkeert de start en is veilig te herhalen;
 *  10. een verse installatie komt zonder migratie gewoon op, en het overzetten
 *      laat haar met rust.
 *
 * Alleen eigen wegwerpcontainers, -netwerken en -volumes; geen hostpoorten.
 * Zonder Docker is dit rood. Deze proef draait in de containerjob van CI.
 */
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { randomBytes } = require('node:crypto');

const root = path.join(__dirname, '..');
const naam = 'rtg-pgmigratie-' + process.pid + '-' + randomBytes(4).toString('hex');
const projecten = { bestaand: naam + '-a', afgebroken: naam + '-b', vers: naam + '-c' };
assert.equal(process.argv.length, 2, 'pgmigratieproef.js kent geen argumenten');
const werk = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-pgmigratie-'));
const geheim = path.join(werk, 'postgres_password');
const WACHTWOORD = 'proef-' + randomBytes(12).toString('hex');

// De proef gebruikt wat Compose vastpint, geen eigen kopie van de digests.
const samenstelling = fs.readFileSync(path.join(root, 'docker-compose.yml'), 'utf8');
const imageVan = dienst => {
  const m = samenstelling.match(new RegExp('\\n  ' + dienst + ':\\n    image: (\\S+)\\n'));
  assert.ok(m, 'docker-compose.yml pint geen image voor ' + dienst);
  return m[1];
};
const PG19 = imageVan('postgres'), PG16 = imageVan('postgres16');
assert.match(PG19, /^postgres:19-alpine@sha256:[a-f0-9]{64}$/); assert.match(PG16, /^postgres:16-alpine@sha256:[a-f0-9]{64}$/);
// De Node waarin de servercode straks haar schema aanmaakt: die uit de Dockerfile.
const NODE = [...fs.readFileSync(path.join(root, 'Dockerfile'), 'utf8').matchAll(/^FROM (node:\S+)/gm)].pop()[1];

/* De databasedienst zoals hij tot en met december 2026 in docker-compose.yml
   stond (PostgreSQL 16, gegevens in rtg-pg). Onder dezelfde projectnaam is dat
   de installatie die de nieuwe Compose aantreft. */
const oudeVorm = path.join(werk, 'compose-voor-de-overgang.yml');
const OUDE_VORM = `services:
  postgres:
    image: ${PG16}
    restart: unless-stopped
    security_opt:
      - no-new-privileges:true
    environment:
      POSTGRES_USER: rtg
      POSTGRES_PASSWORD_FILE: /run/secrets/postgres_password
      POSTGRES_DB: rtg
      PGDATA: /var/lib/postgresql/data/pgdata
    secrets:
      - postgres_password
    volumes:
      - rtg-pg:/var/lib/postgresql/data
    networks:
      - data
    shm_size: 256m
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U rtg -d rtg"]
      interval: 2s
      timeout: 5s
      retries: 30
      start_period: 10s
secrets:
  postgres_password:
    file: ${geheim}
networks:
  data:
    internal: true
volumes:
  rtg-pg:
`;

/* Iets laten misgaan op een vast moment. De overlay zet dit omslagje voor
   pg_restore en vacuumdb in de overzetcontainer: het echte programma draait
   gewoon, en daarna gebeurt wat de proef zegt. Zo is te zien of het script een
   verschil werkelijk tegenhoudt; in het script zelf zit geen proefschakelaar. */
const omslag = path.join(werk, 'omslag.sh'), overlay = path.join(werk, 'compose-omslag.yml');
const OMSLAG = `#!/bin/sh
naam="$(basename "$0")"
"/usr/local/bin/$naam" "$@" || exit $?
case "$naam" in
  pg_restore) eval "$PROEF_NA_RESTORE" ;;
  vacuumdb) eval "$PROEF_NA_VACUUM" ;;
esac
`;
const OVERLAY = `services:
  pg-migratie:
    environment:
      PROEF_NA_RESTORE: "\${PROEF_NA_RESTORE:-}"
      PROEF_NA_VACUUM: "\${PROEF_NA_VACUUM:-}"
      POSTGRES_INITDB_ARGS: "\${PROEF_INITDB:-}"
    volumes:
      - ${omslag}:/usr/local/sbin/pg_restore:ro
      - ${omslag}:/usr/local/sbin/vacuumdb:ro
`;

function draai(cmd, a, opties = {}) {
  const { magFalen, ...rest } = opties;
  const r = spawnSync(cmd, a, { cwd: root, encoding: 'utf8', timeout: 600000, maxBuffer: 32 * 1024 * 1024, ...rest });
  if (!magFalen && (r.error || r.status !== 0))
    throw new Error(cmd + ' ' + a.slice(0, 6).join(' ') + ': ' + (r.error?.message || 'code ' + r.status) + '\n' + r.stdout + r.stderr);
  return r;
}
const docker = (a, o) => draai('docker', a, o);
function compose(project, a, { metOverlay, ...opties } = {}) {
  return docker(['compose', '--project-name', project, '--file', 'docker-compose.yml', ...(metOverlay ? ['--file', overlay] : []), ...a], {
    ...opties,
    env: { ...process.env, RTG_POSTGRES_PASSWORD_FILE: geheim, ...(opties.env || {}) }
  });
}
const oud = (project, a, o) => docker(['compose', '--project-name', project, '--file', oudeVorm, ...a], o);
const PROFIEL = ['--profile', 'pg-migratie'];
const PSQL = ['psql', '-X', '-q', '-U', 'rtg', '-At', '-v', 'ON_ERROR_STOP=1'];
const vraag = (project, dienst, query, db = 'rtg') => compose(project,
  [...(dienst === 'postgres16' ? PROFIEL : []), 'exec', '-T', dienst, ...PSQL, '-d', db], { input: query, magFalen: true });
function sql(project, dienst, query, db) {
  const r = vraag(project, dienst, query, db);
  assert.equal(r.status, 0, query.slice(0, 200) + '\n' + r.stdout + r.stderr);
  return r.stdout.trim();
}
const start16 = (project, o) => compose(project, [...PROFIEL, 'up', '--detach', '--wait', '--no-build', 'postgres16'], o);
const stop16 = project => compose(project, [...PROFIEL, 'stop', 'postgres16']);
const log16 = project => compose(project, [...PROFIEL, 'logs', '--no-color', 'postgres16']).stdout;
const start19 = (project, o) => compose(project, ['up', '--detach', '--wait', '--no-build', 'postgres'], o);
const migreer = (project, o) => compose(project, [...PROFIEL, 'run', '--rm', 'pg-migratie'], { magFalen: true, ...o });
const wacht = project => compose(project, ['run', '--rm', '--no-deps', 'pg-overgang'], { magFalen: true });
const draait = (project, dienst) => compose(project, ['ps', '--status', 'running', '--services']).stdout.split('\n').includes(dienst);
const volume = (project, v) => project + '_' + v;
function inVolume(project, v, script, schrijf = false) {
  return docker(['run', '--rm', '--network', 'none', '--entrypoint', 'sh', '-v', volume(project, v) + ':/v' + (schrijf ? '' : ':ro'), PG19, '-c', script],
    { magFalen: true }).stdout.trim();
}
const gemarkeerd = project => inVolume(project, 'rtg-pgdata', 'test -f /v/.rtg-pg16-naar-19 && echo ja || echo nee') === 'ja';
const nieuwIsLeeg = project => inVolume(project, 'rtg-pgdata', 'ls -A /v | wc -l') === '0';
function wachtTot(wat, vraag) {
  for (let i = 0; i < 120; i++) { if (vraag()) return; spawnSync('sleep', ['0.5']); }
  throw new Error('niet bereikt: ' + wat);
}
/* Zoals de app binnenkomt: vanuit een andere container, over het netwerk, met het wachtwoord. */
const overNetwerk = (project, ww, query) => docker(['run', '--rm', '--network', project + '_data', '--entrypoint', 'psql', '-e', 'PGPASSWORD', '-e', 'PGCONNECT_TIMEOUT=10',
  PG19, '-X', '-h', 'postgres', '-U', 'rtg', '-d', 'rtg', '-Atc', query], { magFalen: true, env: { ...process.env, PGPASSWORD: ww } });
const begin = Date.now();
const klaar = tekst => console.log(tekst + ' (' + Math.round((Date.now() - begin) / 1000) + ' s)');

/* Eigen vragen, los van die in het migratiescript: wie zijn eigen som
   overschrijft, bewijst alleen dat hij kan kopieren. Hier de hele tabel, op
   volgorde en aaneen; het script telt per rij. */
const INHOUD = `
set timezone='UTC'; set datestyle='ISO'; set extra_float_digits=3; set bytea_output='hex';
select format('select %L || count(*) || ''|'' || coalesce(md5(string_agg(row(t.*)::text, chr(10) order by row(t.*)::text collate "C")), ''leeg'') from %I t', 'tabel|' || tablename || '|', tablename)
  from pg_tables where schemaname = 'public' order by tablename collate "C" \\gexec
select 'reeks|' || sequencename || '|' || coalesce(last_value, 0) from pg_sequences order by sequencename collate "C";
select 'index|' || indexname from pg_indexes where schemaname = 'public' order by indexname collate "C";
select 'beperking|' || conname || '|' || contype::text from pg_constraint where connamespace = 'public'::regnamespace and contype <> 'n' order by conname collate "C";
select 'trigger|' || tgrelid::regclass::text || '|' || tgname || '|' || tgenabled::text from pg_trigger where not tgisinternal order by 1;
select 'functie|' || proname || '|' || md5(prosrc) from pg_proc where proname = 'auditboek_onveranderlijk';`;
/* De lastige types, en tabellen zonder sleutel: daar kan een rij dubbel staan. De
   laatste heeft namen die samen te lang zijn voor een beperking: PostgreSQL 19
   kapt die af, en de vergelijking van het schema mag daar niet op stranden. */
const VULLING = `
create table klanten (id integer primary key, codenaam text not null unique, profiel jsonb not null, sleutel bytea not null,
  saldo numeric(14,2) not null, sinds timestamptz not null, constraint klanten_saldo_check check (saldo >= 0));
create table boekingen (id serial primary key, klant integer not null references klanten(id), bedrag numeric(12,2) not null, notitie text);
create index boekingen_op_klant on boekingen (klant);
create table jsonwaarden (k text primary key, v jsonb not null);
create table los (a integer, b text);
create table los_twee (a integer, b text);
create table kolom_t (t integer, u text);
create table tabel_met_een_naam_die_samen_met_de_kolom_te_lang_is (kolom_waarvan_de_beperking_wordt_afgekapt integer not null, "Met ""tekens""" text not null);
insert into klanten select g, 'codenaam-' || g, jsonb_build_object('n', g, 'stad', 'Curaçao, Willemstad', 'tags', array['é', '日本', 'ß']),
  decode(md5(g::text), 'hex'), g * 10.25, timestamptz '2026-01-01 00:00:00+00' + g * interval '1 hour' from generate_series(1, 400) g;
insert into boekingen (klant, bedrag, notitie) select 1 + (g % 400), g * 1.5, case when g % 7 = 0 then null else 'regel ' || g end from generate_series(1, 1500) g;
insert into jsonwaarden select 'sleutel/' || g, jsonb_build_object('waarde', repeat('x', 200), 'i', g) from generate_series(1, 300) g;
insert into los select g, 'los ' || g from generate_series(1, 50) g;
insert into los_twee select g, 'los ' || g from generate_series(1, 50) g;
insert into tabel_met_een_naam_die_samen_met_de_kolom_te_lang_is select g, 'x' from generate_series(1, 20) g;
insert into kolom_t select g, 'waarde ' || g from generate_series(1, 50) g;`;
/* Het schema van de app, aangemaakt door de servercode zelf, in dezelfde Node
   als het releaseimage. Alleen de schemafuncties: er draait geen app. */
const APPSCHEMA = `
const url = process.env.RTG_PROEF_DB, server = '/app/server/';
const zak = tekst => { throw new Error(tekst); };
(async () => {
  const { Pool } = require(server + 'pgwire');
  const kluis = { versleutel: x => x, ontsleutel: x => x };
  await require(server + 'pg').maakPg({ merge3: require(server + 'db/merge').merge3, kluis, log: { warn: zak }, url }).schema();
  await require(server + 'pgaccounts').maakPgAccounts({ url }).schema();
  const pool = new Pool({ connectionString: url });
  await require(server + 'db/tx/pgachter')(pool).schema();
  await require(server + 'db/grootboek').init(pool, zak);
  await require(server + 'db/ledengids').init(pool, zak);
  await require(server + 'kern/auditboek/schema').init(pool);
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });`;
const appSchema = project => docker(['run', '--rm', '--interactive', '--network', project + '_data', '--volume', root + ':/app:ro', '--env', 'RTG_PROEF_DB', NODE, 'node', '-'],
  { input: APPSCHEMA, env: { ...process.env, RTG_PROEF_DB: 'postgres://rtg:' + WACHTWOORD + '@postgres:5432/rtg' } });
const APPVULLING = `
insert into kv (key, val, ver, weg) select 'collectie-' || g, repeat(md5(g::text), 30), nextval('kv_ver_seq'), g % 9 = 0 from generate_series(1, 300) g;
insert into economische_boekingen (sleutel, afdruk, antwoord) select 'boeking-' || g, md5(g::text), '{"ok":true}' from generate_series(1, 40) g;
insert into users (id, email_hash, username, password_hash, codename, enc_name, created_at, public_mail_hash)
  select nextval('rtg_id_seq'), md5('m' || g), 'lid' || g, 'hash-' || md5(g::text), 'Codenaam ' || g, 'v1:' || md5('n' || g), '2026-01-01T00:00:00Z', case when g % 3 = 0 then md5('p' || g) end from generate_series(1, 120) g;
insert into supplier_staff (id, supplier_code, name, pin_hash, created_at, member_id)
  select g, 'ZAAK' || g % 5, 'medewerker ' || g, md5(g::text), '2026-01-01T00:00:00Z', case when g % 2 = 0 then 1000000 + g * 1000 end from generate_series(1, 60) g;
insert into intrekking_outbox select 'sleutel-' || g, 'sessie', md5(g::text), 1800000000000 + g from generate_series(1, 10) g;
insert into tx_ledger select case when g % 2 = 0 then 'orders' else 'betalingen' end, 'ref-' || g, 'klant-' || g % 20, 'ZAAK' || g % 5, g % 2 = 0, 'klaar', g * 1.10,
  timestamptz '2026-01-01 00:00:00+00' + g * interval '1 minute', 'v1:' || md5(g::text) from generate_series(1, 800) g;
insert into suppliers_big select 'ZAAK' || g, 'Zaak ' || g, 'restaurant', 'Willemstad' from generate_series(1, 60) g;
insert into member_dir select 'lid-' || g, 'Codenaam ' || g, 'rtg', 'codenaam ' || g from generate_series(1, 120) g;
insert into auditboek select g, timestamptz '2026-01-01 00:00:00+00' + g * interval '1 second', 'inlog', 'toegang', 'lid:x', '{"nr":' || g || ',"plaats":"Curaçao"}',
  case when g > 1 then md5((g - 1)::text) end, md5(g::text) from generate_series(1, 400) g;
insert into auditboek_checkpoint values (0, md5('0'), timestamptz '2026-01-01 00:00:00+00', 'begin', 1);
insert into auditboek_anker values (1, 400, md5('400'), timestamptz '2026-01-02 00:00:00+00', 'verklaring', '[]');`;

/* Een installatie zoals zij er nu bij staat: de oude dienst draait en is gevuld. */
const oudAntwoord = (project, query) => oud(project, ['exec', '-T', 'postgres', ...PSQL, '-d', 'rtg'], { input: query }).stdout.trim();
function bestaandeInstallatie(project) {
  oud(project, ['up', '--detach', '--wait', 'postgres']);
  oudAntwoord(project, VULLING);
  appSchema(project);
  oudAntwoord(project, APPVULLING);
  return oudAntwoord(project, INHOUD);
}
const tabellenVan = inhoud => inhoud.split('\n').filter(r => r.startsWith('tabel|')).map(r => r.split('|'));

/* De standen van de twee volumes, en wat de wacht erop hoort te zeggen. Het getal
   is de volgorde waarin de bestanden zijn geschreven; de markering is steeds 2. */
const MERK = 'nieuw/.rtg-pg16-naar-19', BEZIG = MERK + '.bezig', OPTS = 'oud/pgdata/postmaster.opts';
const STANDEN = {
  vers: [0, /verse installatie/, {}],
  'vers-in-gebruik': [0, /verse installatie/, { 'nieuw/19/docker/PG_VERSION': 1 }],
  'niet-overgezet': [78, /--profile pg-migratie run --rm pg-migratie/, { 'oud/pgdata/PG_VERSION': 1, [OPTS]: 1 }],
  'cluster-in-de-wortel': [78, /Verplaats ze eerst naar de map pgdata/, { 'oud/PG_VERSION': 1, 'oud/postmaster.opts': 1 }],
  'oud-onleesbaar': [78, /GEWEIGERD/, { 'oud/PG_VERSION': 1 }],
  'eigen-19-naast-16': [78, /niet van een migratie is/, { 'oud/pgdata/PG_VERSION': 1, 'nieuw/19/docker/PG_VERSION': 1 }],
  afgebroken: [78, /migratie naar PostgreSQL 19 is afgebroken[\s\S]*Opnieuw draaien is veilig/, { 'oud/pgdata/PG_VERSION': 1, [BEZIG]: 1, 'nieuw/19/docker/PG_VERSION': 1 }],
  'afgebroken-en-oud-weg': [78, /zet een back-up terug/, { [BEZIG]: 1, 'nieuw/19/docker/PG_VERSION': 1 }],
  afgerond: [0, /is afgerond; de database mag starten/, { 'oud/pgdata/PG_VERSION': 1, [OPTS]: 1, [MERK]: 2 }],
  'afgerond-en-bezig-bleef-staan': [0, /is afgerond/, { 'oud/pgdata/PG_VERSION': 1, [OPTS]: 1, [MERK]: 2, [BEZIG]: 1 }],
  'afgerond-en-oud-weg': [0, /is afgerond/, { [MERK]: 2 }],
  '16-draaide-daarna': [79, /PostgreSQL 16 heeft daarna nog gedraaid/, { 'oud/pgdata/PG_VERSION': 1, [OPTS]: 3, [MERK]: 2 }],
  '16-draaide-daarna-in-de-wortel': [79, /PostgreSQL 16 heeft daarna nog gedraaid/, { 'oud/PG_VERSION': 1, 'oud/postmaster.opts': 3, [MERK]: 2 }],
  'niet-te-zien-of-16-draaide': [79, /of dat is niet te zien/, { 'oud/pgdata/PG_VERSION': 1, [MERK]: 2 }]
};
function wachtBijElkeStand() {
  const standen = path.join(werk, 'standen');
  for (const [stand, [, , bestanden]] of Object.entries(STANDEN)) {
    for (const map of ['oud', 'nieuw']) fs.mkdirSync(path.join(standen, stand, map), { recursive: true });
    for (const [rel, volgorde] of Object.entries(bestanden)) {
      const pad = path.join(standen, stand, rel), tijd = new Date(Date.UTC(2026, 11, volgorde));
      fs.mkdirSync(path.dirname(pad), { recursive: true });
      fs.writeFileSync(pad, rel.endsWith('PG_VERSION') ? '16\n' : '');
      fs.utimesSync(pad, tijd, tijd);
    }
  }
  fs.chmodSync(path.join(standen, 'oud-onleesbaar', 'oud'), 0o700);
  // Als de gebruiker en met de shell waaronder de wacht in Compose draait.
  const uit = docker(['run', '--rm', '--network', 'none', '--user', '70:70', '--cap-drop', 'ALL', '--read-only', '--entrypoint', 'sh',
    '--volume', standen + ':/standen:ro', '--volume', path.join(root, 'scripts/docker/pg-overgang.sh') + ':/wacht:ro', PG19, '-c',
    'for s in /standen/*; do code=0; tekst="$(RTG_PG_OUD_DIR="$s/oud" RTG_PG_NIEUW_DIR="$s/nieuw" sh /wacht 2>&1)" || code=$?; echo "${s##*/}|$code|"$tekst; done']).stdout;
  const antwoorden = Object.fromEntries(uit.trim().split('\n').map(r => [r.split('|')[0], r]));
  for (const [stand, [code, meldt]] of Object.entries(STANDEN)) {
    assert.ok(antwoorden[stand]?.startsWith(stand + '|' + code + '|'), stand + ' hoort code ' + code + ' te geven: ' + antwoorden[stand]);
    assert.match(antwoorden[stand], meldt);
  }
}

(async () => {
  try {
    docker(['info']);
    fs.writeFileSync(geheim, WACHTWOORD + '\n', { mode: 0o644 });
    fs.writeFileSync(oudeVorm, OUDE_VORM);
    fs.writeFileSync(omslag, OMSLAG, { mode: 0o755 });
    fs.writeFileSync(overlay, OVERLAY);
    console.log('Van ' + PG16 + '\nnaar ' + PG19);

    // 0. De wacht, bij elke stand die de volumes kunnen hebben.
    wachtBijElkeStand();
    klaar('0. de overgangswacht geeft bij elk van de ' + Object.keys(STANDEN).length + ' standen zijn eigen code en melding');

    /* ---------- A: een bestaande installatie, zoals zij nu draait ---------- */
    const a = projecten.bestaand;
    const voor = bestaandeInstallatie(a);
    for (const t of ['klanten', 'kv', 'users', 'supplier_staff', 'tx_ledger', 'member_dir', 'economische_boekingen', 'auditboek'])
      assert.match(voor, new RegExp('^tabel\\|' + t + '\\|[1-9]', 'm'), t + ' hoort in de bron te staan, met rijen');
    assert.match(voor, /^trigger\|auditboek\|auditboek_wijzig\|O$/m); assert.match(voor, /^index\|idx_staff_actief_lid$/m);
    assert.match(oudAntwoord(a, 'show server_version_num'), /^16\d{4}$/, 'de bron is echt PostgreSQL 16');

    // 1a. De voorcontrole van de uitrol: weigert met code 78, en legt niets stil.
    const vooraf = wacht(a);
    assert.equal(vooraf.status, 78, vooraf.stdout + vooraf.stderr);
    assert.match(vooraf.stdout + vooraf.stderr, /GEWEIGERD/);
    assert.equal(oudAntwoord(a, INHOUD), voor, 'de draaiende database merkt niets van de voorcontrole');

    // 1b. Geen tweede server op dezelfde gegevensmap zolang de oude nog draait.
    const dubbel = start16(a, { magFalen: true });
    assert.notEqual(dubbel.status, 0, 'een tweede PostgreSQL 16 op dezelfde gegevensmap mag niet opkomen');
    assert.match(log16(a), /GEWEIGERD: in het oude volume ligt een postmaster\.pid/);
    const teVroeg = migreer(a);
    assert.notEqual(teVroeg.status, 0, 'overzetten terwijl de oude database nog draait mag niet beginnen');
    assert.equal(gemarkeerd(a), false);
    assert.equal(oudAntwoord(a, INHOUD), voor, 'de draaiende database is niet geraakt');
    compose(a, [...PROFIEL, 'rm', '--stop', '--force', 'postgres16']);

    // 1c. De terugweg. `docker compose start` kan het niet: dat eist de wacht van de
    //     NIEUWE dienst en weigert de oude container dus te starten. De container
    //     zelf weer aanzetten kan wel, en laat hem zoals hij was. Daarop leunt het
    //     uitrolscript als het overzetten mislukt.
    const oudeContainer = compose(a, ['ps', '--quiet', 'postgres']).stdout.trim();
    assert.match(oudeContainer, /^[a-f0-9]{64}$/, 'de nieuwe Compose ziet de draaiende oude container');
    compose(a, ['stop', 'postgres']);
    assert.notEqual(compose(a, ['start', 'postgres'], { magFalen: true }).status, 0, 'compose start hoort de oude container niet langs de wacht te krijgen');
    docker(['start', oudeContainer]);
    wachtTot('de oude database is terug', () => oud(a, ['exec', '-T', 'postgres', 'pg_isready', '-U', 'rtg', '-d', 'rtg'], { magFalen: true }).status === 0);
    assert.match(oudAntwoord(a, 'show server_version_num'), /^16\d{4}$/, 'na stop en start draait dezelfde PostgreSQL 16');
    assert.equal(oudAntwoord(a, INHOUD), voor, 'met dezelfde inhoud');
    compose(a, ['stop', 'postgres']);

    // 1d. Zonder overzetten start 19 niet: de wacht weigert, en er komt geen lege database.
    const geweigerd = start19(a, { magFalen: true });
    assert.notEqual(geweigerd.status, 0, 'compose up hoort te mislukken zolang er 16-gegevens liggen');
    assert.equal(draait(a, 'postgres'), false, 'PostgreSQL 19 mag niet leeg naast de oude gegevens draaien');
    const wachtlog = compose(a, ['logs', '--no-color', 'pg-overgang']).stdout;
    assert.match(wachtlog, /GEWEIGERD/); assert.match(wachtlog, /--profile pg-migratie run --rm pg-migratie/);
    assert.equal(nieuwIsLeeg(a), true, 'de wacht schrijft niets in het nieuwe volume');
    klaar('1. draaiende installatie: voorcontrole weigert zonder iets stil te leggen, geen tweede server, de oude komt terug, 19 start niet leeg');

    // 2. Weigeren voor er iets is geschreven: code 78, en een nieuw volume dat nog leeg is.
    const weigertVooraf = melding => {
      const r = migreer(a);
      assert.equal(r.status, 78, r.stdout + r.stderr);
      assert.match(r.stderr, melding);
      assert.equal(nieuwIsLeeg(a), true, 'een weigering vooraf schrijft niets in het nieuwe volume');
    };
    start16(a);
    assert.equal(sql(a, 'postgres16', INHOUD), voor, 'de oude gegevens zijn bereikbaar voor het overzetten');
    // 2a. Nog iemand verbonden.
    const slapers = "from pg_stat_activity where query like 'select pg_sleep%' and pid <> pg_backend_pid()";
    const zonderSlapers = () => {
      sql(a, 'postgres16', 'select pg_terminate_backend(pid) ' + slapers);
      wachtTot('de verbinding is weg', () => sql(a, 'postgres16', "select count(*) from pg_stat_activity where datname = current_database() and pid <> pg_backend_pid() and backend_type = 'client backend'") === '0');
    };
    compose(a, [...PROFIEL, 'exec', '--detach', 'postgres16', 'psql', '-U', 'rtg', '-d', 'rtg', '-c', 'select pg_sleep(600)']);
    wachtTot('de open verbinding', () => sql(a, 'postgres16', 'select count(*) ' + slapers) === '1');
    weigertVooraf(/nog iemand met de oude database verbonden/);
    zonderSlapers();
    // 2b. Een rol die niet mee zou gaan. Het advies uit de melding is uitvoerbaar, ook als de rol rechten heeft.
    sql(a, 'postgres16', 'create role meelezer login; grant select on klanten to meelezer');
    weigertVooraf(/extra rollen \(meelezer\)[\s\S]*reassign owned by \.\.\. to rtg; drop owned by \.\.\.; drop role \.\.\./);
    sql(a, 'postgres16', 'reassign owned by meelezer to rtg; drop owned by meelezer; drop role meelezer');
    // 2c. Een andere database in dezelfde server, en tabellen in de database postgres.
    sql(a, 'postgres16', 'create database tweede');
    weigertVooraf(/andere databases \(tweede\)/);
    sql(a, 'postgres16', 'drop database tweede');
    sql(a, 'postgres16', 'create table vergeten (x integer)', 'postgres');
    weigertVooraf(/in de database postgres van de oude server staan eigen tabellen/);
    sql(a, 'postgres16', 'drop table vergeten', 'postgres');
    // 2d. Een instelling per database.
    sql(a, 'postgres16', "alter database rtg set work_mem = '32MB'");
    weigertVooraf(/1 instelling\(en\) per database of rol/);
    sql(a, 'postgres16', 'alter database rtg reset all');
    // 2e. Een lege bron: leeg vergeleken met leeg is gelijk, en zou dus gemarkeerd worden.
    sql(a, 'postgres16', 'alter database rtg rename to opzij', 'postgres');
    sql(a, 'postgres16', 'create database rtg', 'postgres');
    weigertVooraf(/heeft geen enkele tabel/);
    sql(a, 'postgres16', 'drop database rtg', 'postgres');
    sql(a, 'postgres16', 'alter database opzij rename to rtg', 'postgres');
    klaar('2. overzetten weigert, en schrijft niets: open verbinding, extra rol, andere database, tabellen in postgres, instelling per database, lege bron');

    // 3. Er gaat onderweg iets mis: geen markering, en een code die zegt wat er was.
    const gaatMis = (code, env, ...meldingen) => {
      const r = migreer(a, { metOverlay: true, env });
      assert.equal(r.status, code, r.stdout + r.stderr);
      for (const m of meldingen) assert.match(r.stderr, m);
      assert.doesNotMatch(r.stdout, /AFGEROND/);
      assert.equal(gemarkeerd(a), false, 'zonder gelijke uitkomst komt er geen markering');
    };
    const naRestore = query => ({ PROEF_NA_RESTORE: "psql -X -q -v ON_ERROR_STOP=1 <<'EINDE'\n" + query + '\nEINDE' });
    // 3a. De inhoud. Elke tabel verschilt op een eigen manier, en elk verschil hoort er te staan.
    const verschilt = tabel => new RegExp('-tabel\\|public\\.' + tabel + '\\|[\\s\\S]*\\+tabel\\|public\\.' + tabel + '\\|');
    gaatMis(65, naRestore(`delete from boekingen where id = 7;
update klanten set saldo = saldo + 0.01 where id = 3;
insert into los select * from los where a = 5;
delete from los_twee where a = 4; insert into los_twee select * from los_twee where a = 5;
update kolom_t set u = 'anders' where t = 9;
select setval('boekingen_id_seq', 3);`), /de inhoud verschilt tussen 16 en 19/, /-reeks\|public\.boekingen_id_seq\|1500/,
      verschilt('boekingen'), verschilt('klanten'), verschilt('los'), verschilt('los_twee'), verschilt('kolom_t'));
    // 3b. Het schema, met dezelfde rijen.
    gaatMis(65, naRestore(`drop index boekingen_op_klant;
drop trigger auditboek_wijzig on auditboek;
create or replace function auditboek_onveranderlijk() returns trigger as $f$ begin return old; end $f$ language plpgsql;
alter table users alter column sessies_vanaf drop default;
alter table klanten alter column codenaam drop not null;
drop index idx_staff_actief_lid; create unique index idx_staff_actief_lid on supplier_staff (supplier_code, member_id);
alter table klanten drop constraint klanten_saldo_check, add constraint klanten_saldo_check check (saldo > -1);
alter sequence rtg_id_seq increment by 1;`), /het schema verschilt tussen 16 en 19/,
      /-CREATE INDEX boekingen_op_klant/, /-CREATE TRIGGER auditboek_wijzig /, /- +RAISE EXCEPTION 'auditboek is append-only/, /- +sessies_vanaf bigint DEFAULT 0/,
      /- +codenaam text NOT NULL/, /-CREATE UNIQUE INDEX idx_staff_actief_lid .* WHERE /, /- +CONSTRAINT klanten_saldo_check CHECK \(\(saldo >= /, /- +INCREMENT BY 1000/);
    // 3c. Iemand komt tijdens het overzetten bij de oude database binnen.
    gaatMis(65, { PROEF_NA_RESTORE: "psql -X --host=postgres16 --command='select pg_sleep(600)' >/dev/null 2>&1 & sleep 1" }, /tijdens het overzetten heeft iemand met de oude database verbonden/);
    zonderSlapers();
    // 3d. Een cluster waar de app over het netwerk niet in kan: alles gelijk, en toch niet klaar.
    gaatMis(70, { PROEF_NA_RESTORE: `sed -i '/^host all all all/d' "$PGDATA/pg_hba.conf"` }, /geeft over het netwerk geen toegang tot PostgreSQL 19/);
    // 3e. PostgreSQL 19 sneuvelt na de vergelijking.
    gaatMis(70, { PROEF_NA_VACUUM: 'kill -9 "$(head -n 1 "$PGDATA/postmaster.pid")"' }, /PostgreSQL 19 sloot niet netjes af/);
    // 3f. PostgreSQL 19 komt helemaal niet op.
    gaatMis(70, { PROEF_INITDB: '--deze-optie-bestaat-niet' }, /PostgreSQL 19 kwam niet op in het nieuwe volume/);
    const naFouten = wacht(a);
    assert.equal(naFouten.status, 78, naFouten.stdout + naFouten.stderr);
    assert.equal(sql(a, 'postgres16', INHOUD), voor, 'de oude database is door de mislukte pogingen niet veranderd');
    klaar('3. elk verschil in inhoud of schema wordt gezien, en zonder toegang voor de app of een nette afsluiting komt er geen markering');

    // Een back-up zoals de back-upcontainer hem tot nu toe maakte: pg_dump 16, dezelfde vlaggen als backup.sh.
    const oudeBackup = compose(a, [...PROFIEL, 'exec', '-T', 'postgres16', 'pg_dump', '-U', 'rtg', '-d', 'rtg',
      '--format=custom', '--compress=6', '--no-owner', '--no-privileges'], { encoding: 'buffer' }).stdout;
    assert.ok(oudeBackup.length > 1000 && oudeBackup.subarray(0, 5).toString() === 'PGDMP', 'de dump van 16 is een echte custom-dump');

    // 4. Overzetten. Een ALTER SYSTEM-instelling gaat niet mee en wordt gemeld, zonder de waarde.
    sql(a, 'postgres16', "alter system set work_mem = '64MB'");
    const over = migreer(a);
    assert.equal(over.status, 0, over.stdout + over.stderr);
    const tabellen = tabellenVan(voor);
    assert.ok(over.stdout.includes('gelijk aan beide kanten: ' + tabellen.length + ' tabel(len), ' + tabellen.reduce((n, t) => n + Number(t[2]), 0) + ' rij(en)'), over.stdout);
    assert.match(over.stdout, /AFGEROND/); assert.match(over.stdout, /ALTER SYSTEM \(work_mem\)/); assert.doesNotMatch(over.stdout, /64MB/);
    assert.equal(inVolume(a, 'rtg-pgdata', 'ls -A /v | sort | tr "\\n" " "'), '.rtg-pg16-naar-19 19', 'er blijft een markering over en geen bezig-merk');
    assert.equal(sql(a, 'postgres16', INHOUD), voor, 'de oude database is door het overzetten niet veranderd');
    const nogEens = migreer(a);
    assert.equal(nogEens.status, 78, nogEens.stdout + nogEens.stderr);
    assert.match(nogEens.stderr, /al gemigreerd/);
    stop16(a);
    start19(a);
    assert.match(sql(a, 'postgres', 'show server_version_num'), /^19\d{4}$/, 'de database draait nu op PostgreSQL 19');
    assert.equal(sql(a, 'postgres', INHOUD), voor, 'inhoud, reeksen, sleutels, indexen en triggers zijn gelijk na het overzetten');
    assert.equal(sql(a, 'postgres', 'insert into boekingen (klant, bedrag) values (1, 1) returning id'), '1501', 'de reeks loopt door waar hij was');
    const wissen = vraag(a, 'postgres', 'delete from auditboek where nr = 1');
    assert.notEqual(wissen.status, 0); assert.match(wissen.stderr, /auditboek is append-only/, 'de trigger houdt op 19 nog steeds een regel van het auditboek vast');
    appSchema(a); // de nieuwe release maakt haar schema bij de start opnieuw aan; dat mag op 19 niet stuklopen
    // Het wachtwoord uit het geheim werkt over het netwerk (scram), een fout wachtwoord niet.
    assert.equal(overNetwerk(a, WACHTWOORD, 'select count(*) from klanten').stdout.trim(), '400');
    assert.notEqual(overNetwerk(a, 'fout-' + WACHTWOORD, 'select 1').status, 0, 'een fout wachtwoord komt er niet in');
    klaar('4. overgezet: inhoud per tabel gelijk, reeks loopt door, triggers werken, wachtwoord werkt over het netwerk');

    // 5. Een tweede keer overzetten zou nieuwere gegevens overschrijven: geweigerd. De oude
    //    server komt er ook niet meer voor op, zodat de wacht 19 daarna gewoon laat starten.
    compose(a, ['stop', 'postgres']);
    const opnieuw = migreer(a);
    assert.notEqual(opnieuw.status, 0, opnieuw.stdout + opnieuw.stderr);
    assert.match(log16(a), /GEWEIGERD: de overgang naar PostgreSQL 19 is al afgerond/);
    start19(a);
    assert.equal(sql(a, 'postgres', 'select count(*) from boekingen'), '1501', 'de rij van na het overzetten staat er nog');
    klaar('5. een tweede keer overzetten wordt geweigerd; 19 blijft de bron');

    // 6. De back-ups van voor de overgang blijven bruikbaar: pg_restore 19 leest de dump
    //    van 16, met de vlaggen van herstel.sh, in een database ernaast.
    sql(a, 'postgres', 'create database terugzet', 'postgres');
    compose(a, ['exec', '-T', 'postgres', 'pg_restore', '-U', 'rtg', '--exit-on-error', '--no-owner', '--no-privileges', '--dbname=terugzet'],
      { input: oudeBackup, encoding: 'buffer' });
    assert.equal(sql(a, 'postgres', INHOUD, 'terugzet'), voor, 'de teruggezette back-up van 16 is gelijk aan de oude database');
    sql(a, 'postgres', 'drop database terugzet', 'postgres');
    klaar('6. een back-up die met PostgreSQL 16 is gemaakt, is op 19 terug te zetten');

    // 7. Terug naar 16, en daarna weer vooruit. De rijen die 16 er intussen bij kreeg staan
    //    niet in 19: er start niets vanzelf, en er wordt niets vanzelf overgezet.
    compose(a, ['stop', 'postgres']);
    oud(a, ['up', '--detach', '--wait', 'postgres']);
    assert.equal(oudAntwoord(a, "insert into klanten select 401, 'na-de-terugkeer', profiel, sleutel, saldo, sinds from klanten where id = 1 returning id"), '401');
    oud(a, ['stop', 'postgres']);
    const tweeBronnen = wacht(a);
    assert.equal(tweeBronnen.status, 79, tweeBronnen.stdout + tweeBronnen.stderr);
    assert.match(tweeBronnen.stdout + tweeBronnen.stderr, /PostgreSQL 16 heeft daarna nog gedraaid/);
    assert.notEqual(start19(a, { magFalen: true }).status, 0, '19 mag niet stil op de oudere stand opkomen');
    assert.equal(draait(a, 'postgres'), false);
    assert.notEqual(migreer(a).status, 0, 'en er wordt niets vanzelf overgezet');
    // De mens kiest de stand van 16: de gestopte containers houden het nieuwe volume vast en gaan eerst weg.
    compose(a, [...PROFIEL, 'rm', '--stop', '--force', 'postgres', 'postgres16', 'pg-overgang']);
    docker(['volume', 'rm', volume(a, 'rtg-pgdata')]);
    const alsnog = migreer(a);
    assert.equal(alsnog.status, 0, alsnog.stdout + alsnog.stderr);
    compose(a, [...PROFIEL, 'rm', '--stop', '--force', 'postgres16']);
    start19(a);
    assert.equal(sql(a, 'postgres', "select (select count(*) from klanten where id = 401) || ',' || (select count(*) from boekingen)"), '1,1500', 'de stand van 16 is overgenomen, die van 19 is vervallen');
    compose(a, ['stop', 'postgres']);
    klaar('7. heeft 16 na de overgang nog gedraaid, dan start er niets vanzelf; de gekozen stand is daarna over te zetten');

    /* ---------- B: niet netjes gestopt, en een afgebroken poging ---------- */
    const b = projecten.afgebroken;
    const voorKlap = bestaandeInstallatie(b);
    // 8. Niet netjes gestopt (stroom weg, SIGKILL): het slot blijft liggen terwijl er niets meer draait.
    oud(b, ['kill', 'postgres']);
    wachtTot('de oude container is weg', () => !draait(b, 'postgres'));
    const metSlot = start16(b, { magFalen: true });
    assert.notEqual(metSlot.status, 0, 'met een achtergebleven slot hoort de oude 16 niet vanzelf te starten');
    assert.match(log16(b), /RTG_PG16_SLOT_IS_VERLATEN=ja/);
    compose(b, [...PROFIEL, 'rm', '--stop', '--force', 'postgres16']);
    start16(b, { env: { RTG_PG16_SLOT_IS_VERLATEN: 'ja' } });
    // Na een harde stop mag een reeks VOORUIT zijn gesprongen (PostgreSQL legt reekswaarden
    // per 32 vooruit vast); terug mag nooit, en aan de rijen mag niets veranderd zijn.
    const voorB = sql(b, 'postgres16', INHOUD);
    const zonderReeks = t => t.split('\n').filter(r => !r.startsWith('reeks|')).join('\n');
    const reeksen = t => Object.fromEntries(t.split('\n').filter(r => r.startsWith('reeks|')).map(r => [r.split('|')[1], Number(r.split('|')[2])]));
    assert.equal(zonderReeks(voorB), zonderReeks(voorKlap), 'na het uitdrukkelijke woord herstelt 16 zichzelf, met dezelfde inhoud');
    for (const [r, stand] of Object.entries(reeksen(voorKlap))) assert.ok(reeksen(voorB)[r] >= stand, r + ' mag na herstel niet zijn teruggelopen');
    klaar('8. een achtergebleven slot: de oude 16 start pas na een uitdrukkelijk woord, en heeft dan alles nog');

    // 9a. In het nieuwe volume staat een echte 19-database die niet van een poging is: die blijft.
    docker(['run', '--rm', '--detach', '--name', naam + '-eigen', '--network', 'none',
      '-e', 'POSTGRES_USER=rtg', '-e', 'POSTGRES_PASSWORD_FILE=/geheim', '-e', 'POSTGRES_DB=rtg', '-v', geheim + ':/geheim:ro',
      '-v', volume(b, 'rtg-pgdata') + ':/var/lib/postgresql', PG19, 'postgres', '-c', 'listen_addresses=']);
    // De tijdelijke server van het aanmaken telt niet: pas de echte is proces 1.
    wachtTot('de eigen 19-database', () =>
      docker(['exec', naam + '-eigen', 'sh', '-c', 'test "$(head -n 1 /var/lib/postgresql/19/docker/postmaster.pid)" = 1'], { magFalen: true }).status === 0
      && docker(['exec', naam + '-eigen', 'psql', '-X', '-U', 'rtg', '-d', 'rtg', '-c', 'create table if not exists van_een_mens (x int)'], { magFalen: true }).status === 0);
    docker(['stop', naam + '-eigen']);
    const afdruk = () => inVolume(b, 'rtg-pgdata', 'cd /v && find . -type f -exec md5sum {} + | sort | md5sum');
    const eigen = afdruk();
    const eigenBlijft = migreer(b);
    assert.equal(eigenBlijft.status, 78, eigenBlijft.stdout + eigenBlijft.stderr);
    assert.match(eigenBlijft.stderr, /niet van een afgebroken migratie is/);
    assert.equal(afdruk(), eigen, 'de database die er stond is bestand voor bestand gelijk gebleven');
    inVolume(b, 'rtg-pgdata', 'rm -rf /v/19', true);

    // 9b. Twee tegelijk. De eerste blijft na het terugzetten hangen; de tweede wordt geweigerd.
    const eerste = naam + '-eerste';
    compose(b, [...PROFIEL, 'run', '--detach', '--name', eerste, 'pg-migratie'], { metOverlay: true, env: { PROEF_NA_RESTORE: 'touch /tmp/hangt; sleep 600' } });
    wachtTot('de eerste poging hangt', () => docker(['exec', eerste, 'test', '-e', '/tmp/hangt'], { magFalen: true }).status === 0);
    const tweede = migreer(b);
    assert.equal(tweede.status, 75, tweede.stdout + tweede.stderr);
    assert.match(tweede.stderr, /er loopt al een overzetting/);
    assert.equal(docker(['exec', eerste, 'psql', '-X', '-U', 'rtg', '-d', 'rtg', '-Atc', 'select count(*) from klanten']).stdout.trim(), '400', 'de lopende poging is niet geraakt');

    // 9c. De eerste eindigt met SIGKILL, en van haar cluster rest alleen PG_VERSION: de stand
    //     die een poging achterlaat die vroeg in het aanmaken stierf. De entrypoint slaat het
    //     aanmaken dan over; een herhaling begint daarom met een lege versiemap.
    docker(['kill', eerste]);
    docker(['rm', '--force', eerste]);
    inVolume(b, 'rtg-pgdata', 'find /v/19/docker -mindepth 1 -maxdepth 1 ! -name PG_VERSION -exec rm -rf {} +', true);
    assert.equal(inVolume(b, 'rtg-pgdata', 'ls -A /v/19/docker'), 'PG_VERSION');
    assert.equal(gemarkeerd(b), false);
    assert.notEqual(start19(b, { magFalen: true }).status, 0, 'een afgebroken poging mag de database niet laten starten');
    assert.match(compose(b, ['logs', '--no-color', 'pg-overgang']).stdout, /eerdere migratie naar PostgreSQL 19 is afgebroken/);
    assert.equal(draait(b, 'postgres'), false);
    const herhaald = migreer(b);
    assert.equal(herhaald.status, 0, herhaald.stdout + herhaald.stderr);
    stop16(b);
    start19(b);
    assert.equal(sql(b, 'postgres', INHOUD), voorB);
    assert.equal(overNetwerk(b, WACHTWOORD, 'select count(*) from klanten').stdout.trim(), '400', 'na een herhaling komt de app er over het netwerk in');
    klaar('9. een database die niet van een poging is blijft staan, twee pogingen tegelijk kan niet, en na een SIGKILL is herhalen veilig');

    /* ---------- C: een verse installatie ---------- */
    const c = projecten.vers;
    start19(c);
    assert.match(sql(c, 'postgres', 'show server_version_num'), /^19\d{4}$/);
    assert.match(compose(c, ['logs', '--no-color', 'pg-overgang']).stdout, /verse installatie/);
    assert.equal(sql(c, 'postgres', 'select current_user'), 'rtg');
    // Overzetten heeft hier geen bron. Het mag er ook geen maken en de levende database niet
    // raken: niet terwijl zij draait, en niet als zij stilstaat.
    sql(c, 'postgres', "create table klanten (id integer primary key); insert into klanten select generate_series(1, 5000)");
    for (const stand of ['draaiend', 'gestopt']) {
      if (stand === 'gestopt') compose(c, ['stop', 'postgres']);
      const r = migreer(c);
      assert.notEqual(r.status, 0, stand + ': er valt niets over te zetten\n' + r.stdout + r.stderr);
      assert.match(log16(c), /GEWEIGERD: in het oude volume staan geen PostgreSQL 16-gegevens/);
      assert.equal(inVolume(c, 'rtg-pg', 'ls -A /v | wc -l'), '0', stand + ': de oude dienst mag geen nieuwe cluster aanmaken');
      assert.equal(gemarkeerd(c), false);
    }
    start19(c);
    assert.equal(sql(c, 'postgres', 'select count(*) from klanten'), '5000', 'de levende database staat er nog');
    klaar('10. een verse installatie komt zonder migratie op PostgreSQL 19 op, en het overzetten laat haar met rust');

    console.log('\nPG-MIGRATIEPROEF GESLAAGD: 16 -> 19 door de echte Compose heen');
  } finally {
    docker(['rm', '--force', naam + '-eigen', naam + '-eerste'], { magFalen: true });
    for (const p of Object.values(projecten)) {
      compose(p, [...PROFIEL, 'down', '--volumes', '--remove-orphans', '--timeout', '5'], { magFalen: true });
      // Een volume dat de proef zelf vooraf aanmaakte, ruimt `down` niet altijd op.
      docker(['volume', 'rm', '--force', volume(p, 'rtg-pg'), volume(p, 'rtg-pgdata')], { magFalen: true });
    }
    fs.rmSync(werk, { recursive: true, force: true });
  }
})().catch(e => { console.error(e.stack || e); process.exit(1); });
