#!/usr/bin/env node
'use strict';
/* Echte terugzetproef van de Dockerfile-sidecar tegen de Compose-database.
 * Alleen eigen wegwerpcontainers, netwerk en volumes; geen hostdata of poorten.
 * Zonder Docker is dit rood. Deze proef draait in de containerjob van CI en,
 * met --image=, op de eenmalig gebouwde releasekandidaat.
 *
 * Wat hier met echte sleutels, een echte PostgreSQL en de geharde sidecar wordt
 * bewezen (elke regel is een bewering die hieronder een toets heeft):
 *   - de sleutelceremonie: houders maken hun eigen sleutels, de privesleutels
 *     van de envelop bestaan daarna alleen nog verzegeld naar 2 van de 3 houders;
 *   - de hybride back-up: geen klaartekst en geen privesleutel in de opslag,
 *     meerdere delen, ondertekend manifest, off-site kopie, bewijsketen;
 *   - controle met alleen publiek materiaal en de vertrouwenskaart;
 *   - herstel door twee sleutelhouders, en een herstelproef die niets overschrijft;
 *   - de back-up telt de rijen op het moment van de export, ook als er dan wordt
 *     geschreven, en een herstel telt ze na: een export die iets mist valt op;
 *   - de geldstand van de motor en de sleutelset: herstel op een LEGE server, een
 *     nieuwer grootboek dat blijft staan en een ander grootboek dat wordt geweigerd;
 *   - elke weigering, en elk herstel dat halverwege stukloopt, laat bestaande
 *     gegevens intact; wat een geslaagd herstel vervangt staat er nog naast, en de
 *     opruimopdracht die het herstel noemt werkt precies zo;
 *   - een deel dat tussen de keuring en het openen wordt verwisseld gaat niet open;
 *   - een sidecar die doorloopt terwijl zijn sleutels worden vervangen breekt zijn
 *     bewijsketen niet, en zijn meldingen komen ook na de eerste ronde nog aan;
 *   - geen stille terugval: een klassieke set, een niet-gevalideerde OpenSSL of
 *     een verouderd register worden geweigerd in plaats van gedoogd;
 *   - rotatie zonder verlies van historische toegang, en intrekken dat werkt;
 *   - een mislukte of afwijkende ronde stopt veilig, wordt vastgelegd en gemeld;
 *   - de herstelkit: keuren, herstellen, bekijken en exporteren op een kale Debian
 *     zonder RTG, OpenSSL, PostgreSQL, Docker of netwerk, met alleen de kit, de
 *     kaart, de back-up en houders die hun wachtzin zelf typen.
 * Wat hier NIET mee bewezen is, staat in deploy/HERSTELKIT.md: onveranderbare en
 * geografisch gescheiden opslag, hardware voor de sleutels en een onafhankelijke
 * beoordeling van de envelop.
 *
 * Na de eerste back-up lopen vier banen naast elkaar, elk met een eigen kopie
 * van de opslag en de sleutels en een eigen database.
 */
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { laatsteProef } = require('../server/backupketenstand');
const { controlegetallen } = require('../server/lib/sleutelbestand');
const root = path.join(__dirname, '..');
const naam = 'rtg-backupproef-' + process.pid + '-' + randomBytes(4).toString('hex');
const image = naam + ':local', netwerk = naam + '-net';
// Per baan apart; de overige volumes worden gelezen of hebben een enkele schrijver.
const PER_BAAN = ['app', 'motor', 'backup', 'offsite', 'publiek', 'sleutelmap', 'teken'];
const PLEK = { app: '/app-data', backup: '/backups', offsite: '/offsite', publiek: '/publiek', privaat: '/offline',
  ceremonie: '/ceremonie', houders: '/houders', sleutelmap: '/sleutelmap', teken: '/teken', nep: '/nep',
  motor: '/motor-data', geheim: '/geheimen', sleutelset: '/sleutelset' };
const volumes = new Map(), databases = [];
const tekst = p => fs.readFileSync(path.join(root, p), 'utf8');
const pgImage = tekst('docker-compose.yml').match(/^  postgres:\n\s+image:\s+(\S+)/m)?.[1];
assert.ok(pgImage, 'Compose moet zijn echte PostgreSQL-image benoemen');
// De vreemde machine: een kale Debian zonder OpenSSL of PostgreSQL. Het is de basis van het app-image.
const VREEMDE = tekst('Dockerfile').match(/^FROM (node:\S+-slim@sha256:[a-f0-9]{64})(?: AS \S+)?$/m)?.[1];
assert.ok(VREEMDE, 'de Dockerfile moet zijn Debian-basis met een digest noemen');
const args = process.argv.slice(2);
assert.ok(args.length === 0 || (args.length === 1 && /^--image=.+/.test(args[0])), 'gebruik: backupcontainerproef.js [--image=<gebouwde kandidaat>]');
const bestaand = args[0]?.slice('--image='.length);
const begin = process.hrtime.bigint();
const seconden = () => Number(process.hrtime.bigint() - begin) / 1e9;
let runtimeImage, ids, kitmap, stappen = 0;
const stap = t => { stappen++; console.log('  goed  [' + seconden().toFixed(1).padStart(5) + ' s] ' + t); };

/* Opzetten en opruimen gebeurt een voor een. */
function docker(args, opties = {}) {
  const { magFalen, ...rest } = opties;
  const r = spawnSync('docker', args, { cwd: root, encoding: 'utf8', timeout: 600000, maxBuffer: 16 * 1024 * 1024, ...rest });
  if (!magFalen && (r.error || r.status !== 0))
    throw new Error('docker ' + args[0] + ': ' + (r.error?.message || '') + '\n' + r.stdout + r.stderr);
  return r;
}
/* De proef zelf laat hoogstens vier containers tegelijk lopen. */
let bezig = 0; const wachtrij = [];
async function dockerNaast(args, invoer = '') {
  while (bezig >= 4) await new Promise(r => wachtrij.push(r));
  bezig++;
  try { return await opHost('docker', args, invoer); } finally { bezig--; wachtrij.shift()?.(); }
}
function opHost(prog, args, invoer = '', env = process.env) {
  return new Promise((klaar, stuk) => {
    const p = spawn(prog, args, { cwd: root, env, stdio: ['pipe', 'pipe', 'pipe'], timeout: 600000 });
    let stdout = '', stderr = '';
    p.stdout.on('data', d => { stdout += d; }); p.stderr.on('data', d => { stderr += d; });
    p.on('error', stuk); p.on('close', status => klaar({ status, stdout, stderr }));
    p.stdin.on('error', () => {}); p.stdin.end(invoer);
  });
}
function volume(v) {
  if (!volumes.has(v)) { volumes.set(v, naam + '-' + v); docker(['volume', 'create', volumes.get(v)]); }
  return volumes.get(v);
}
const gezegd = r => r.stdout + r.stderr;
async function geslaagd(p, patroon) {
  const r = await p;
  assert.equal(r.status, 0, gezegd(r));
  if (patroon) assert.match(gezegd(r), patroon);
  return r;
}
async function geweigerd(p, code, patroon) {
  const r = await p;
  assert.equal(r.status, code, 'verwacht was code ' + code + '\n' + gezegd(r));
  if (patroon) assert.match(gezegd(r), patroon);
  return r;
}
async function stempelVan(p) {
  const r = await geslaagd(p), s = r.stdout.match(/compleet: (\d{8}T\d{6}Z)/)?.[1];
  assert.ok(s, gezegd(r));
  return s;
}

/* Wat bewezen wordt draait zoals in productie: niet-root, alleen-lezen
 * rootbestandssysteem, geen capabilities, werkgeheugen als enige schrijfplek. */
const HARD = ['--rm', '--user', '1000:1000', '--read-only', '--cap-drop=ALL', '--security-opt=no-new-privileges:true',
  '--tmpfs', '/tmp:rw,noexec,nosuid,size=128m'];
// De sidecar van de basis-compose draait als root zonder rechten, en niet als de gebruiker van de app.
const HARD_BASIS = HARD.filter(a => !['--user', '1000:1000'].includes(a));
const WORTEL = { RTG_WORTEL_WACHTZIN_FILE: '/ceremonie/wortel.wz' };
const HUIDIG = { RTG_BACKUP_KEYS_DIR: '/run/rtg-sleutelmap' };
const KLASSIEKE_SLEUTEL = { RTG_BACKUP_PRIVATE_KEY_FILE: '/offline/private.pem' };
const MENSEN = ['anna', 'bob', 'carla', 'dirk', 'eva'];
// Wie er bij een herstel aanwezig is: een map per groep, met de media van die houders.
const GROEPEN = { ac: ['anna', 'carla'], zelf: ['anna', 'carla'], b: ['bob'], de: ['dirk', 'eva'], acd: ['anna', 'carla', 'dirk'], bc: ['bob', 'carla'], be: ['bob', 'eva'], fout: ['anna', 'carla'] };
const pub = h => '/ceremonie/publiek/' + h;
const GEEN_KLAARTEKST = 'find /backups /offsite -type f \\( -name "*.dump" -o -name "*.tar.gz" -o -name "*.tmp" \\)';
const RTG_DATABASES = "SELECT string_agg(datname,',' ORDER BY datname) FROM pg_database WHERE datname LIKE 'rtg%';";
// Wat een herstel opzij heeft gezet, met de tijd eruit: die verschilt per proef.
const zonderTijd = s => s.replace(/voor-herstel-\d{8}T\d{6}Z/g, 'voor-herstel-T').replace(/voor_herstel_\d{8}_\d{6}/g, 'voor_herstel_T');
const inhoudVan = map => 'ls -A ' + map + ' | sort | tr "\\n" " "';
const APPMAP = inhoudVan('/app-data');
const GELD = "sed -n 's/^geld-[a-z]*=//p' ";
// De geldstand zoals motor/src/snapshotkluis.rs hem schrijft: velden op alfabet, alles op een regel.
const geldstand = (genesis, bytes) => `{ printf '{"ciphertext":"'; head -c ${bytes} /dev/urandom | od -An -v -tx1 | tr -d ' \\n'
printf '","formaat":"rtg-motor-money-snapshot-v1","genesisId":"${genesis}","keyId":"${MOTORSLEUTEL}","nonce":"%s"}' "$(head -c 24 /dev/urandom | od -An -v -tx1 | tr -d ' \\n')"; }`;
const MOTORSLEUTEL = 'k-0123456789abcdef', GENESIS = 'g-' + '1a'.repeat(16), ANDER_GENESIS = 'g-' + '2b'.repeat(16);
// Wat startDatabase() in de database zet: de ene rij van `bewijs` en de 60.000 van `groot`.
const RIJEN = '60001';
// Wat er in env.productie van deze server staat, en in die van een server waar een sleutel is gewisseld.
const OMGEVING = { RTG_ENC_KEY: 'geheim-uit-de-omgeving-van-deze-proefserver', RTG_VAULT_KEY: randomBytes(32).toString('hex'), RTG_SECRET_KEY: randomBytes(32).toString('hex') };
const GEWISSELD = { ...OMGEVING, RTG_ENC_KEY: randomBytes(32).toString('hex') };
const envRegels = env => Object.entries(env).map(([k, v]) => "'" + k + '=' + v + "'").join(' ');
// Een stempel van ver na de ceremonie, voor een set die iemand er zelf bij heeft gezet.
const LATER = '20990101T000000Z';
const SLEUTELBESTANDEN = 'cd /app-data; sha256sum secret.key vault.key vault.ring | cut -c1-64 | tr "\\n" " "';
const WISPROEVEN = 'sed -n "s/^off-site-wisproef=//p" /backups/uitvoeringen/*.uitvoering | tr "\\n" " "';

