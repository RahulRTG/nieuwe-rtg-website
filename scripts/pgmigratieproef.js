#!/usr/bin/env node
'use strict';
/* Echte proef van de overgang PostgreSQL 16 -> 19, door de ECHTE Compose heen.
 *
 * Geen nagebouwde docker run-regels: elke stap is `docker compose` op
 * docker-compose.yml zelf, in een eigen wegwerpproject, met de images die dat
 * bestand vastpint. De bestaande installatie is de databasedienst zoals hij
 * tot deze overgang in docker-compose.yml stond, draaiend onder dezelfde
 * projectnaam: precies wat de nieuwe Compose op een host aantreft.
 *
 * Wat hij bewijst:
 *   1. op een draaiende installatie weigert de voorcontrole zonder iets stil te
 *      leggen, start er geen tweede 16 op dezelfde gegevensmap, en komt de oude
 *      database na een stop ongewijzigd terug; daarna start 19 NIET leeg;
 *   2. het overzetten weigert zolang er nog iemand verbonden is, en als er
 *      rollen zijn die niet mee zouden gaan -- zonder iets te markeren;
 *   3. na het overzetten is de inhoud per tabel gelijk, lopen reeksen door,
 *      en werkt het wachtwoord over het netwerk;
 *   4. een tweede keer overzetten wordt geweigerd en laat 19 met rust;
 *   5. een back-up die nog met 16 is gemaakt, is op 19 terug te zetten;
 *   6. is de oude server niet netjes gestopt, dan blijft zijn slot liggen: de
 *      oude 16 start dan pas na een uitdrukkelijk woord, en herstelt zichzelf;
 *   7. een afgebroken poging blokkeert de start en is veilig te herhalen;
 *   8. een verse installatie komt zonder migratie gewoon op.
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

function draai(cmd, a, opties = {}) {
  const { magFalen, ...rest } = opties;
  const r = spawnSync(cmd, a, { cwd: root, encoding: 'utf8', timeout: 600000, maxBuffer: 32 * 1024 * 1024, ...rest });
  if (!magFalen && (r.error || r.status !== 0))
    throw new Error(cmd + ' ' + a.slice(0, 6).join(' ') + ': ' + (r.error?.message || 'code ' + r.status) + '\n' + r.stdout + r.stderr);
  return r;
}
const docker = (a, o) => draai('docker', a, o);
function compose(project, a, opties = {}) {
  return docker(['compose', '--project-name', project, '--file', 'docker-compose.yml', ...a], {
    ...opties,
    env: { ...process.env, RTG_POSTGRES_PASSWORD_FILE: geheim, ...(opties.env || {}) }
  });
}
const oud = (project, a, o) => docker(['compose', '--project-name', project, '--file', oudeVorm, ...a], o);
const PSQL = ['psql', '-X', '-q', '-U', 'rtg', '-At', '-v', 'ON_ERROR_STOP=1'];
const sql = (project, dienst, query, db = 'rtg') => compose(project,
  [...(dienst === 'postgres16' ? ['--profile', 'pg-migratie'] : []), 'exec', '-T', dienst, ...PSQL, '-d', db], { input: query }).stdout.trim();
const start16 = (project, o) => compose(project, ['--profile', 'pg-migratie', 'up', '--detach', '--wait', '--no-build', 'postgres16'], o);
const stop16 = project => compose(project, ['--profile', 'pg-migratie', 'stop', 'postgres16']);
const start19 = (project, o) => compose(project, ['up', '--detach', '--wait', '--no-build', 'postgres'], o);
const migreer = project => compose(project, ['--profile', 'pg-migratie', 'run', '--rm', 'pg-migratie'], { magFalen: true });
const draait = (project, dienst) => compose(project, ['ps', '--status', 'running', '--services']).stdout.split('\n').includes(dienst);
const volume = (project, v) => project + '_' + v;
function inVolume(project, v, script) {
  return docker(['run', '--rm', '--network', 'none', '--entrypoint', 'sh', '-v', volume(project, v) + ':/v:ro', PG19, '-c', script],
    { magFalen: true }).stdout.trim();
}
const gemarkeerd = project => inVolume(project, 'rtg-pgdata', 'test -f /v/.rtg-pg16-naar-19 && echo ja || echo nee') === 'ja';
function wachtTot(wat, vraag) {
  for (let i = 0; i < 120; i++) { if (vraag()) return; spawnSync('sleep', ['0.5']); }
  throw new Error('niet bereikt: ' + wat);
}

/* Eigen vragen, los van die in het migratiescript: wie zijn eigen som
   overschrijft, bewijst alleen dat hij kan kopieren. */