function baan(id) {
  const pg = naam + '-pg' + id;
  databases.push(pg);
  const PGENV = { PGHOST: pg, PGUSER: 'rtg', PGDATABASE: 'rtg' };
  const mount = (v, p, ro = false) => ['-v', volume(PER_BAAN.includes(v) ? v + id : v) + ':' + p + (ro ? ':ro' : '')];
  /* De hand van de proefnemer: zet gegevens klaar en beschadigt ze. Geen deel
   * van wat bewezen wordt, dus niet gehard. Let op: `cp` over een bestaand
   * bestand heen maakt in busybox een NIEUW bestand van de uitvoerende
   * gebruiker; wie een bestand van de sidecar aanpast doet dat met `cat >`. */
  async function shell(script, user = '1000:1000', extra = []) {
    return (await geslaagd(dockerNaast(['run', '--rm', '--user', user, '--network', 'none', '--entrypoint', 'sh',
      ...Object.keys(PLEK).flatMap(v => mount(v, PLEK[v])), ...extra, runtimeImage, '-c', 'set -eu\n' + script]))).stdout.trim();
  }
  /* Eigen kopieen van de back-upopslag, elk met zijn eigen schade; de echte
   * opslag blijft onaangeroerd en de aanvallen kunnen naast elkaar lopen. */
  const kopieen = lijst => shell(lijst.map(([v, kapot, bron = '/backups']) => 'cp -a ' + bron + '/. /kopie/' + v + '/\ncd /kopie/' + v + '\n' + kapot +
    '\ncd /\nchown -R 1000:1000 /kopie/' + v).join('\n'), '0:0', lijst.flatMap(([v]) => mount(v, '/kopie/' + v)));
  async function sql(query, db = 'rtg') {
    return (await geslaagd(dockerNaast(['exec', '-i', pg, 'psql', '-X', '-U', 'rtg', '-d', db, '-At', '-v', 'ON_ERROR_STOP=1'], query))).stdout.trim();
  }
  const gehard = (prog, argv = [], { env = {}, mounts = [], net = 'none', hard = HARD } = {}) =>
    dockerNaast(['run', ...hard, '--network', net, '--entrypoint', 'sh', ...mounts.flatMap(m => mount(...m)),
      ...Object.entries(env).flatMap(([k, v]) => ['-e', k + '=' + v]), runtimeImage, '/usr/local/bin/' + prog, ...argv]);
  const sleutel = (argv, env = {}, mounts = [['ceremonie', '/ceremonie'], ['houders', '/houders', true]]) => gehard('rtg-backup-sleutel', argv, { env, mounts });
  const proefPakket = groep => sleutel(['proef-pakket', '/run/rtg-sleutelmap', '/houders/groep/' + groep], {},
    [['sleutelmap', '/run/rtg-sleutelmap', true], ['houders', '/houders', true]]);
  const backup = (env = {}, { extra = [], opslag = 'backup', offsite = 'offsite', app = 'app', motor = 'motor', hard } = {}) => gehard('rtg-backup', [], { net: netwerk, hard,
    env: { ...PGENV, RTG_BACKUP_ONCE: '1', RTG_BACKUP_OFFSITE_DIR: '/offsite',
      RTG_BACKUP_PUBLIC_CERT_FILE: '/run/secrets/backup_public_cert.pem', RTG_BACKUP_KEYS_DIR: '/run/rtg-sleutelmap',
      RTG_BACKUP_SIGN_DIR: '/run/rtg-teken', RTG_BACKUP_ROOT_IDS: ids, RTG_BACKUP_CHUNK_MB: '1',
      RTG_BACKUP_MOTOR_DIR: '/motor-data', RTG_BACKUP_GEHEIMEN_DIR: '/geheimen', ...env },
    mounts: [[app, '/app-data', true], [motor, '/motor-data', true], [opslag, '/backups'], [offsite, '/offsite'], ['publiek', '/run/secrets', true],
      ['sleutelmap', '/run/rtg-sleutelmap', true], ['teken', '/run/rtg-teken', true], ...extra] });
  const controle = (argv, env = {}, opslag = 'backup') => gehard('rtg-backup-controle', argv, { env: { RTG_BACKUP_ROOT_IDS: ids, ...env },
    mounts: [[opslag, '/backups', true], ['offsite', '/offsite', true], ['sleutelmap', '/run/rtg-sleutelmap', true], ['sleutelset', '/sleutelset', true]] });
  const maakSleutelset = (doel, env = {}, opties = {}) => backup({ RTG_BACKUP_SLEUTELSET: doel, ...env },
    { extra: [['sleutelset', '/sleutelset'], ['geheim', '/geheimen', true]], ...opties });
  const herstel = (stempel, groep, env = {}, { wijze = 'herstel', opslag = 'backup', app = 'app', motor = 'motor', extra = [], hard } = {}) => gehard('rtg-herstel', [], { net: netwerk, hard,
    env: { ...PGENV, RTG_RESTORE_STAMP: stempel, RTG_RESTORE_MODE: wijze,
      RTG_RESTORE_CONFIRM: (wijze === 'proef' ? 'PROEF-' : 'HERSTEL-') + stempel, RTG_BACKUP_ROOT_IDS: ids, RTG_BACKUP_MOTOR_DIR: '/motor-data',
      ...(groep ? { RTG_RESTORE_HOLDERS_DIR: '/houders/groep/' + groep } : {}), ...env },
    mounts: [[app, '/app-data'], [motor, '/motor-data'], [opslag, '/backups', true], ['publiek', '/run/secrets', true], ['sleutelset', '/sleutelset', true],
      ['houders', '/houders', true], ['privaat', '/offline', true], ['sleutelmap', '/run/rtg-sleutelmap', true], ['geheim', '/geheimen', true], ...extra] });
  const proefherstel = (stempel, groep, env = {}, opslag = 'backup') => herstel(stempel, groep, env, { wijze: 'proef', opslag });
  /* Zet de uitkomst van een ceremonie of rotatie op de "server". */
  const installeer = (c, { teken = false, cert = false } = {}) => shell(['find /sleutelmap -mindepth 1 -maxdepth 1 -exec rm -rf {} +',
    'cp -R /ceremonie/' + c + '/sleutelmap/. /sleutelmap/',
    teken ? 'find /teken -mindepth 1 -maxdepth 1 -exec rm -rf {} +\ncp -R /ceremonie/' + (teken === true ? c : teken) + '/teken/. /teken/' : '',
    cert ? 'cp /ceremonie/' + c + '/backup_public_cert.pem /publiek/backup_public_cert.pem' : '',
    'chown -R 1000:1000 /sleutelmap /teken /publiek'].join('\n'), '0:0');
  const veld = (stempel, naam) => shell(`sed -n 's/^${naam}=//p' /backups/${stempel}.manifest`);
  async function startDatabase() {
    await geslaagd(dockerNaast(['run', '--rm', '-d', '--name', pg, '--network', netwerk,
      '-e', 'POSTGRES_USER=rtg', '-e', 'POSTGRES_DB=rtg', '-e', 'POSTGRES_PASSWORD=proefgeheim', pgImage]));
    let klaar = false;
    for (let n = 0; n < 240 && !klaar; n++) {
      // De tijdelijke initialisatieserver luistert alleen op de Unix-socket.
      klaar = (await dockerNaast(['exec', pg, 'pg_isready', '-h', '127.0.0.1', '-U', 'rtg', '-d', 'rtg'])).status === 0;
      if (!klaar) await new Promise(r => setTimeout(r, 250));
    }
    assert.ok(klaar, 'de echte PostgreSQL moet bereikbaar zijn');
    await sql("CREATE EXTENSION IF NOT EXISTS pg_trgm; CREATE TABLE bewijs(id serial primary key, bedrag numeric(12,2), tekst text); INSERT INTO bewijs(bedrag,tekst) VALUES(42.15,'originele rij');" +
      // Genoeg onsamendrukbare inhoud voor meer dan een deel van 1 MiB.
      'CREATE TABLE groot AS SELECT g AS id, md5(g::text)||md5((g*7)::text) AS vulling FROM generate_series(1,60000) g;');
  }
  /* Begint waar baan `ander` nu staat: dezelfde opslag, sleutels en appgegevens. */
  const neemOver = ander => geslaagd(dockerNaast(['run', '--rm', '--user', '0:0', '--network', 'none', '--entrypoint', 'sh',
    ...PER_BAAN.flatMap(v => [...mount(v, '/naar/' + v), ...ander.mount(v, '/van/' + v, true)]), runtimeImage, '-c',
    'set -eu\nfor v in ' + PER_BAAN.join(' ') + '; do cp -a "/van/$v/." "/naar/$v/"; done\nchown -R 1000:1000 /naar']));
  return { pg, mount, shell, kopieen, sql, sleutel, proefPakket, backup, maakSleutelset, controle, herstel, proefherstel, installeer, veld, startDatabase, neemOver };
}

/* ---- 1. Sleutels: ieder zijn eigen, niemand alles ----------------------- */
async function ceremonie({ shell, sleutel, proefPakket, controle, installeer }) {
  await shell(`mkdir -p /app-data/backups/20261209 /ceremonie/publiek
printf '%s\\n' '{"bewijs":"origineel"}' > /app-data/backups/20261209/db.json
printf '%s\\n' compleet > /app-data/backups/20261209/.complete
printf '%s\\n' proefgeheim > /publiek/postgres_password
printf '%s\\n' 'wachtzin van de wortel in de proef' > /ceremonie/wortel.wz
for h in ${MENSEN.join(' ')}; do printf 'wachtzin van %s in de proef\\n' "$h" > "/houders/$h.wz"; done
printf '%s\\n' '#!/bin/sh' 'if [ "$1" = version ]; then echo "OpenSSL 3.4.1 11 Feb 2025 (Library: OpenSSL 3.4.1 11 Feb 2025)"; exit 0; fi' 'exec /usr/bin/openssl "$@"' > /nep/openssl
# Een aanvaller op de opslag die wacht tot de houders hun wachtzin typen, en een sidecar die niet een dag wacht.
mkdir /nep/wissel /nep/wacht
printf '%s\\n' '#!/bin/sh' 'case " $* " in *" -decap "*) cp -f /schrijf/klaar/* /schrijf/postgres/ ;; esac' 'exec /usr/bin/openssl "$@"' > /nep/wissel/openssl
printf '%s\\n' '#!/bin/sh' 'until [ -e /backups/ga ]; do /bin/sleep 0.2; done; rm /backups/ga' > /nep/wacht/sleep
chmod 755 /nep/openssl /nep/wissel/openssl /nep/wacht/sleep
# Sleutelmateriaal van de app, de geheimen van de server en de geldstand van de motor.
for k in secret.key vault.key; do head -c 32 /dev/urandom > /app-data/$k; done
for n in 1 2; do head -c 32 /dev/urandom | od -An -v -tx1 | tr -d ' \\n'; echo; done > /app-data/vault.ring
printf '%s\\n' ${envRegels(OMGEVING)} 'RTG_MOTOR_EXPECT_GENESIS=${GENESIS}' > /geheimen/env.productie
mkdir /geheimen/gewisseld /geheimen/ring; printf '%s\\n' ${envRegels(GEWISSELD)} > /geheimen/gewisseld/env.productie
printf '%s\\n' ${envRegels({ ...GEWISSELD, RTG_ENC_RING: OMGEVING.RTG_ENC_KEY })} > /geheimen/ring/env.productie
printf '%s\\n' proefgeheim > /geheimen/postgres_password
printf '%s:%s\\n' ${MOTORSLEUTEL} "$(head -c 32 /dev/urandom | od -An -v -tx1 | tr -d ' \\n')" > /geheimen/motor_state_key
${geldstand(GENESIS, 900000)} > /motor-data/state.json
printf 'rtg-motor-state-v1\\n' > /motor-data/state.json.init
chown -R 1000:1000 ${Object.values(PLEK).join(' ')}
chmod 700 /offline`, '0:0');
  await Promise.all([
    // De klassieke vorm van voor de envelop blijft werken (historische sets).
    geslaagd(sleutel(['/offline/private.pem', '/publiek/public.pem'], {}, [['privaat', '/offline'], ['publiek', '/publiek']])),
    ...MENSEN.map(h => geslaagd(sleutel(['houder', h, '/houders/' + h], { RTG_SLEUTEL_WACHTZIN_FILE: '/houders/' + h + '.wz' }, [['houders', '/houders']]), /sleutelpaar gemaakt/)),
  ]);
  // Naar de ceremonie gaat alleen de publieke helft; de wachtzin ligt bij de houder.
  await shell(`for h in ${MENSEN.join(' ')}; do
  mkdir -p "/ceremonie/publiek/$h"
  cp "/houders/$h/naam" "/houders/$h/houder.cert.pem" "/houders/$h/houder.kem.pub" "/ceremonie/publiek/$h/"
  grep -q 'BEGIN ENCRYPTED PRIVATE KEY' "/houders/$h/houder.prive.pem"
  grep -q 'BEGIN ENCRYPTED PRIVATE KEY' "/houders/$h/houder.kem.prive.pem"
  cp "/houders/$h.wz" "/houders/$h/wachtzin"
done
` + Object.entries(GROEPEN).map(([g, wie]) => 'mkdir -p /houders/groep/' + g + '\n' + wie.map(h => 'cp -R /houders/' + h + ' /houders/groep/' + g + '/').join('\n')).join('\n') +
    "\nprintf 'fout\\n' > /houders/groep/fout/anna/wachtzin; rm /houders/groep/zelf/*/wachtzin");
  // Twee van drie, maar anna doet twee keer mee: dan opent zij alles alleen.
  await shell('cp -R ' + pub('anna') + ' /ceremonie/publiek/anna-weer; echo anneke > /ceremonie/publiek/anna-weer/naam');
  await geweigerd(sleutel(['ceremonie', '/ceremonie/dubbel', '2', pub('anna'), pub('bob'), pub('anna-weer')], WORTEL), 78, /houder 3 \(anneke\) heeft dezelfde sleutel/);
  await geslaagd(sleutel(['ceremonie', '/ceremonie/c1', '2', pub('anna'), pub('bob'), pub('carla')], WORTEL), /ceremonie klaar/);
  const kaart = await shell('cat /ceremonie/c1/VERTROUWENSKAART.txt');
  ids = kaart.match(/^ {2}RTG_BACKUP_ROOT_IDS=(\S*)$/m)?.[1];
  assert.match(ids, /^[0-9a-f]{64}:[0-9a-f]{64}$/, "de vertrouwenskaart noemt beide wortel-ID's");
  // Een mens vergelijkt groepjes van acht; die horen dezelfde getallen te zijn.
  assert.deepEqual([...kaart.matchAll(/^ {4}((?:[0-9a-f]{8} ){7}[0-9a-f]{8})$/gm)].map(m => m[1].replaceAll(' ', '')), ids.split(':'));
  assert.match(kaart, /2 van deze sleutelhouders samen: anna bob carla$/m);
  assert.equal(await shell('grep -rl "PRIVATE KEY" /ceremonie/c1/sleutelmap /ceremonie/c1/backup_public_cert.pem || true'), '',
    'in het publieke deel van de ceremonie staat geen privesleutel');
  assert.equal(await shell('grep -L "BEGIN ENCRYPTED PRIVATE KEY" /ceremonie/c1/wortel/*.pem || true'), '', 'de wortelsleutels dragen een wachtzin');
  assert.equal(await shell("find /ceremonie/c1 -name '*.prive.pem' | sed 's|.*/||' | sort | tr '\\n' ' '"),
    'teken.ed25519.prive.pem teken.mldsa87.prive.pem wortel.ed25519.prive.pem wortel.slhdsa256s.prive.pem',
    'de ceremonie laat alleen de wortel en de ondertekensleutels achter, niet die van de envelop');
  await installeer('c1', { teken: true, cert: true });
  // Wie er opende zegt het ondertekende register, en niet wat iemand in een pakket heeft gezet.
  await shell("cp -R /sleutelmap /houders/omgenoemd; cd /houders/omgenoemd/pakketten/*/; chmod u+w pakket; sed -i 's/ anna / mallory /' pakket; grep -q mallory pakket");
  await Promise.all([
    geslaagd(proefPakket('ac'), /gaat open met: anna,carla/),
    geslaagd(sleutel(['proef-pakket', '/houders/omgenoemd', '/houders/groep/ac'], {}, [['houders', '/houders', true]]), /gaat open met: anna,carla/),
    geweigerd(proefPakket('b'), 78, /te weinig sleutelhouders/),
    geslaagd(controle(['sleutelmap', '/run/rtg-sleutelmap']), /2 van 3 sleutelhouders nodig/),
    geweigerd(controle(['sleutelmap', '/run/rtg-sleutelmap'], andereKaart()), 65, /niet de sleutels van de vertrouwenskaart/),
  ]);
  stap('sleutelceremonie: 3 houders met eigen sleutel en wachtzin, envelop verzegeld naar 2 van 3, wortel apart; 1 houder opent niets');
}
/* Zestien bytes: een vaste letter over een willekeurige byte wijzigt in 1 op de 256 gevallen niets. */
const vermink = (bestand, plek = 5000) => `head -c 16 /dev/zero | dd of=${bestand} bs=1 seek=${plek} conv=notrunc 2>/dev/null`;
const andereKaart = () => ({ RTG_BACKUP_ROOT_IDS: ids.split(':').reverse().join(':') });

/* ---- 2. Hybride back-up -------------------------------------------------- */
async function hybrideBackup({ shell, backup, controle, veld }) {
  const b1 = await backup();
  const s1 = await stempelVan(b1);
  assert.match(b1.stdout, /hybride envelop rtg-hybride-1: AES-256-GCM, RSA-3072 \+ ML-KEM-1024; ondertekend ED25519 \+ ML-DSA-87/);
  const delen = Number(await veld(s1, 'database-delen'));
  assert.ok(delen >= 2, 'de dump moet over meer dan een deel gaan (was ' + delen + ')');
  assert.equal(await shell(GEEN_KLAARTEKST), '', 'geen plaintext- of tijdelijke back-upbestanden achterlaten');
  assert.equal(await veld(s1, 'rijen'), RIJEN);
  // Het grootboek zit erin (in delen), de sleutels van de app niet: alleen controlegetallen, van de ring een per regel.
  assert.equal(await shell(GELD + '/backups/' + s1 + '.manifest | tr "\\n" " "'), '2 ' + GENESIS + ' ' + MOTORSLEUTEL);
  assert.equal((await veld(s1, 'sleutelbestand')).replace(/ [0-9a-f]{64}$/gm, ''), 'secret.key\nvault.key\nvault.ring\nvault.ring');
  await shell('for k in $(cat /app-data/vault.ring) rtg-motor-money-snapshot-v1 geheim-uit-de-omgeving; do if grep -rlF -- "$k" /backups /offsite; then exit 1; fi; done');
  assert.match(b1.stderr, /nog nooit een sleutelset gemaakt/);
  // Geen privesleutel in de opslag, elk deel draagt de kop van de buitenste laag
  // en nooit die van een dump of archief, en de off-site kopie is compleet.
  await shell(`if grep -rl "PRIVATE KEY" /backups /offsite; then exit 1; fi
for f in /backups/postgres/${s1}.dump.pq.0* /backups/app/${s1}.tar.gz.pq.0* /backups/geld/${s1}.json.pq.0*; do [ "$(head -c 8 "$f")" = Salted__ ]; done
test -f /offsite/${s1}/.complete; cd /offsite/${s1}; sha256sum -c ${s1}.sha256 >/dev/null`);
  await Promise.all([
    geslaagd(controle(['sets']), /1 goed, 0 zonder handtekening, 0 onder een ingetrokken sleutel, 0 afgekeurd/),
    geslaagd(controle(['set', s1, '/offsite/' + s1]), /goed/),
    geslaagd(controle(['sets', '/offsite']), /1 goed, 0 zonder handtekening, 0 onder een ingetrokken sleutel, 0 afgekeurd/),
    geslaagd(controle(['keten']), /keten van 1 bewijsstukken is heel/),
    geslaagd(controle(['stand']), /goed: laatste set/),
    geweigerd(controle(['sets'], { RTG_BACKUP_ROOT_IDS: '' }), 78, /vertrouwenskaart/),
    geweigerd(controle(['sets'], andereKaart()), 65, /AFGEKEURD/),
  ]);
  stap('hybride back-up in ' + delen + ' delen met het grootboek van de motor: geen klaartekst en geen sleutel in de opslag, off-site kopie, controle met alleen publiek materiaal');
  return s1;
}

/* ---- Baan 1: de sleutelset, wat een NIEUWE server nodig heeft ------------- */
async function sleutelset({ shell, kopieen, sql, sleutel, backup, maakSleutelset, controle, proefherstel, veld }) {
  await shell(`mkdir -p /sleutelset/een /sleutelset/twee; printf x > /sleutelset/twee/x
mkdir -p /geheimen/leeg /geheimen/fout; printf 'k-ffffffffffffffff:%s\\n' "$(head -c 32 /dev/urandom | od -An -v -tx1 | tr -d ' \\n')" > /geheimen/fout/motor_state_key`);
  await Promise.all([
    geweigerd(maakSleutelset('/backups/sleutelset'), 78, /hoort nooit bij de back-ups/),
    geweigerd(maakSleutelset('/offsite/sleutelset'), 78, /hoort nooit bij de back-ups/),
    geweigerd(maakSleutelset('/sleutelset/twee'), 73, /niet leeg/),
    geweigerd(maakSleutelset('/sleutelset/een', { RTG_BACKUP_GEHEIMEN_DIR: '/geheimen/leeg' }), 78, /geen geheimen van de server/),
    geweigerd(maakSleutelset('/sleutelset/een', { RTG_BACKUP_GEHEIMEN_DIR: '/geheimen/fout' }), 78, /zit niet in motor_state_key/),
    geweigerd(maakSleutelset('/sleutelset/een', { RTG_BACKUP_ENVELOP: 'klassiek' }), 78, /alleen in de hybride envelop/),
  ]);
  assert.equal(await shell(inhoudVan('/sleutelset/een')), '', 'een geweigerde sleutelset laat niets achter');
  await geslaagd(maakSleutelset('/sleutelset/een'), /sleutelset \d{8}T\d{6}Z is gemaakt met 6 bestanden/);
  assert.equal(await shell('if grep -rlF -e geheim-uit-de-omgeving -e "PRIVATE KEY" /sleutelset/een; then exit 1; fi; ' + inhoudVan('/sleutelset/een')),
    'sleutelmap.tar sleutelset.manifest sleutelset.manifest.sig.ed25519 sleutelset.manifest.sig.mldsa87 sleutelset.pq.0001 sleutelset.pq.kem');
  const open = (groep, uit, env = {}) => sleutel(['sleutelset-open', '/sleutelset/een', '/houders/groep/' + groep, uit], { RTG_BACKUP_ROOT_IDS: ids, ...env },
    [['sleutelset', '/sleutelset'], ['houders', '/houders', true]]);
  await Promise.all([
    geslaagd(controle(['sleutelset', '/sleutelset/een']), /server\/env\.productie/),
    geslaagd(controle(['keten']), /keten van 2 bewijsstukken is heel/),
    geweigerd(open('b', '/sleutelset/uit-b'), 78, /te weinig sleutelhouders/),
    geweigerd(open('ac', '/sleutelset/uit-kaart', andereKaart()), 65, /afgekeurd/),
    geslaagd(open('ac', '/sleutelset/uit'), /geopend door anna,carla/),
  ]);
  await shell(`cd /sleutelset/uit; for f in server/*; do cmp "$f" "/geheimen/$(basename "$f")"; done; for f in app/*; do cmp "$f" "/app-data/$(basename "$f")"; done; test -f server/env.productie; test -f app/vault.ring; cd /; rm -rf /sleutelset/uit`);
  // Tijdens deze ronde komen er steeds rijen bij. De telling en de export horen hetzelfde moment te
  // zien; anders zegt het nummer in het manifest bij een drukke server elke keer iets verkeerds.
  await sql('CREATE TABLE druk(id int); CREATE TABLE klaar(id int);');
  const schrijver = sql('DO $$ BEGIN WHILE NOT EXISTS (SELECT 1 FROM klaar) LOOP INSERT INTO druk SELECT generate_series(1,50); COMMIT; PERFORM pg_sleep(0.005); END LOOP; END $$;');
  schrijver.catch(() => {});
  const onderDruk = await stempelVan(backup());
  await sql('INSERT INTO klaar VALUES (1);');
  await schrijver;
  const geteld = await veld(onderDruk, 'rijen'), uiteindelijk = Number(await sql('SELECT count(*) FROM druk;')) + Number(RIJEN);
  assert.ok(Number(geteld) > Number(RIJEN) && Number(geteld) < uiteindelijk, 'er is voor en na de telling geschreven: ' + geteld + ' van ' + uiteindelijk);
  await geslaagd(proefherstel(onderDruk, 'ac'), new RegExp(' ' + geteld + ' rijen in 4 tabellen, precies zoveel als toen'));
  await sql('DROP TABLE druk, klaar;');
  const stand = await shell('cat /backups/rtg-backup.stand');
  assert.match(stand, /^sleutelset=gedekt$/m);
  // De sleutels uit env.productie vergelijkt de app zelf: de getallen van de sidecar zijn de zijne.
  assert.deepEqual(stand.match(/^sleutelset-omgeving=(.*)$/m)[1].split(',').sort(), controlegetallen(OMGEVING).map(s => s.soort + ':' + s.getal).sort());
  // Een ring die langer wordt is een nieuwe sleutel: de oude sleutelset dekt die niet.
  await kopieen([['app-ring-langer', 'head -c 32 /dev/urandom | od -An -v -tx1 | tr -d " \\n" >> vault.ring; echo >> vault.ring', '/app-data']]);
  await geslaagd(backup({}, { app: 'app-ring-langer' }), /dekt de sleutels van nu niet meer/);
  stap('sleutelset: geweigerd naast de back-ups of als hij onvolledig zou zijn, gaat alleen open met twee houders, en de volgende ronde ziet dat hij de sleutels van nu dekt; de rijentelling klopt ook als er tijdens de back-up wordt geschreven');
  return onderDruk;
}