const VAST = "set timezone='UTC'; set datestyle='ISO'; set extra_float_digits=3; set bytea_output='hex';";
const INHOUD = VAST + `
select 'klanten|' || count(*) || '|' || md5(string_agg(id || ':' || codenaam || ':' || profiel::text || ':' || encode(sleutel, 'hex') || ':' || saldo || ':' || sinds, ',' order by id)) from klanten;
select 'boekingen|' || count(*) || '|' || md5(string_agg(id || ':' || klant || ':' || bedrag || ':' || coalesce(notitie, '~'), ',' order by id)) from boekingen;
select 'kv|' || count(*) || '|' || md5(string_agg(k || '=' || v::text, ',' order by k collate "C")) from kv;
select 'reeks|' || last_value from boekingen_id_seq;
select 'fk|' || count(*) from pg_constraint where conname = 'boekingen_klant_fkey';
select 'index|' || count(*) from pg_indexes where indexname = 'boekingen_op_klant';`;
const VULLING = `
create table klanten (id integer primary key, codenaam text not null unique, profiel jsonb not null, sleutel bytea not null,
  saldo numeric(14,2) not null, sinds timestamptz not null);
create table boekingen (id serial primary key, klant integer not null references klanten(id), bedrag numeric(12,2) not null, notitie text);
create index boekingen_op_klant on boekingen (klant);
create table kv (k text primary key, v jsonb not null);
insert into klanten select g, 'codenaam-' || g, jsonb_build_object('n', g, 'stad', 'Curaçao, Willemstad', 'tags', array['é', '日本', 'ß']),
  decode(md5(g::text), 'hex'), g * 10.25, timestamptz '2026-01-01 00:00:00+00' + g * interval '1 hour' from generate_series(1, 400) g;
insert into boekingen (klant, bedrag, notitie) select 1 + (g % 400), g * 1.5, case when g % 7 = 0 then null else 'regel ' || g end from generate_series(1, 1500) g;
insert into kv select 'sleutel/' || g, jsonb_build_object('waarde', repeat('x', 200), 'i', g) from generate_series(1, 300) g;`;

/* Een installatie zoals zij er nu bij staat: de oude dienst draait en is gevuld. */
function bestaandeInstallatie(project) {
  oud(project, ['up', '--detach', '--wait', 'postgres']);
  oud(project, ['exec', '-T', 'postgres', ...PSQL, '-d', 'rtg'], { input: VULLING });
  return oud(project, ['exec', '-T', 'postgres', ...PSQL, '-d', 'rtg'], { input: INHOUD }).stdout.trim();
}
const oudAntwoord = (project, query) => oud(project, ['exec', '-T', 'postgres', ...PSQL, '-d', 'rtg'], { input: query }).stdout.trim();