/* ---- Baan 1: aanvallen op het herstel, en het herstel zelf --------------- */
async function herstelbaan(deBaan, s1) {
  const { pg, mount, shell, kopieen, sql, maakSleutelset, herstel, proefherstel } = deBaan;
  const naSet = await sleutelset(deBaan);
  await sql("UPDATE bewijs SET tekst='bestaande rij';");
  // Sleutelmateriaal van de app zit bewust niet in de back-up; herstel mag het dus niet weggooien.
  await shell(`printf '%s' later > /app-data/db.json; printf '%s' tijdelijk > /app-data/later.json; printf x > "/app-data/raar 'q.json"
mkdir -p /app-data/tls /app-data/theater; printf '%s' certificaat > /app-data/tls/cert.pem; printf '%s' film > /app-data/theater/film`);
  const sleutelsVoor = await shell(SLEUTELBESTANDEN), geldVan = 'sha256sum /motor-data/state.json', geldVoor = await shell(geldVan);
  async function quarantaine() {
    assert.equal(await shell('test -d /app-data/.eap-restore-block && cat /app-data/.eap-restore-block/restore-id'), s1,
      'een begonnen herstel houdt EAP geblokkeerd onder exact deze herstelidentiteit');
  }
  async function intact(geblokkeerd) {
    assert.equal(await sql('SELECT tekst FROM bewijs;'), 'bestaande rij');
    assert.equal(await shell('cat /app-data/db.json /app-data/later.json'), 'latertijdelijk');
    assert.equal(await sql(RTG_DATABASES), 'rtg', 'er blijft geen halve of proefdatabase achter');
    assert.equal(await shell(APPMAP), (geblokkeerd ? ".eap-restore-block " : "") +
      "backups db.json later.json raar 'q.json secret.key theater tls vault.key vault.ring");
    if (geblokkeerd) await quarantaine();
    assert.equal(await shell(SLEUTELBESTANDEN), sleutelsVoor);
    assert.equal(await shell(geldVan + '; ' + inhoudVan('/motor-data')), geldVoor + '\nstate.json state.json.init');
  }
  // Andere servers: een zonder, een met een andere en een met een verloren sleutel, en een met een ander grootboek.
  await kopieen([['app-zonder', 'rm vault.key', '/app-data'], ['app-ander', 'head -c 32 /dev/urandom > secret.key', '/app-data'],
    ['app-ring', 'sed -i 1d vault.ring', '/app-data'], ['motor-ander', geldstand(ANDER_GENESIS, 4096) + ' > state.json', '/motor-data']]);
  const geldAnder = () => shell('sha256sum /m/state.json; ls -A /m | wc -l', '1000:1000', mount('motor-ander', '/m', true));
  const anderVoor = await geldAnder();
  await shell('mkdir /sleutelset/ander; cp -R /sleutelset/een /sleutelset/vals; ' + vermink('/sleutelset/vals/sleutelset.pq.0001', 500));
  await geslaagd(maakSleutelset('/sleutelset/ander', {}, { app: 'app-ander' }));
  const SET = { RTG_RESTORE_SLEUTELSET_DIR: '/sleutelset/een' };
  const vreemd = '/houders/anna/';
  // [wat, schade aan een eigen kopie van de opslag of null, groep, env, code, patroon, andere volumes]
  const AANVALLEN = [
    ['verkeerde bevestiging', null, 'ac', { RTG_RESTORE_CONFIRM: 'verkeerd' }, 78],
    ['de bevestiging van een proef start geen herstel', null, 'ac', { RTG_RESTORE_CONFIRM: 'PROEF-' + s1 }, 78],
    ['geen sleutelhouders en geen sleutels', null, '', {}, 78, /sleutelhouders/],
    ['alleen de klassieke privesleutel', null, '', KLASSIEKE_SLEUTEL, 78, /BEIDE/],
    ['sleutels die niet de ontvanger zijn', null, '', { RTG_BACKUP_PRIVATE_KEY_FILE: vreemd + 'houder.prive.pem',
      RTG_BACKUP_KEM_PRIVATE_KEY_FILE: vreemd + 'houder.kem.prive.pem', RTG_BACKUP_PRIVATE_KEY_PASS_FILE: vreemd + 'wachtzin' }, 78, /hoort niet bij set/],
    ['geen vertrouwenskaart', null, 'ac', { RTG_BACKUP_ROOT_IDS: '' }, 78, /vertrouwenskaart/],
    ['een andere vertrouwenskaart', null, 'ac', andereKaart(), 65, /niet te vertrouwen/],
    ['een hybride set als klassiek behandelen', null, 'ac', { RTG_RESTORE_ENVELOP: 'klassiek', ...KLASSIEKE_SLEUTEL }, 78, /hybride set/],
    ['een sleutelhouder alleen', null, 'b', {}, 78, /te weinig sleutelhouders/],
    ['twee mensen die geen houder van deze envelop zijn', null, 'de', {}, 78, /te weinig sleutelhouders/],
    ['een verkeerde wachtzin', null, 'fout', {}, 78, /de sleutel van anna opent zijn laag niet/],
    ['manifest gewijzigd', `printf 'extra=1\\n' >> ${s1}.manifest`, 'ac', {}, 65, /handtekeningen onder .* kloppen niet/],
    ['post-quantumhandtekening vervangen (de klassieke klopt nog)', `head -c 4627 /dev/urandom > ${s1}.manifest.sig.mldsa87`, 'ac', {}, 65, /beide kloppen/],
    ['klassieke handtekening vervangen (de post-quantum klopt nog)', `head -c 64 /dev/urandom > ${s1}.manifest.sig.ed25519`, 'ac', {}, 65, /beide kloppen/],
    ['post-quantumhandtekening weggehaald', `rm ${s1}.manifest.sig.mldsa87`, 'ac', {}, 65, /beide kloppen/],
    ['een deel gewijzigd', vermink(`postgres/${s1}.dump.pq.0002`), 'ac', {}, 65, /dump\.pq\.0002 is beschadigd of veranderd/],
    ['een deel weggehaald', `rm postgres/${s1}.dump.pq.0002`, 'ac', {}, 65, /dump\.pq\.0002 ontbreekt/],
    ['de sleutelkapsel vervangen', `head -c 1568 /dev/urandom > postgres/${s1}.dump.pq.kem`, 'ac', {}, 65, /dump\.pq\.kem is beschadigd of veranderd/],
    ['een deel gewijzigd en de controlesomlijst opnieuw berekend', vermink(`postgres/${s1}.dump.pq.0001`) + `
sha256sum $(sed 's/^[0-9a-f]*  //' ${s1}.sha256) > nieuw; mv nieuw ${s1}.sha256`, 'ac', {}, 65, /niet de lijst die ondertekend is/],
    ['de set vervangen door een klassieke set met dezelfde stempel',
      `rm ${s1}.manifest* postgres/${s1}.dump.pq.* app/${s1}.tar.gz.pq.*; true > postgres/${s1}.dump.cms`, 'ac', {}, 78, /niet stilzwijgend teruggezet/],
    ['de momentopname van de sleutelmap vervangen', `head -c 4096 /dev/urandom > sleutels/${s1}.sleutels.tar`, 'ac', {}, 65, /momentopname/],
    ['de geldstand gewijzigd', vermink(`geld/${s1}.json.pq.0001`), 'ac', {}, 65, /json\.pq\.0001 is beschadigd of veranderd/],
    ['de geldstand weggehaald', `rm geld/${s1}.json.pq.*`, 'ac', {}, 65, /json\.pq\.0001 ontbreekt/],
    ['een ander grootboek op het motorvolume', null, 'ac', {}, 78, /ANDER grootboek/, { motor: 'motor-ander' }],
    ['geen plek voor het grootboek', null, 'ac', { RTG_BACKUP_MOTOR_DIR: '' }, 78, /wijst geen map aan/],
    ['een sleutelbestand ontbreekt', null, 'ac', {}, 78, /deze sleutelbestanden .*: vault\.key\./, { app: 'app-zonder' }],
    ['een ander sleutelbestand', null, 'ac', {}, 78, /deze sleutelbestanden .*: secret\.key\./, { app: 'app-ander' }],
    ['een sleutelring die een sleutel kwijt is', null, 'ac', {}, 78, /deze sleutelbestanden .*: vault\.ring\./, { app: 'app-ring' }],
    ['een gewijzigde sleutelset', null, 'ac', { RTG_RESTORE_SLEUTELSET_DIR: '/sleutelset/vals' }, 65, /sleutelset is afgekeurd/, { app: 'app-zonder' }],
    ['een sleutelset met andere sleutels', null, 'ac', { RTG_RESTORE_SLEUTELSET_DIR: '/sleutelset/ander' }, 78, /ook in de sleutelset/, { app: 'app-ander' }],
  ];
  await kopieen(AANVALLEN.map(([, kapot], i) => ['aanval' + i, kapot]).filter(([, kapot]) => kapot));
  await Promise.all(AANVALLEN.map(async ([wat, kapot, groep, env, code, patroon, elders = {}], i) => {
    try { await geweigerd(herstel(s1, groep, env, { opslag: kapot ? 'aanval' + i : 'backup', ...elders }), code, patroon); }
    catch (e) { e.message = 'aanval "' + wat + '": ' + e.message; throw e; }
  }));
  // Een aanvaller die op de opslag kan schrijven, verzegelt zijn eigen dump met de publieke sleutels en
  // legt die neer zodra de set is gekeurd. Zonder de vergelijking per deel zou die worden teruggezet.
  await kopieen([['wissel', `mkdir klaar; d=$(grep -c '[.]dump[.]pq[.]0' ${s1}.sha256); kem=$(sed -n 's/^ontvanger-postquantum=.*://p' ${s1}.manifest)
( ENVELOP_ROL=aanvaller; . /usr/local/bin/rtg-backup-envelop; envelop_werkmap soepel; ENVELOP_TOETS_EERSTE=''
head -c $((d * 1048576 - 9)) /dev/urandom | envelop_verzegel_stroom klaar/${s1}.dump.pq /publiek/backup_public_cert.pem /sleutelmap/sleutels/$kem.pub 1
envelop_publiceer klaar/${s1}.dump.pq "$d"; envelop_ruim_op )`]]);
  await geweigerd(herstel(s1, 'ac', { PATH: '/nep/wissel:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin' }, { opslag: 'wissel', extra: [['wissel', '/schrijf'], ['nep', '/nep', true]] }), 65,
    /gaat niet open \(postgres\/\S+\.dump\.pq\.kem is veranderd nadat de set was gekeurd\); er is niets aangeraakt/);
  await intact(false); // Alle weigeringen hierboven vallen voor de herstelstart.
  assert.equal(await geldAnder(), anderVoor);
  // Ook een echte set kan bij het terugzetten halverwege stuklopen. De nieuwe
  // database staat dan nog naast de bestaande en verdwijnt weer.
  await sql(`CREATE FUNCTION weiger() RETURNS event_trigger LANGUAGE plpgsql AS 'BEGIN RAISE EXCEPTION ''proef: halverwege stuk''; END';
CREATE EVENT TRIGGER weiger ON ddl_command_start WHEN TAG IN ('CREATE TABLE') EXECUTE FUNCTION weiger();`, 'template1');
  const halverwege = await herstel(s1, 'ac');
  await sql('DROP EVENT TRIGGER weiger; DROP FUNCTION weiger();', 'template1');
  assert.ok(halverwege.status !== 0 && halverwege.status !== 74, gezegd(halverwege));
  assert.match(halverwege.stderr, /proef: halverwege stuk/);
  await intact(true);
  stap(AANVALLEN.length + ' aanvallen op het herstel geweigerd en een herstel dat halverwege stukliep: de bestaande database, appgegevens, sleutels en het grootboek bleven onaangeroerd');

  const proef = await geslaagd(proefherstel(s1, 'ac'), /proef geslaagd/);
  assert.match(proef.stdout, /verslag: stempel=\S+ wijze=proef envelop=hybride duur-seconden=\d+ database-bytes=\d+ app-bytes=\d+ tabellen=2 rijen=60001 rijen-in-back-up=60001 geld=gecontroleerd sleutelbestanden=gelijk omgevingssleutels=niet-vergeleken sleutelhouders=anna,carla/);
  assert.match(proef.stderr, /env\.productie zijn NIET vergeleken: env\.productie is hier niet te lezen/);
  // Een set die niet in het werkgeheugen past: het herstel zegt wat er nodig is, en met een map gaat het door.
  const krap = { wijze: 'proef', hard: HARD.map(a => a.replace('size=128m', 'size=40m')) };
  await geweigerd(herstel(s1, 'ac', {}, krap), 73, /er is niets aangeraakt\. Wijs een map .* RTG_RESTORE_WORK_HOST_DIR voor npm run live:restore/);
  await shell('chown 1000:1000 /werk', '0:0', mount('werk', '/werk'));
  await geslaagd(herstel(s1, 'ac', { RTG_RESTORE_WORK_DIR: '/werk' }, { ...krap, extra: [['werk', '/werk']] }), /in \/werk op schijf en niet in werkgeheugen/);
  assert.equal(await shell('ls -A /werk', '1000:1000', mount('werk', '/werk')), '', 'van de klaartekst blijft niets in de werkmap');
  // env.productie tegenover de laatste sleutelset van voor de back-up: gelijk, gewisseld, en gewisseld met de
  // oude in de ring. Van s1 is er alleen een sleutelset van erna, en dan heet het nooit gelijk.
  const envVan = (map, env = {}) => ({ RTG_RESTORE_ENV_FILE: '/geheimen' + map + '/env.productie', ...env });
  await geslaagd(proefherstel(s1, 'ac', envVan('')), /omgevingssleutels=niet-vergeleken[^]*NIET vergeleken: er is alleen een sleutelset van NA deze back-up/);
  await geslaagd(proefherstel(naSet, 'ac', envVan('')), /omgevingssleutels=gelijk/);
  await geslaagd(proefherstel(naSet, 'ac', envVan('/gewisseld')), /omgevingssleutels=afwijkend[^]*LET OP: env\.productie mist een sleutel .*: RTG_ENC \(/);
  await geslaagd(proefherstel(naSet, 'ac', envVan('/ring', SET)), /omgevingssleutels=gelijk/);
  // Een export waar rijen aan ontbreken kan voor de rest heel zijn. Het echte manifest zou dan een hoger
  // aantal noemen; hier zet de proefnemer dat er met de echte ondertekensleutels in.
  await kopieen([['rij-mist', `chmod u+w ${s1}.manifest*; sed -i 's/^rijen=60001$/rijen=60002/' ${s1}.manifest; grep -q '^rijen=60002$' ${s1}.manifest
( ENVELOP_ROL=proefnemer; . /usr/local/bin/rtg-backup-envelop; envelop_werkmap soepel; envelop_teken teken ${s1}.manifest /teken/teken.ed25519.prive.pem /teken/teken.mldsa87.prive.pem )`]]);
  const MIST = /er zijn 60001 rijen teruggezet en toen de back-up werd gemaakt waren het er 60002/;
  await geweigerd(proefherstel(s1, 'ac', {}, 'rij-mist'), 65, MIST);
  await intact(true);
  // Op dezelfde server: het grootboek is intussen verder en de ring heeft er een sleutel bij. Beide blijven staan.
  await shell(geldstand(GENESIS, 5000) + ' > /motor-data/state.json; echo nieuwere-sleutel >> /app-data/vault.ring');
  const geldNieuwer = await shell(geldVan), sleutelsNieuwer = await shell(SLEUTELBESTANDEN);
  const echt = await geslaagd(herstel(s1, 'ac', { RTG_RESTORE_COMPOSE: 'docker compose -f x.yml' }), /wijze=herstel envelop=hybride .* geld=behouden sleutelbestanden=gelijk/);
  assert.equal(await sql('SELECT id,bedrag,tekst FROM bewijs;'), '1|42.15|originele rij');
  assert.equal(await sql('SELECT count(*) FROM groot;'), '60000');
  assert.equal(await sql("SELECT extname FROM pg_extension WHERE extname='pg_trgm';"), 'pg_trgm');
  assert.equal(await sql("INSERT INTO bewijs(bedrag,tekst) VALUES(1.05,'na herstel') RETURNING id;"), '2\nINSERT 0 1');
  // Wat bewust niet in de back-up zit blijft staan; wat de set niet kent gaat opzij en wordt niet gewist.
  assert.match(echt.stdout, /zit niet in de set; het is opzij gezet .*: later\.json raar 'q\.json/);
  // De vervangen stand staat er nog, en het herstel zegt waar, hoe groot en hoe hij weg kan.
  const oudeDb = (await sql(RTG_DATABASES)).match(/^rtg,(rtg_voor_herstel_\d{8}_\d{6})$/)[1];
  assert.equal(await sql('SELECT tekst FROM bewijs;', oudeDb), 'bestaande rij');
  assert.equal(await shell('cat /app-data/voor-herstel-*.db.json'), 'later');
  assert.match(echt.stdout, new RegExp('database ' + oudeDb + ' \\(\\d+ MiB\\)[^]*bestand voor-herstel-\\S+\\.db\\.json\\n[^]*nog \\d+ MiB vrij[^]*volledige persoonsgegevens[^]*' +
    '  docker compose -f x\\.yml exec postgres dropdb --username=rtg ' + oudeDb + "\\n[^]*  docker compose -f x\\.yml exec app rm -rf -- '/app/server/data/voor-herstel-"));
  assert.equal(await shell('cat /app-data/db.json; test ! -e /app-data/later.json; test -f /app-data/backups/20261209/.complete; cat /app-data/tls/cert.pem /app-data/theater/film /app-data/voor-herstel-*.later.json'),
    '{"bewijs":"origineel"}\ncertificaatfilmtijdelijk');
  assert.equal(await shell(geldVan), geldNieuwer);
  assert.equal(await shell(SLEUTELBESTANDEN), sleutelsNieuwer);
  // De enige uitgang die iets anders zegt dan "intact": de wissel zelf liep vast.
  // Dan heet dat ook zo (74), en hetzelfde herstel opnieuw draaien maakt het af.
  const vervang = { RTG_RESTORE_GELD: 'vervang' };
  await shell('chown 0:0 /app-data /app-data/db.json; chmod 1777 /app-data', '0:0');
  await geweigerd(herstel(s1, 'ac', vervang), 74, /HALVERWEGE AFGEBROKEN/);
  assert.equal(await shell(geldVan), geldNieuwer);
  await shell('chown 1000:1000 /app-data /app-data/db.json; chmod 700 /app-data', '0:0');
  const afgemaakt = await geslaagd(herstel(s1, 'ac', vervang), /geld=vervangen/);
  assert.equal(await sql('SELECT count(*) FROM groot;'), '60000');
  // Elke stand van voor een herstel staat er nog, ook die van voor de vastgelopen wissel: geen naam wordt hergebruikt.
  assert.equal(zonderTijd(await sql(RTG_DATABASES)), 'rtg,rtg_voor_herstel_T,rtg_voor_herstel_T,rtg_voor_herstel_T_2');
  assert.equal(await sql('SELECT tekst FROM bewijs;', oudeDb), 'bestaande rij');
  const EIGEN = '.complete .eap-restore-block backups db.json secret.key theater tls vault.key vault.ring';
  assert.equal(zonderTijd(await shell(APPMAP)), EIGEN + " voor-herstel-T.db.json voor-herstel-T.later.json voor-herstel-T.raar 'q.json voor-herstel-T..complete voor-herstel-T.db.json");
  // De opruimopdracht zoals hij er staat, letterlijk uitgevoerd.
  const opdrachten = afgemaakt.stdout.split('LET OP: dit zijn volledige persoonsgegevens')[1].split('\n').map(r => r.replace('[herstel]   ', ''));
  const weg = opdrachten.filter(r => r.startsWith('dropdb '));
  assert.equal(weg.length, 3);
  for (const r of weg) await geslaagd(dockerNaast(['exec', pg, 'dropdb', '--username=rtg', r.split(' ')[1]]));
  await shell(opdrachten.find(r => r.startsWith('rm -rf -- ')));
  assert.equal(await sql(RTG_DATABASES), 'rtg');
  assert.equal(await shell(APPMAP), EIGEN);
  await quarantaine(); // Ook geslaagd herstel en opruimen zijn geen uitvoervrijgave.
  assert.equal(await shell(SLEUTELBESTANDEN), sleutelsNieuwer);
  // Uitdrukkelijk vervangen: het grootboek van de set staat er, het vorige ligt ernaast.
  assert.equal(await shell(geldVan), geldVoor);
  assert.match(await shell('sha256sum /motor-data/state.json.voor-herstel-*; ' + inhoudVan('/motor-data')),
    new RegExp('^' + geldNieuwer.slice(0, 64) + ' .*\\nstate\\.json state\\.json\\.init state\\.json\\.voor-herstel-\\d{8}T\\d{6}Z$'));
  stap('herstelproef zonder iets te overschrijven en echt herstel door anna en carla: rij, bedrag, sequence, extensie en appdata kloppen, een nieuwer grootboek en een langere sleutelring blijven staan; een vastgelopen wissel is te herhalen; wat is vervangen staat er nog naast tot de genoemde opdracht het opruimt');

  // De server is weg: alleen de back-up, de sleutelset, de vertrouwenskaart en twee sleutelhouders zijn er nog.
  const leeg = { app: 'app-leeg', motor: 'motor-leeg' };
  const elders = (script, user) => shell(script, user, [...mount('app-leeg', '/a'), ...mount('motor-leeg', '/m')]);
  await sql('DROP DATABASE rtg WITH (FORCE);', 'postgres');
  const nieuw = await geslaagd(herstel(s1, 'ac', SET, leeg), /geld=geplaatst sleutelbestanden=geplaatst omgevingssleutels=\S+ sleutelhouders=anna,carla/);
  assert.match(nieuw.stdout, new RegExp('grootboek is teruggezet: genesis ' + GENESIS + ', verzegeld met sleutel ' + MOTORSLEUTEL));
  assert.equal(await sql('SELECT id,bedrag,tekst FROM bewijs;'), '1|42.15|originele rij');
  assert.equal(await elders(SLEUTELBESTANDEN.replace('/app-data', '/a')), sleutelsVoor);
  assert.equal((await elders('sha256sum /m/state.json')).slice(0, 64), geldVoor.slice(0, 64));
  // Precies deze bestanden, en geen enkel leesbaar voor een ander dan de app. De volumes waren
  // nieuw en niemand heeft de rechten klaargezet: dat hoort het image zelf goed te doen.
  assert.equal(await elders(inhoudVan('/a') + '; ' + inhoudVan('/m') + '; find /a /m -type f ! -perm 600'),
    '.complete .eap-restore-block db.json secret.key vault.key vault.ring state.json');
  // Een sleutelring die een sleutel kwijt is, komt uit de sleutelset; de huidige gaat opzij en wordt niet gewist.
  await geslaagd(herstel(s1, 'ac', SET, { app: 'app-ring' }), /geld=behouden sleutelbestanden=geplaatst/);
  assert.match(await shell(inhoudVan('/r'), '1000:1000', mount('app-ring', '/r', true)), /voor-herstel-\d{8}T\d{6}Z\.vault\.ring/);
  // Wie de huidige sleutels en het huidige grootboek uitdrukkelijk wil houden, houdt ze.
  // Mist er een rij, dan gaat een echt herstel door: iets terug is meer dan niets. Het zegt het wel.
  const anders = await geslaagd(herstel(s1, 'ac', { RTG_RESTORE_GELD: 'behoud', RTG_RESTORE_SLEUTELS: 'behoud' }, { app: 'app-ander', motor: 'motor-ander', opslag: 'rij-mist' }), /geld=behouden sleutelbestanden=afwijkend/);
  assert.match(anders.stderr, MIST);
  assert.equal(await geldAnder(), anderVoor);
  stap('herstel op een lege server: database, appdata, sleutelbestanden en het grootboek komen terug uit de back-up en de sleutelset; niets wat er lag wordt gewist');
  return Number(echt.stdout.match(/duur-seconden=(\d+)/)[1]);
}

/* ---- Baan 2: rotatie zonder verlies van historische toegang, en intrekken - */
async function sleutelbaan({ mount, shell, kopieen, sleutel, proefPakket, backup, controle, proefherstel, installeer, veld }, s1) {
  /* Een sidecar die doorloopt terwijl zijn sleutels worden vervangen: eerst de sleutelmap, en de
   * ondertekensleutels pas later. Hij begint een ronde zodra /backups/ga er ligt. */
  await kopieen([['sc-backup', 'true'], ['sc-off', 'true', '/offsite'], ['sc-map', 'true', '/sleutelmap'], ['sc-teken', 'true', '/teken']]);
  const sc = naam + '-sidecar';
  databases.push(sc);
  const loopt = backup({ RTG_BACKUP_ONCE: '0', RTG_BACKUP_KEYS_DIR: '/sc-map', RTG_BACKUP_SIGN_DIR: '/sc-teken', PATH: '/nep/wacht:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin' },
    { extra: [['sc-map', '/sc-map', true], ['sc-teken', '/sc-teken', true], ['nep', '/nep', true]], opslag: 'sc-backup', offsite: 'sc-off', hard: [...HARD, '--name', sc] });
  const ronde = async (uitslag, stukken, ga = true) => {
    const toets = `[ ! -e /backups/ga ] && [ "$(ls /backups/uitvoeringen/*.uitvoering | wc -l)" -eq ${stukken} ] && pgrep -f nep/wacht/sleep && grep -qx laatste-uitslag=${uitslag} /backups/rtg-backup.stand`;
    if (ga) await geslaagd(dockerNaast(['exec', sc, 'touch', '/backups/ga']));
    let r;
    for (let n = 0; n < 240; n++) {
      if (n) await new Promise(v => setTimeout(v, 250));
      r = await dockerNaast(['exec', sc, 'sh', '-c', toets]);
      if (r.status === 0) return;
    }
    throw new Error('de sidecar kwam niet aan een ronde "' + uitslag + '" met ' + stukken + ' bewijsstukken\n' + gezegd(docker(['logs', sc], { magFalen: true })) + gezegd(r));
  };
  const wissel = (wat, van) => shell('find /k -mindepth 1 -delete; cp -R ' + van + '/. /k/; chown -R 1000:1000 /k', '0:0', mount(wat, '/k'));
  await ronde('geslaagd', 2, false);
  /* Een sleutel geldt tot en niet tot en met zijn einde. Een stuk uit dezelfde seconde als de wissel
   * wordt dus afgekeurd; HERSTELKIT.md laat daarom eerst de back-up stoppen. Deze sidecar loopt met opzet door. */
  await new Promise(v => setTimeout(v, 1100));
  await geslaagd(sleutel(['roteer-teken', '/ceremonie/c2', '/ceremonie/c1/sleutelmap', '/ceremonie/c1/wortel'], WORTEL));
  await wissel('sc-map', '/ceremonie/c2/sleutelmap');
  await ronde('mislukt', 2);
  await wissel('sc-teken', '/ceremonie/c2/teken');
  await ronde('geslaagd', 3);
  // De eerste ronde rekende alles na, deze alleen haar eigen set; het bewijsstuk zegt welke van de twee.
  assert.equal(await shell('grep -h ^controle= $(ls /k/uitvoeringen/*.uitvoering | tail -2)', '1000:1000', mount('sc-backup', '/k', true)), 'controle=volledig\ncontrole=nieuwste-volledig');
  docker(['stop', sc]);
  const gemeld = (await loopt).stderr;
  // De tweede ronde: dat hij mislukte en dat er geen stuk van is, staat allebei nog op stderr.
  assert.match(gemeld, /MISLUKT: [^\n]*niet de sleutel die het sleutelregister als actief noemt[^]*de mislukking is niet als bewijsstuk vast te leggen/);
  await installeer('c2');
  await geslaagd(controle(['keten'], HUIDIG, 'sc-backup'), /keten van 3 bewijsstukken is heel/);
  stap('een sidecar die doorloopt tijdens een sleutelwissel: de ronde ertussen mislukt en zegt dat, er komt geen verkeerd stuk in de keten en de volgende ronde is weer goed');
  const standNu = () => shell('cat /backups/rtg-backup.stand; ls -R /backups | sha256sum');
  // De keuring voor een uitrol ziet een verkeerde sleutel voordat er iets draait, en schrijft niets.
  const standVoor = await standNu();
  await geweigerd(backup({ RTG_BACKUP_KEUR: '1' }), 78, /niet de sleutel die het sleutelregister als actief noemt/);
  assert.equal(await standNu(), standVoor);
  await geweigerd(backup(), 78, /niet de sleutel die het sleutelregister als actief noemt/);
  await installeer('c2', { teken: true });
  const standRood = await standNu();
  await geslaagd(backup({ RTG_BACKUP_KEUR: '1', PGHOST: 'bestaat-niet.invalid' }), /keuring geslaagd: envelop hybride/);
  assert.equal(await standNu(), standRood);
  const tweede = await backup();
  const s2 = await stempelVan(tweede);
  // De off-site plek van deze proef is een gewone schijf, en dat zegt de meting ook.
  assert.match(tweede.stderr, /vanaf deze server te wissen/);
  await shell('chown 0:0 /offsite/.wisproef; chown 0:0 /offsite; chmod 1777 /offsite', '0:0');
  // Wie de oude ondertekensleutel nog heeft, maakt er na de rotatie geen geldige set meer mee.
  await kopieen([['vervalser', 'true'], ['vervalser-off', 'true', '/offsite']]);
  await backup({ RTG_BACKUP_KEYS_DIR: '/ceremonie/c1/sleutelmap', RTG_BACKUP_SIGN_DIR: '/ceremonie/c1/teken' },
    { extra: [['ceremonie', '/ceremonie', true]], opslag: 'vervalser', offsite: 'vervalser-off' });
  const vals = await shell("ls /v/*.manifest | sed -n '$p' | sed 's|.*/||; s|[.]manifest$||'", '1000:1000', mount('vervalser', '/v', true));
  assert.ok(/^\d{8}T\d{6}Z$/.test(vals) && vals > s2, 'de vervalser heeft een set neergezet (' + vals + ')');
  await Promise.all([
    geslaagd(controle(['sets'], HUIDIG), /2 goed, 0 zonder handtekening, 0 onder een ingetrokken sleutel, 0 afgekeurd/),
    // Het register in een oude set is ouder dan wat de kaart nu als minimum noemt.
    geweigerd(controle(['set', s1], { RTG_BACKUP_REGISTER_MIN: '2' }), 65, /verouderd register/),
    geslaagd(controle(['set', s1], { ...HUIDIG, RTG_BACKUP_REGISTER_MIN: '2' })),
    geweigerd(controle(['set', vals], HUIDIG, 'vervalser'), 65, /al uitgefaseerd/),
    geweigerd(proefherstel(vals, 'ac', HUIDIG, 'vervalser'), 65, /al uitgefaseerd/),
  ]);
  stap('nieuwe ondertekensleutels: de keuring vooraf ziet een verkeerde sleutel zonder iets te schrijven, de oude set blijft geldig, de oude sleutel tekent geen nieuwe set meer, een verouderd register wordt geweigerd');

  await geslaagd(sleutel(['roteer-envelop', '/ceremonie/c3', '/ceremonie/c2/sleutelmap', '/ceremonie/c1/wortel', '2', pub('dirk'), pub('eva'), pub('anna')], WORTEL));
  await installeer('c3');
  await geweigerd(backup(), 78, /niet de klassieke envelopsleutel die het sleutelregister als actief noemt/);
  await installeer('c3', { cert: true });
  const derde = await backup();
  const s3 = await stempelVan(derde);
  assert.doesNotMatch(derde.stderr, /vanaf deze server te wissen/);
  assert.equal(await shell(WISPROEVEN), 'nog-niet-gemeten wissen-lukte wissen-geweigerd', 'de wisproef meet of de off-site plek echt niet te wissen is');
  assert.notEqual(await veld(s3, 'ontvanger-postquantum'), await veld(s1, 'ontvanger-postquantum'));
  await Promise.all([
    geslaagd(proefPakket('acd'), /elk sleutelpakket gaat open/),
    geslaagd(proefherstel(s1, 'ac', HUIDIG), /sleutelhouders=anna,carla/),
    geweigerd(proefherstel(s3, 'bc'), 78, /te weinig sleutelhouders/),
  ]);
  await geslaagd(proefherstel(s3, 'de'), /sleutelhouders=dirk,eva/);
  stap('nieuwe envelopsleutels en nieuwe houders: de set van voor de rotatie gaat nog open met de houders van toen, de nieuwe alleen met de nieuwe');

  await geslaagd(sleutel(['herverpak', '/ceremonie/c4', '/ceremonie/c3/sleutelmap', '/ceremonie/c1/wortel', '/houders/groep/acd', '2', pub('bob'), pub('dirk'), pub('eva')], WORTEL));
  await installeer('c4');
  await Promise.all([
    geslaagd(proefherstel(s1, 'be', HUIDIG), /sleutelhouders=bob,eva/),
    geweigerd(proefherstel(s1, 'ac', HUIDIG), 78, /te weinig sleutelhouders/),
    geslaagd(controle(['sleutelmap', '/run/rtg-sleutelmap']), /volgnummer 4/),
  ]);
  stap('sleutelpakketten opnieuw verzegeld naar een andere groep houders; oude en nieuwe sets gaan open met de nieuwe groep');

  const tekensleutel = async st => (await veld(st, 'teken-klassiek')).replace('ED25519:', '');
  await geslaagd(sleutel(['trek-in', await tekensleutel(s1), '/ceremonie/c5', '/ceremonie/c4/sleutelmap', '/ceremonie/c1/wortel'], WORTEL), /minimale registernummer is nu 5/);
  await installeer('c5');
  let na = { ...HUIDIG, RTG_BACKUP_REGISTER_MIN: '5' };
  // De back-up zelf gaat door: de oude set telt apart en maakt de stand niet blijvend rood,
  // ook niet op een off-site plek waar niets meer weg kan. De bewijsketen blijft heel.
  const naIntrekken = await backup({ RTG_BACKUP_REGISTER_MIN: '5' });
  const s4 = await stempelVan(naIntrekken);
  assert.match(naIntrekken.stderr, new RegExp('INGETROKKEN set ' + s1));
  assert.match(naIntrekken.stderr, new RegExp('INGETROKKEN off-site set ' + s1));
  assert.match(naIntrekken.stdout, /2 onder een ingetrokken sleutel, 0 afgekeurd/);
  await Promise.all([
    geweigerd(controle(['set', s1], na), 65, /is ingetrokken/),
    geslaagd(controle(['set', s3], na)),
    geweigerd(controle(['set', s3], { RTG_BACKUP_REGISTER_MIN: '5' }), 65, /verouderd register/),
    geslaagd(controle(['keten'], na)),
    geweigerd(proefherstel(s1, 'be', na), 65, /is ingetrokken/),
    geslaagd(proefherstel(s3, 'be', na), /proef geslaagd/),
  ]);
  stap('ingetrokken oude ondertekensleutel: zijn set wordt geweigerd (ook bij herstel) en telt apart; een ouder register dan de kaart noemt telt niet; de keten blijft heel');

  // De zware variant: de HUIDIGE ondertekensleutel is gestolen. Eerst een nieuwe, dan de oude intrekken.
  await geslaagd(sleutel(['roteer-teken', '/ceremonie/c6', '/ceremonie/c5/sleutelmap', '/ceremonie/c1/wortel'], WORTEL));
  await geslaagd(sleutel(['trek-in', await tekensleutel(s4), '/ceremonie/c7', '/ceremonie/c6/sleutelmap', '/ceremonie/c1/wortel'], WORTEL), /minimale registernummer is nu 7/);
  await installeer('c7', { teken: 'c6' });
  na = { ...HUIDIG, RTG_BACKUP_REGISTER_MIN: '7' };
  // De staart van de keten is door de gestolen sleutel getekend en door niets gedekt: een ronde rood.
  await geweigerd(backup({ RTG_BACKUP_REGISTER_MIN: '7' }), 65, /door geen later stuk gedekt/);
  // Daarna dekt het nieuwe stuk de keten en is alleen wat de gestolen sleutel tekende nog verdacht.
  const s5 = await stempelVan(backup({ RTG_BACKUP_REGISTER_MIN: '7' }));
  await Promise.all([
    geslaagd(controle(['keten'], na)),
    geweigerd(controle(['set', s4], na), 65, /is ingetrokken/),
    geslaagd(proefherstel(s5, 'be', na), /proef geslaagd/),
  ]);
  stap('gestolen huidige ondertekensleutel: vervangen en ingetrokken; een ronde rood, daarna dekt de nieuwe sleutel de keten en zijn alleen de sets van de gestolen sleutel geweigerd');
  return [s2, s3, s4, s5];
}

/* ---- Baan 3: geen stille terugval; veilig stoppen, vastleggen en melden -- */
async function afwijkingenbaan({ mount, shell, kopieen, sql, backup, controle, herstel }, s1) {
  const aantalSets = () => shell('ls /backups/*.sha256 | wc -l');
  const voor = await aantalSets();
  await geweigerd(backup({ PATH: '/nep:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin' }, { extra: [['nep', '/nep', true]] }), 69, /niet gevalideerd/);
  await geweigerd(backup({ RTG_BACKUP_KEYS_DIR: '' }), 78, /GEEN klassieke back-up/);
  assert.equal(await aantalSets(), voor, 'een geweigerde start maakt geen set, ook geen klassieke');
  await geweigerd(controle(['stand']), 1, /mislukt/);
  // Een klassieke set bestaat alleen als iemand daar uitdrukkelijk om vraagt, en gaat alleen zo weer terug.
  const klassiek = await backup({ RTG_BACKUP_ENVELOP: 'klassiek', RTG_BACKUP_PUBLIC_CERT_FILE: '/run/secrets/public.pem' });
  const sk = await stempelVan(klassiek);
  assert.match(klassiek.stderr, /ALLEEN KLASSIEK versleuteld/);
  assert.equal(await shell(GEEN_KLAARTEKST), '');
  await sql("UPDATE bewijs SET tekst='bestaande rij' WHERE id=1;");
  await kopieen([['somfout', `printf '%s\\n' 'ongeldige controlesom' > ${sk}.sha256`]]);
  const opVerzoek = { RTG_RESTORE_ENVELOP: 'klassiek' };
  const [, , fout] = await Promise.all([
    geweigerd(herstel(sk, '', KLASSIEKE_SLEUTEL), 78, /niet stilzwijgend teruggezet/),
    geweigerd(herstel(sk, '', opVerzoek), 78, /privesleutel ontbreekt/),
    herstel(sk, '', { ...KLASSIEKE_SLEUTEL, ...opVerzoek }, { opslag: 'somfout' }),
  ]);
  assert.notEqual(fout.status, 0, gezegd(fout));
  assert.equal(await sql('SELECT tekst FROM bewijs WHERE id=1;'), 'bestaande rij');
  await geslaagd(herstel(sk, '', { ...KLASSIEKE_SLEUTEL, ...opVerzoek }));
  assert.equal(await sql('SELECT tekst FROM bewijs WHERE id=1;'), 'originele rij');
  // Na de ceremonie hoort elke set een handtekening te dragen. Een nieuwere zonder kan iedereen hebben neergezet.
  const verdacht = new RegExp(sk + '.* geen handtekening en is van NA de sleutelceremonie');
  await geslaagd(controle(['sets']), verdacht);
  assert.match((await geslaagd(backup())).stderr, verdacht);
  stap('geen stille terugval: niet-gevalideerde OpenSSL en ontbrekende sleutelmap stoppen de back-up, een klassieke set gaat alleen op uitdrukkelijk verzoek terug en wordt elke ronde genoemd');

  // De zelfhost-opstelling van docker-compose.yml: root zonder rechten, en een dagback-up die alleen
  // de app mag lezen. Zonder het recht om te lezen mist de set de app, en dat mag niet groen heten.
  const DICHT = { volume: 'chmod 700 .', map: 'chmod 755 .; chmod 700 backups', dag: 'chmod 755 . backups; chmod 700 backups/20261209; chmod 600 backups/20261209/*' };
  await kopieen(Object.entries(DICHT).map(([laag, script]) => ['app-' + laag, script, '/app-data']));
  const basis = (laag, hard = []) => backup({ RTG_BACKUP_ENVELOP: 'geen', RTG_BACKUP_OFFSITE_DIR: '', RTG_BACKUP_MOTOR_DIR: '' },
    { app: 'app-' + laag, opslag: 'basis', hard: [...HARD_BASIS, ...hard] });
  const inBasis = script => shell('cd /b\n' + script, '0:0', mount('basis', '/b', true));
  for (const laag of Object.keys(DICHT)) await geweigerd(basis(laag), 65, /niet volledig: de dagback-up van de app is niet te lezen \(rechten/);
  assert.equal(await inBasis("ls app; sed -n 's/^laatste-uitslag=//p' rtg-backup.stand"), 'afwijking');
  const sb = await stempelVan(basis('dag', ['--cap-add=DAC_READ_SEARCH']));
  assert.equal(await inBasis('tar -xzOf app/' + sb + '.tar.gz ./db.json; ls app | wc -l'), '{"bewijs":"origineel"}\n1');
  stap('zelfhost-opstelling zonder leesrecht: de set mist de app en de ronde is rood; met alleen leesrecht (DAC_READ_SEARCH) zit de app erin');

  // Zonder leesbaar grootboek komt er wel een set, maar geen groene ronde.
  await geweigerd(backup({ RTG_BACKUP_KEUR: '1', RTG_BACKUP_MOTOR_DIR: '/offsite' }), 78, /elke back-up zou het grootboek missen/);
  await geweigerd(backup({ RTG_BACKUP_KEUR: '1', RTG_BACKUP_OFFSITE_DIR: '/app-data' }), 78, /\/app-data is .* niet te beschrijven/);
  const zonderGeld = await geweigerd(backup({ RTG_BACKUP_MOTOR_DIR: '/offsite' }), 65, /niet volledig: de geldstand van de motor ontbreekt/);
  await geweigerd(controle(['stand']), 1, /afwijking/);
  assert.match(zonderGeld.stdout + zonderGeld.stderr, /set \d{8}T\d{6}Z is gemaakt, maar/);
  const manifesten = await shell('ls /backups/*.manifest | wc -l');
  const stuk = await backup({ PGHOST: 'bestaat-niet.invalid' });
  assert.notEqual(stuk.status, 0, gezegd(stuk));
  assert.match(stuk.stderr, /MISLUKT/);
  assert.match(stuk.stderr, /de database is niet te lezen \(host bestaat-niet\.invalid\); er is geen back-up gemaakt/);
  assert.equal(await shell('ls /backups/*.manifest | wc -l; find /backups -name ".*.tmp"'), manifesten, 'een mislukte ronde publiceert geen halve set');
  assert.match(await shell('cat /backups/uitvoeringen/*.uitvoering'), /uitslag=mislukt/);
  await Promise.all([geweigerd(controle(['stand']), 1, /mislukt/), geslaagd(controle(['keten'], HUIDIG))]);
  await stempelVan(backup());
  await new Promise(r => setTimeout(r, 2100));
  await Promise.all([geslaagd(controle(['stand'])), geweigerd(controle(['stand'], { RTG_BACKUP_RPO_SECONDS: '1' }), 1, /afgesproken is hoogstens 1/)]);
  // Een beschadigde off-site kopie wordt bij de eerstvolgende ronde gevonden.
  const offsiteDeel = `/offsite/${s1}/postgres/${s1}.dump.pq.0001`;
  await shell(`chmod u+w ${offsiteDeel}; ${vermink(offsiteDeel)}; chmod 400 ${offsiteDeel}`);
  await geweigerd(backup(), 65, new RegExp('AFGEKEURD off-site set ' + s1));
  await geweigerd(controle(['stand']), 1, /afwijking/);
  await shell(`chmod u+w ${offsiteDeel}; cat /backups/postgres/${s1}.dump.pq.0001 > ${offsiteDeel}; chmod 400 ${offsiteDeel}`);
  await stempelVan(backup());
  // Het bewijs zelf is niet stil weg te halen of te vervangen.
  const stukken = (await shell('cd /backups; ls uitvoeringen/*.uitvoering')).split('\n');
  assert.ok(stukken.length >= 5, 'elke ronde laat een bewijsstuk achter (' + stukken.length + ')');
  await kopieen([['keten1', 'rm ' + stukken[2] + '*'], ['keten2', "sed -i 's/^uitslag=mislukt$/uitslag=geslaagd/' uitvoeringen/*.uitvoering"]]);
  await Promise.all([
    geslaagd(controle(['stand'])),
    geslaagd(controle(['keten'], HUIDIG), new RegExp('keten van ' + stukken.length + ' bewijsstukken is heel')),
    geweigerd(controle(['keten'], HUIDIG, 'keten1'), 65, /verdwenen of vervangen/),
    geweigerd(controle(['keten'], HUIDIG, 'keten2'), 65, /handtekeningen onder .* kloppen niet/),
  ]);
  stap('mislukte ronde: geen halve set, wel een ondertekend bewijsstuk en een rode stand; beschadigde off-site kopie gevonden; de bewijsketen is niet stil aan te passen');
}

/* ---- Baan 4: de herstelkit, op een machine die niets van RTG heeft -------- */
async function kitbaan({ mount, shell, kopieen, maakSleutelset }, s1) {
  kitmap = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-kitproef-'));
  const sleutelmap = path.join(kitmap, 'sleutelmap'), kit = path.join(kitmap, 'kit');
  const wie = process.getuid ? process.getuid() + ':' + process.getgid() : '0:0';
  fs.mkdirSync(sleutelmap);
  await shell('cp -R /sleutelmap/. /naar/; chown -R ' + wie + ' /naar; mkdir /sleutelset/kit; chown 1000:1000 /sleutelset/kit', '0:0', ['-v', sleutelmap + ':/naar']);
  await geslaagd(maakSleutelset('/sleutelset/kit'));
  // Een schijf waar iets mis mee is: een beschadigd deel, een nieuwere set zonder handtekening, en een
  // sleutelmap met een hoger nummer die de wortel nooit heeft ondertekend.
  await kopieen([['kit-schade', vermink(`postgres/${s1}.dump.pq.0002`) + `
true > postgres/${LATER}.dump.cms; sha256sum postgres/${LATER}.dump.cms > ${LATER}.sha256
mkdir /tmp/vals; tar -xf sleutels/${s1}.sleutels.tar -C /tmp/vals; chmod -R u+w /tmp/vals
sed -i 's/^volgnummer=.*/volgnummer=99/' /tmp/vals/sleutelregister; grep -q '^volgnummer=99$' /tmp/vals/sleutelregister
(cd /tmp/vals && tar -cf /tmp/vals.tar *); cp /tmp/vals.tar sleutels/${LATER}.sleutels.tar`]]);

  // De eigenaar maakt de kit en de wortel tekent hem. Wie hem krijgt rekent hem na met de OpenSSL
  // van zijn EIGEN machine en de kaart; uit de kit draait dan nog niets behalve het script.
  const controleer = (map, kaart = ids) => opHost('sh', [path.join(map, 'herstel-offline.sh'), 'controleer', '--wortel', kaart], '', { PATH: process.env.PATH });
  await geslaagd(opHost(process.execPath, ['scripts/herstelkit.js', '--image=' + runtimeImage, '--sleutelmap=' + sleutelmap, '--wortel=' + ids, '--uit=' + kit]), /NOG NIET ONDERTEKEND/);
  await geweigerd(controleer(kit), 65, /nooit ondertekend/);
  fs.chmodSync(kit, 0o777); // in deze proef ligt de wortel bij gebruiker 1000 en is de kit van een ander
  await geslaagd(dockerNaast(['run', ...HARD, '--network', 'none', ...mount('ceremonie', '/ceremonie', true), '-v', kit + ':/kit', '-e', 'RTG_WORTEL_WACHTZIN_FILE=/ceremonie/wortel.wz',
    '--entrypoint', 'sh', runtimeImage, '/usr/local/bin/rtg-backup-sleutel', 'teken-kit', '/kit', '/ceremonie/c1/wortel']), /ondertekend door de wortel/);
  fs.chmodSync(kit, 0o755);
  const nagerekend = (await geslaagd(controleer(kit), /gaat open met 2 van deze sleutelhouders: anna bob carla/)).stdout.match(/--nagerekend ([0-9a-f]{64})/)[1];
  await geweigerd(controleer(kit, ids.split(':').reverse().join(':')), 65, /NIET die van uw vertrouwenskaart/);
  // Een kit waarvan alleen de post-quantumhandtekening niet klopt: de klassieke controle ziet dat niet.
  const vals = path.join(kitmap, 'vals'), pq = path.join(vals, 'KIT.manifest.sig.slhdsa256s');
  fs.cpSync(kit, vals, { recursive: true });
  const kapot = fs.readFileSync(pq); kapot.fill(0, 5000, 5016); fs.writeFileSync(pq, kapot);
  await geslaagd(controleer(vals));
  stap('herstelkit: gemaakt uit dit image, ondertekend door de wortel en nagerekend met een gewone OpenSSL en de kaart; een kit zonder handtekening en een andere kaart worden geweigerd');

  // Een beheerder met sudo op een kale server; meer rechten dan dat heeft deze container niet.
  const vreemd = (script, { map = kit, net = 'none' } = {}) => dockerNaast(['run', '--rm', '--network', net, '--cap-add', 'SYS_ADMIN',
    '--security-opt', 'apparmor=unconfined', '--security-opt', 'seccomp=unconfined', '-v', map + ':/media/kit:ro', ...mount('offsite', '/media/offsite'), ...mount('backup', '/media/server'),
    ...mount('kit-schade', '/media/schade'), ...mount('houders', '/media/houders', true), ...mount('sleutelset', '/media/sleutelset', true), ...mount('privaat', '/media/offline', true),
    '--entrypoint', 'sh', VREEMDE, '-c', `set -eu
for p in openssl psql postgres docker; do if command -v $p; then exit 99; fi; done
kit() { sh /media/kit/herstel-offline.sh "$@" --wortel ${ids} --nagerekend ${nagerekend}; }
# De houders aan een echt scherm: elk volgend antwoord wordt pas getypt als er weer om is gevraagd.
kit_typ() {
  opdracht="sh /media/kit/herstel-offline.sh $1 --wortel ${ids} --nagerekend ${nagerekend}"; shift
  true > /tmp/scherm; mkfifo /tmp/toetsen
  { n=0; for antwoord in "$@"; do n=$((n + 1)); until [ "$(grep -o 'Wachtzin van' /tmp/scherm | wc -l)" -ge "$n" ]; do sleep 0.2; done; printf '%s\\n' "$antwoord"; done; } > /tmp/toetsen &
  script -qefc "$opdracht" /tmp/scherm < /tmp/toetsen
}
` + script]);
  const houders = groep => ' --houders /media/houders/groep/' + groep, set = ' --sleutelset /media/sleutelset/kit', SCHEIDING = '== uitkomst';
  const opslag = () => shell('find /backups /offsite -type f -exec sha256sum {} + | sort | sha256sum');
  const voor = await opslag();
  const WEIGERINGEN = [
    ['proef --backup /media/offsite' + houders('b'), 78, /te weinig sleutelhouders/],
    ['proef --backup /media/schade' + houders('ac'), 65, /NIET GELUKT \(code 65\): .*dump\.pq\.0002 is beschadigd of veranderd[^]*dezelfde back-up van de andere locatie/],
    ['proef --backup /media/offsite' + houders('ac'), 65, /Ed25519 en SLH-DSA moeten beide kloppen/, vals],
    ['keur --backup /media/schade', 65, new RegExp('AFGEKEURD +' + s1 + ' .*dump\\.pq\\.0002 is beschadigd of veranderd[^]*VERDACHT +' + LATER + '[^]*geen back-up die echt en heel is[^]*met een latere stempel staan hier ook back-ups die NIET goed zijn: [^]*' + LATER)],
    // De oude sleutel maakt een nieuwere set zonder handtekening niet echt; zoiets zegt de kit voordat hij hem opent.
    ['proef --backup /media/schade --klassiek /media/offline/private.pem', 65, new RegExp('LET OP: back-up ' + LATER + ' is van na de sleutelceremonie[^]*NIET GELUKT \\(code 65\\): postgres/' + LATER + '\\.dump\\.cms gaat niet open met deze offline privesleutel')],
  ];
  const [goed, carla] = ['anna', 'carla'].map(h => 'wachtzin van ' + h + ' in de proef');
  const [proef, echt] = await Promise.all([
    // De proef draait op een machine MET netwerk: de afgeschermde ruimte hoort het zelf weg te laten.
    geslaagd(vreemd('kit keur --backup /media/offsite --uit /srv/keur\nkit proef --backup /media/offsite' + houders('ac') + ' --uit /srv/proef\necho "' + SCHEIDING + '"; ls -A /srv/keur /srv/proef; cat /srv/proef/herstelverslag.txt', { net: netwerk })),
    // Een tikfout, en daarna elk een keer goed: de sleutelset en de back-up samen kosten geen tweede ronde.
    geslaagd(vreemd(`kit_typ 'herstel ${s1} --backup /media/server${houders('zelf')}${set} --uit /srv/rtg' 'een tikfout' '${goed}' '${carla}'
kit geheimen${houders('ac')}${set} --uit /srv/geheim
if printf 'DELETE FROM bewijs;' | kit kijk --uit /srv/rtg > /srv/mis 2>&1; then exit 97; fi
grep -q 'in a read-only transaction' /srv/mis
kit exporteer --uit /srv/rtg
sha256sum /srv/rtg/rtg.dump; head -c 5 /srv/rtg/rtg.dump; echo
s=0; kit exporteer --uit /srv/rtg > /srv/mis 2>&1 || s=$?; [ "$s" = 73 ]; grep -q 'bestaat al' /srv/mis
printf "SELECT id,bedrag,tekst FROM bewijs; SELECT count(*) FROM groot; SELECT extname FROM pg_extension WHERE extname='pg_trgm';" | kit kijk --uit /srv/rtg > /srv/gezien
echo "${SCHEIDING}"; tail -n 3 /srv/gezien; cat /srv/rtg/app/db.json; cat /srv/geheim/geheimen/server/env.productie
cd /srv/rtg; sha256sum app/secret.key app/vault.key app/vault.ring motor/state.json | cut -c1-64; ls -A; stat -c '%a %n' /srv/rtg postgres app motor`)),
    ...WEIGERINGEN.map(([argv, code, patroon, map]) => geweigerd(vreemd('s=0; kit ' + argv + ' --uit /srv/uit || s=$?\n[ -z "$(ls -A /srv/uit)" ] || exit 98\nexit $s', { map }), code, patroon)),
  ]);
  const na = r => r.stdout.split(SCHEIDING + '\n')[1].trim();
  // De regel die de beheerder overneemt, moet een regel zijn die het techniekbord leest (BAK-02).
  const logboek = path.join(kitmap, 'herstelproeven.txt');
  fs.writeFileSync(logboek, proef.stdout.match(/^\d{8}T\d{6}Z stempel=.* kit=\S+$/m)[0] + '\n');
  assert.deepEqual({ ...laatsteProef(logboek, Date.now()), seconden: 0 }, { dagen: 0, seconden: 0, kit: true });
  assert.match(proef.stdout, new RegExp('^\\[controle\\] goed +' + s1 + ' [^]*keten van \\d+ bewijsstukken is heel[^]*nieuwste goede back-up op deze schijf: ' + s1 + ' \\(\\d\\d-\\d\\d-\\d{4} \\d\\d:\\d\\d:\\d\\d Nederlandse tijd\\)[^]*logboek op deze schijf ', 'm'));
  assert.match(na(proef), /^\/srv\/keur:\n\n\/srv\/proef:\nherstelverslag\.txt\nRTG-HERSTELVERSLAG 1\n[^]*^netwerk=geen\nstempel=\S+\nwijze=proef\n[^]*^rijen=60001\nrijen-in-back-up=60001\n[^]*^uitslag=GELUKT$/m, 'van keuren blijft niets over en van een proef alleen het verslag');
  // Drie keer gevraagd en niet vaker, met een woord over de tikfout. Wat er is getypt staat nergens.
  assert.equal(echt.stdout.match(/Wachtzin van sleutelhouder (anna|carla): /g)?.join(''), 'Wachtzin van sleutelhouder anna: '.repeat(2) + 'Wachtzin van sleutelhouder carla: ');
  assert.match(echt.stdout, /deze wachtzin past niet op de sleutel van anna \(poging 1 van 3\)/);
  assert.doesNotMatch(gezegd(echt), /een tikfout|wachtzin van (anna|carla) in de proef/);
  // De export is teruggelezen voordat hij goed heet, en het getal erbij is dat van het bestand.
  const export_ = echt.stdout.match(/public\.bewijs: 1\n.*public\.groot: 60000\n[^]*pg_trgm[^]*klaar: \/srv\/rtg\/rtg\.dump \(\d+ bytes, sha256 ([0-9a-f]{64})\)[^]*^([0-9a-f]{64})  \/srv\/rtg\/rtg\.dump\nPGDMP$/m);
  assert.ok(export_ && export_[1] === export_[2], gezegd(echt));
  const verwacht = (await shell('cd /app-data; sha256sum secret.key vault.key vault.ring /motor-data/state.json | cut -c1-64; cat /geheimen/env.productie')).split('\n');
  assert.equal(na(echt), ['1|42.15|originele rij', '60000', 'pg_trgm', '{"bewijs":"origineel"}', ...verwacht.slice(4), ...verwacht.slice(0, 4),
    'app', 'herstelverslag.txt', 'motor', 'postgres', 'rtg.dump', '700 /srv/rtg', '700 postgres', '700 app', '700 motor'].join('\n'));
  assert.equal(await opslag(), voor, 'een herstel uit de kit verandert niets aan de back-up');
  stap('herstel uit de kit op een kale Debian zonder RTG, OpenSSL, PostgreSQL, Docker of netwerk: database, extensie, appdata, sleutels, grootboek en servergeheimen terug, met wachtzinnen die de houders zelf typen, en een export die is teruggelezen; een houder alleen, een beschadigde back-up, een set zonder handtekening en een vervalste kit geweigerd');
  return Number(echt.stdout.match(/GELUKT in (\d+) seconden/)[1]);
}

(async () => {
  try {
    docker(['info']);
    console.log('Database: ' + pgImage);
    // De releaseketen levert het eenmalig gebouwde image; nooit opnieuw bouwen.
    if (!bestaand) docker(['build', '--target', 'backup-runtime', '--tag', image, '.']);
    runtimeImage = docker(['image', 'inspect', '--format={{.Id}}', bestaand || image]).stdout.trim();
    assert.match(runtimeImage, /^sha256:[a-f0-9]{64}$/);
    console.log('Getest back-upimage: ' + runtimeImage);
    docker(['network', 'create', '--internal', netwerk]);
    const banen = [baan('-herstel'), baan('-sleutels'), baan('-afwijkingen'), baan('-kit')];
    const [een, twee, drie, vier] = banen;
    // De kitbaan heeft geen database nodig: die zit in de kit.
    const gestart = Promise.allSettled([een, twee, drie].map(b => b.startDatabase()));
    await ceremonie(een);
    for (const r of await gestart) if (r.status === 'rejected') throw r.reason;
    console.log('Databaseversie: ' + await een.sql('SHOW server_version;'));
    console.log('Gereedschap in het image: ' + (await een.shell('openssl version | cut -d" " -f1-2; pg_dump --version')).replace(/\n/g, '; '));
    const s1 = await hybrideBackup(een);
    await Promise.all([twee, drie, vier].map(b => b.neemOver(een)));
    // Elke baan loopt uit voordat er wordt opgeruimd; de eerste fout telt.
    const uitkomst = await Promise.allSettled([herstelbaan(een, s1), sleutelbaan(twee, s1), afwijkingenbaan(drie, s1), kitbaan(vier, s1)]);
    const fouten = uitkomst.filter(r => r.status === 'rejected').map(r => r.reason);
    if (fouten.length) throw new Error(fouten.map(e => e.message).join('\n---\n'));
    assert.equal(stappen, 17, 'elke bewijsstap is gezet');
    console.log('GESLAAGD: echte hybride versleutelde database/app-back-up en off-site kopie teruggezet door twee sleutelhouders; rij, bedrag, sequence en appdata geverifieerd.');
    console.log('GESLAAGD: herstel op een lege server met alleen de back-up, de sleutelset, de vertrouwenskaart en twee sleutelhouders; sleutelbestanden en grootboek zijn byte voor byte terug.');
    console.log('GESLAAGD: verkeerde bevestiging, ontbrekende of te weinig sleutels, vervalste handtekeningen, gewijzigde delen en een stille terugval naar klassiek laten bestaande gegevens intact.');
    console.log('GESLAAGD: herstel met de herstelkit op een vreemde machine zonder netwerk en zonder iets van RTG.');
    console.log('GEMETEN: ' + stappen + ' bewijsstappen in ' + Math.round(seconden()) + ' s; herstel van de proefset ' + uitkomst[0].value + ' s, uit de kit ' + uitkomst[3].value + ' s met uitpakken erbij; sets ' + [s1, ...uitkomst[1].value].join(', ') + '.');
  } finally {
    for (const pg of databases) docker(['rm', '-f', '-v', pg], { magFalen: true });
    docker(['volume', 'rm', '-f', ...volumes.values()], { magFalen: true });
    docker(['network', 'rm', netwerk], { magFalen: true });
    if (!bestaand) docker(['image', 'rm', image], { magFalen: true });
    if (kitmap) fs.rmSync(kitmap, { recursive: true, force: true });
  }
})().catch(err => { console.error(err.message); process.exitCode = 1; });