(async () => {
  try {
    docker(['info']);
    fs.writeFileSync(geheim, WACHTWOORD + '\n', { mode: 0o644 });
    fs.writeFileSync(oudeVorm, OUDE_VORM);
    console.log('Van ' + PG16 + '\nnaar ' + PG19);

    /* ---------- A: een bestaande installatie, zoals zij nu draait ---------- */
    const a = projecten.bestaand;
    const voor = bestaandeInstallatie(a);
    assert.match(voor, /^klanten\|400\|/m);
    assert.match(oudAntwoord(a, 'show server_version_num'), /^16\d{4}$/, 'de bron is echt PostgreSQL 16');

    // 1a. De voorcontrole van de uitrol: weigert met code 78, en legt niets stil.
    const vooraf = compose(a, ['run', '--rm', '--no-deps', 'pg-overgang'], { magFalen: true });
    assert.equal(vooraf.status, 78, vooraf.stdout + vooraf.stderr);
    assert.match(vooraf.stdout + vooraf.stderr, /GEWEIGERD/);
    assert.equal(oudAntwoord(a, INHOUD), voor, 'de draaiende database merkt niets van de voorcontrole');

    // 1b. Geen tweede server op dezelfde gegevensmap zolang de oude nog draait.
    const dubbel = start16(a, { magFalen: true });
    assert.notEqual(dubbel.status, 0, 'een tweede PostgreSQL 16 op dezelfde gegevensmap mag niet opkomen');
    assert.match(compose(a, ['--profile', 'pg-migratie', 'logs', '--no-color', 'postgres16']).stdout, /GEWEIGERD: in het oude volume ligt een postmaster\.pid/);
    const teVroeg = migreer(a);
    assert.notEqual(teVroeg.status, 0, 'overzetten terwijl de oude database nog draait mag niet beginnen');
    assert.equal(gemarkeerd(a), false);
    assert.equal(oudAntwoord(a, INHOUD), voor, 'de draaiende database is niet geraakt');
    compose(a, ['--profile', 'pg-migratie', 'rm', '--stop', '--force', 'postgres16']);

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
    assert.equal(inVolume(a, 'rtg-pgdata', 'ls -A /v | wc -l'), '0', 'de wacht schrijft niets in het nieuwe volume');
    console.log('1. draaiende installatie: voorcontrole weigert zonder iets stil te leggen, geen tweede server, de oude komt terug, 19 start niet leeg');

    // 2a. Nog iemand verbonden: geweigerd, niets gemarkeerd.
    start16(a);
    assert.equal(sql(a, 'postgres16', INHOUD), voor, 'de oude gegevens zijn bereikbaar voor het overzetten');
    compose(a, ['--profile', 'pg-migratie', 'exec', '--detach', 'postgres16', 'psql', '-U', 'rtg', '-d', 'rtg', '-c', 'select pg_sleep(600)']);
    wachtTot('de open verbinding', () => sql(a, 'postgres16', "select count(*) from pg_stat_activity where query like 'select pg_sleep%' and pid <> pg_backend_pid()") === '1');
    const bezet = migreer(a);
    assert.equal(bezet.status, 78, bezet.stdout + bezet.stderr);
    assert.match(bezet.stderr, /nog iemand met de oude database verbonden/);
    assert.equal(gemarkeerd(a), false);
    sql(a, 'postgres16', "select pg_terminate_backend(pid) from pg_stat_activity where query like 'select pg_sleep%' and pid <> pg_backend_pid()");
    wachtTot('de verbinding is weg', () => sql(a, 'postgres16', "select count(*) from pg_stat_activity where datname = current_database() and pid <> pg_backend_pid() and backend_type = 'client backend'") === '0');

    // 2b. Een rol die niet mee zou gaan: geweigerd, niets gemarkeerd.
    sql(a, 'postgres16', 'create role meelezer login');
    const rol = migreer(a);
    assert.equal(rol.status, 78, rol.stdout + rol.stderr);
    assert.match(rol.stderr, /extra rollen \(meelezer\)/);
    assert.equal(gemarkeerd(a), false);
    sql(a, 'postgres16', 'drop role meelezer');
    console.log('2. overzetten weigert bij een open verbinding en bij een rol die niet mee zou gaan');

    // Een back-up zoals de back-upcontainer hem tot nu toe maakte: pg_dump 16, dezelfde vlaggen als backup.sh.
    const oudeBackup = compose(a, ['--profile', 'pg-migratie', 'exec', '-T', 'postgres16', 'pg_dump', '-U', 'rtg', '-d', 'rtg',
      '--format=custom', '--compress=6', '--no-owner', '--no-privileges'], { encoding: 'buffer' }).stdout;
    assert.ok(oudeBackup.length > 1000 && oudeBackup.subarray(0, 5).toString() === 'PGDMP', 'de dump van 16 is een echte custom-dump');

    // 3. Overzetten.
    const over = migreer(a);
    assert.equal(over.status, 0, over.stdout + over.stderr);
    assert.match(over.stdout, /gelijk aan beide kanten: 3 tabel\(len\), 2200 rij\(en\)/);
    assert.match(over.stdout, /AFGEROND/);
    assert.equal(gemarkeerd(a), true);
    assert.equal(sql(a, 'postgres16', INHOUD), voor, 'de oude database is door het overzetten niet veranderd');
    stop16(a);
    start19(a);
    assert.match(sql(a, 'postgres', 'show server_version_num'), /^19\d{4}$/, 'de database draait nu op PostgreSQL 19');
    assert.equal(sql(a, 'postgres', INHOUD), voor, 'inhoud, reeks, sleutel en index zijn gelijk na het overzetten');
    assert.equal(sql(a, 'postgres', "insert into boekingen (klant, bedrag) values (1, 1) returning id"), '1501', 'de reeks loopt door waar hij was');
    // Het wachtwoord uit het geheim werkt over het netwerk (scram), een fout wachtwoord niet.
    const net = a + '_data';
    const tcp = ww => docker(['run', '--rm', '--network', net, '--entrypoint', 'psql', '-e', 'PGPASSWORD=' + ww, '-e', 'PGCONNECT_TIMEOUT=10',
      PG19, '-X', '-h', 'postgres', '-U', 'rtg', '-d', 'rtg', '-Atc', 'select count(*) from klanten'], { magFalen: true });
    assert.equal(tcp(WACHTWOORD).stdout.trim(), '400');
    assert.notEqual(tcp('fout-' + WACHTWOORD).status, 0, 'een fout wachtwoord komt er niet in');
    console.log('3. overgezet: inhoud per tabel gelijk, reeks loopt door, wachtwoord werkt over het netwerk');

    // 4. Een tweede keer overzetten zou nieuwere gegevens overschrijven: geweigerd.
    compose(a, ['stop', 'postgres']);
    const opnieuw = migreer(a);
    assert.equal(opnieuw.status, 78, opnieuw.stdout + opnieuw.stderr);
    assert.match(opnieuw.stderr, /al gemigreerd/);
    stop16(a);
    start19(a);
    assert.equal(sql(a, 'postgres', 'select count(*) from boekingen'), '1501', 'de rij van na het overzetten staat er nog');
    console.log('4. een tweede keer overzetten wordt geweigerd; 19 blijft de bron');

    // 5. De back-ups van voor de overgang blijven bruikbaar: pg_restore 19 leest de dump
    //    van 16, met de vlaggen van herstel.sh, in een database ernaast.
    sql(a, 'postgres', 'create database terugzet', 'postgres');
    compose(a, ['exec', '-T', 'postgres', 'pg_restore', '-U', 'rtg', '--exit-on-error', '--no-owner', '--no-privileges', '--dbname=terugzet'],
      { input: oudeBackup, encoding: 'buffer' });
    assert.equal(sql(a, 'postgres', INHOUD, 'terugzet'), voor, 'de teruggezette back-up van 16 is gelijk aan de oude database');
    sql(a, 'postgres', 'drop database terugzet', 'postgres');
    console.log('5. een back-up die met PostgreSQL 16 is gemaakt, is op 19 terug te zetten');

    /* ---------- B: een afgebroken poging ---------- */
    const b = projecten.afgebroken;
    const voorKlap = bestaandeInstallatie(b);
    // 6. Niet netjes gestopt (stroom weg, SIGKILL): het slot blijft liggen terwijl er niets meer draait.
    oud(b, ['kill', 'postgres']);
    wachtTot('de oude container is weg', () => !draait(b, 'postgres'));
    const metSlot = start16(b, { magFalen: true });
    assert.notEqual(metSlot.status, 0, 'met een achtergebleven slot hoort de oude 16 niet vanzelf te starten');
    assert.match(compose(b, ['--profile', 'pg-migratie', 'logs', '--no-color', 'postgres16']).stdout, /RTG_PG16_SLOT_IS_VERLATEN=ja/);
    compose(b, ['--profile', 'pg-migratie', 'rm', '--stop', '--force', 'postgres16']);
    start16(b, { env: { RTG_PG16_SLOT_IS_VERLATEN: 'ja' } });
    // Na een harde stop mag een reeks VOORUIT zijn gesprongen (PostgreSQL legt reekswaarden
    // per 32 vooruit vast); terug mag nooit, en aan de rijen mag niets veranderd zijn.
    const voorB = sql(b, 'postgres16', INHOUD);
    const zonderReeks = t => t.split('\n').filter(r => !r.startsWith('reeks|')).join('\n');
    const reeks = t => Number(t.match(/^reeks\|(\d+)$/m)[1]);
    assert.equal(zonderReeks(voorB), zonderReeks(voorKlap), 'na het uitdrukkelijke woord herstelt 16 zichzelf, met dezelfde inhoud');
    assert.ok(reeks(voorB) >= reeks(voorKlap), 'een reeks mag na herstel niet zijn teruggelopen');
    stop16(b);
    console.log('6. een achtergebleven slot: de oude 16 start pas na een uitdrukkelijk woord, en heeft dan alles nog');
    // De toestand na een poging die stierf tussen terugzetten en markeren:
    // een 19-cluster met iets erin, en geen markering.
    docker(['volume', 'create', '--label', 'com.docker.compose.project=' + b, '--label', 'com.docker.compose.volume=rtg-pgdata', volume(b, 'rtg-pgdata')]);
    docker(['run', '--rm', '--detach', '--name', naam + '-half', '--network', 'none',
      '-e', 'POSTGRES_USER=rtg', '-e', 'POSTGRES_PASSWORD=' + WACHTWOORD, '-e', 'POSTGRES_DB=rtg',
      '-v', volume(b, 'rtg-pgdata') + ':/var/lib/postgresql', PG19, 'postgres', '-c', "listen_addresses="]);
    // De tijdelijke server van het aanmaken telt niet: pas de echte is proces 1.
    wachtTot('de halve toestand', () =>
      docker(['exec', naam + '-half', 'sh', '-c', 'test "$(head -n 1 /var/lib/postgresql/19/docker/postmaster.pid)" = 1'], { magFalen: true }).status === 0
      && docker(['exec', naam + '-half', 'psql', '-X', '-U', 'rtg', '-d', 'rtg', '-c', 'create table if not exists rest_van_poging (x int)'], { magFalen: true }).status === 0);
    docker(['stop', naam + '-half']);
    assert.equal(gemarkeerd(b), false);
    const halfStart = start19(b, { magFalen: true });
    assert.notEqual(halfStart.status, 0, 'een afgebroken poging mag de database niet laten starten');
    assert.match(compose(b, ['logs', '--no-color', 'pg-overgang']).stdout, /eerdere migratie is afgebroken/);
    assert.equal(draait(b, 'postgres'), false);
    const herhaald = migreer(b);
    assert.equal(herhaald.status, 0, herhaald.stdout + herhaald.stderr);
    stop16(b);
    start19(b);
    assert.equal(sql(b, 'postgres', INHOUD), voorB);
    assert.equal(sql(b, 'postgres', "select count(*) from pg_tables where tablename = 'rest_van_poging'"), '0', 'de rest van de afgebroken poging is weg');
    console.log('7. een afgebroken poging blokkeert de start en is veilig te herhalen');

    /* ---------- C: een verse installatie ---------- */
    const c = projecten.vers;
    start19(c);
    assert.match(sql(c, 'postgres', 'show server_version_num'), /^19\d{4}$/);
    assert.match(compose(c, ['logs', '--no-color', 'pg-overgang']).stdout, /verse installatie/);
    assert.equal(sql(c, 'postgres', 'select current_user'), 'rtg');
    console.log('8. een verse installatie komt zonder migratie op PostgreSQL 19 op');

    console.log('\nPG-MIGRATIEPROEF GESLAAGD: 16 -> 19 door de echte Compose heen');
  } finally {
    docker(['rm', '--force', naam + '-half'], { magFalen: true });
    for (const p of Object.values(projecten)) {
      compose(p, ['--profile', 'pg-migratie', 'down', '--volumes', '--remove-orphans', '--timeout', '5'], { magFalen: true });
      // Een volume dat de proef zelf vooraf aanmaakte, ruimt `down` niet altijd op.
      docker(['volume', 'rm', '--force', volume(p, 'rtg-pg'), volume(p, 'rtg-pgdata')], { magFalen: true });
    }
    fs.rmSync(werk, { recursive: true, force: true });
  }
})().catch(e => { console.error(e.stack || e); process.exit(1); });
