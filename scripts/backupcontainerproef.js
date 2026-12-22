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
 *   - elke weigering, en elk herstel dat halverwege stukloopt, laat bestaande
 *     gegevens intact;
 *   - geen stille terugval: een klassieke set, een niet-gevalideerde OpenSSL of
 *     een verouderd register worden geweigerd in plaats van gedoogd;
 *   - rotatie zonder verlies van historische toegang, en intrekken dat werkt;
 *   - een mislukte of afwijkende ronde stopt veilig, wordt vastgelegd en gemeld.
 * Wat hier NIET mee bewezen is, staat in deploy/HERSTELKIT.md: onveranderbare en
 * geografisch gescheiden opslag, hardware voor de sleutels en een onafhankelijke
 * beoordeling van de envelop.
 *
 * Na de eerste back-up lopen drie banen naast elkaar, elk met een eigen kopie
 * van de opslag en de sleutels en een eigen database.
 */
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const root = path.join(__dirname, '..');
const naam = 'rtg-backupproef-' + process.pid + '-' + randomBytes(4).toString('hex');
const image = naam + ':local', netwerk = naam + '-net';
// Per baan apart; de overige volumes worden gelezen of hebben een enkele schrijver.
const PER_BAAN = ['app', 'backup', 'offsite', 'publiek', 'sleutelmap', 'teken'];
const PLEK = { app: '/app-data', backup: '/backups', offsite: '/offsite', publiek: '/publiek', privaat: '/offline',
  ceremonie: '/ceremonie', houders: '/houders', sleutelmap: '/sleutelmap', teken: '/teken', nep: '/nep' };
const volumes = new Map(), databases = [];
const tekst = p => fs.readFileSync(path.join(root, p), 'utf8');
const pgImage = tekst('docker-compose.yml').match(/^  postgres:\n\s+image:\s+(\S+)/m)?.[1];
assert.ok(pgImage, 'Compose moet zijn echte PostgreSQL-image benoemen');
const args = process.argv.slice(2);
assert.ok(args.length === 0 || (args.length === 1 && /^--image=.+/.test(args[0])), 'gebruik: backupcontainerproef.js [--image=<gebouwde kandidaat>]');
const bestaand = args[0]?.slice('--image='.length);
const begin = process.hrtime.bigint();
const seconden = () => Number(process.hrtime.bigint() - begin) / 1e9;
let runtimeImage, ids, stappen = 0;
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
  try {
    return await new Promise((klaar, stuk) => {
      const p = spawn('docker', args, { cwd: root, stdio: ['pipe', 'pipe', 'pipe'], timeout: 600000 });
      let stdout = '', stderr = '';
      p.stdout.on('data', d => { stdout += d; }); p.stderr.on('data', d => { stderr += d; });
      p.on('error', stuk); p.on('close', status => klaar({ status, stdout, stderr }));
      p.stdin.on('error', () => {}); p.stdin.end(invoer);
    });
  } finally { bezig--; wachtrij.shift()?.(); }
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
const WORTEL = { RTG_WORTEL_WACHTZIN_FILE: '/ceremonie/wortel.wz' };
const HUIDIG = { RTG_BACKUP_KEYS_DIR: '/run/rtg-sleutelmap' };
const KLASSIEKE_SLEUTEL = { RTG_BACKUP_PRIVATE_KEY_FILE: '/offline/private.pem' };
const MENSEN = ['anna', 'bob', 'carla', 'dirk', 'eva'];
// Wie er bij een herstel aanwezig is: een map per groep, met de media van die houders.
const GROEPEN = { ac: ['anna', 'carla'], b: ['bob'], de: ['dirk', 'eva'], acd: ['anna', 'carla', 'dirk'], bc: ['bob', 'carla'], be: ['bob', 'eva'], fout: ['anna', 'carla'] };
const pub = h => '/ceremonie/publiek/' + h;
const GEEN_KLAARTEKST = 'find /backups /offsite -type f \\( -name "*.dump" -o -name "*.tar.gz" -o -name "*.tmp" \\)';
const RTG_DATABASES = "SELECT string_agg(datname,',' ORDER BY datname) FROM pg_database WHERE datname LIKE 'rtg%';";
const APPMAP = 'ls -A /app-data | sort | tr "\\n" " "';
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
  const gehard = (prog, argv = [], { env = {}, mounts = [], net = 'none' } = {}) =>
    dockerNaast(['run', ...HARD, '--network', net, '--entrypoint', 'sh', ...mounts.flatMap(m => mount(...m)),
      ...Object.entries(env).flatMap(([k, v]) => ['-e', k + '=' + v]), runtimeImage, '/usr/local/bin/' + prog, ...argv]);
  const sleutel = (argv, env = {}, mounts = [['ceremonie', '/ceremonie'], ['houders', '/houders', true]]) => gehard('rtg-backup-sleutel', argv, { env, mounts });
  const proefPakket = groep => sleutel(['proef-pakket', '/run/rtg-sleutelmap', '/houders/groep/' + groep], {},
    [['sleutelmap', '/run/rtg-sleutelmap', true], ['houders', '/houders', true]]);
  const backup = (env = {}, { extra = [], opslag = 'backup', offsite = 'offsite' } = {}) => gehard('rtg-backup', [], { net: netwerk,
    env: { ...PGENV, RTG_BACKUP_ONCE: '1', RTG_BACKUP_OFFSITE_DIR: '/offsite',
      RTG_BACKUP_PUBLIC_CERT_FILE: '/run/secrets/backup_public_cert.pem', RTG_BACKUP_KEYS_DIR: '/run/rtg-sleutelmap',
      RTG_BACKUP_SIGN_DIR: '/run/rtg-teken', RTG_BACKUP_ROOT_IDS: ids, RTG_BACKUP_CHUNK_MB: '1', ...env },
    mounts: [['app', '/app-data', true], [opslag, '/backups'], [offsite, '/offsite'], ['publiek', '/run/secrets', true],
      ['sleutelmap', '/run/rtg-sleutelmap', true], ['teken', '/run/rtg-teken', true], ...extra] });
  const controle = (argv, env = {}, opslag = 'backup') => gehard('rtg-backup-controle', argv, { env: { RTG_BACKUP_ROOT_IDS: ids, ...env },
    mounts: [[opslag, '/backups', true], ['offsite', '/offsite', true], ['sleutelmap', '/run/rtg-sleutelmap', true]] });
  const herstel = (stempel, groep, env = {}, { wijze = 'herstel', opslag = 'backup' } = {}) => gehard('rtg-herstel', [], { net: netwerk,
    env: { ...PGENV, RTG_RESTORE_STAMP: stempel, RTG_RESTORE_MODE: wijze,
      RTG_RESTORE_CONFIRM: (wijze === 'proef' ? 'PROEF-' : 'HERSTEL-') + stempel, RTG_BACKUP_ROOT_IDS: ids,
      ...(groep ? { RTG_RESTORE_HOLDERS_DIR: '/houders/groep/' + groep } : {}), ...env },
    mounts: [['app', '/app-data'], [opslag, '/backups', true], ['publiek', '/run/secrets', true],
      ['houders', '/houders', true], ['privaat', '/offline', true], ['sleutelmap', '/run/rtg-sleutelmap', true]] });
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
  return { mount, shell, kopieen, sql, sleutel, proefPakket, backup, controle, herstel, proefherstel, installeer, veld, startDatabase, neemOver };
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
chmod 755 /nep/openssl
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
    "\nprintf 'fout\\n' > /houders/groep/fout/anna/wachtzin");
  await geslaagd(sleutel(['ceremonie', '/ceremonie/c1', '2', pub('anna'), pub('bob'), pub('carla')], WORTEL), /ceremonie klaar/);
  ids = await shell("sed -n 's/^  RTG_BACKUP_ROOT_IDS=//p' /ceremonie/c1/VERTROUWENSKAART.txt");
  assert.match(ids, /^[0-9a-f]{64}:[0-9a-f]{64}$/, "de vertrouwenskaart noemt beide wortel-ID's");
  assert.equal(await shell('grep -rl "PRIVATE KEY" /ceremonie/c1/sleutelmap /ceremonie/c1/backup_public_cert.pem || true'), '',
    'in het publieke deel van de ceremonie staat geen privesleutel');
  assert.equal(await shell('grep -L "BEGIN ENCRYPTED PRIVATE KEY" /ceremonie/c1/wortel/*.pem || true'), '', 'de wortelsleutels dragen een wachtzin');
  assert.equal(await shell("find /ceremonie/c1 -name '*.prive.pem' | sed 's|.*/||' | sort | tr '\\n' ' '"),
    'teken.ed25519.prive.pem teken.mldsa87.prive.pem wortel.ed25519.prive.pem wortel.slhdsa256s.prive.pem',
    'de ceremonie laat alleen de wortel en de ondertekensleutels achter, niet die van de envelop');
  await installeer('c1', { teken: true, cert: true });
  await Promise.all([
    geslaagd(proefPakket('ac'), /gaat open met: anna,carla/),
    geweigerd(proefPakket('b'), 78, /te weinig sleutelhouders/),
    geslaagd(controle(['sleutelmap', '/run/rtg-sleutelmap']), /2 van 3 sleutelhouders nodig/),
    geweigerd(controle(['sleutelmap', '/run/rtg-sleutelmap'], andereKaart()), 65, /niet de sleutels van de vertrouwenskaart/),
  ]);
  stap('sleutelceremonie: 3 houders met eigen sleutel en wachtzin, envelop verzegeld naar 2 van 3, wortel apart; 1 houder opent niets');
}
const andereKaart = () => ({ RTG_BACKUP_ROOT_IDS: ids.split(':').reverse().join(':') });

/* ---- 2. Hybride back-up -------------------------------------------------- */
async function hybrideBackup({ shell, backup, controle, veld }) {
  const b1 = await backup();
  const s1 = await stempelVan(b1);
  assert.match(b1.stdout, /hybride envelop rtg-hybride-1: AES-256-GCM, RSA-3072 \+ ML-KEM-1024; ondertekend ED25519 \+ ML-DSA-87/);
  const delen = Number(await veld(s1, 'database-delen'));
  assert.ok(delen >= 2, 'de dump moet over meer dan een deel gaan (was ' + delen + ')');
  assert.equal(await shell(GEEN_KLAARTEKST), '', 'geen plaintext- of tijdelijke back-upbestanden achterlaten');
  // Geen privesleutel in de opslag, elk deel draagt de kop van de buitenste laag
  // en nooit die van een dump of archief, en de off-site kopie is compleet.
  await shell(`if grep -rl "PRIVATE KEY" /backups /offsite; then exit 1; fi
for f in /backups/postgres/${s1}.dump.pq.0* /backups/app/${s1}.tar.gz.pq.0*; do [ "$(head -c 8 "$f")" = Salted__ ]; done
test -f /offsite/${s1}/.complete; cd /offsite/${s1}; sha256sum -c ${s1}.sha256 >/dev/null`);
  await Promise.all([
    geslaagd(controle(['sets']), /1 goed, 0 zonder handtekening, 0 onder een ingetrokken sleutel, 0 afgekeurd/),
    geslaagd(controle(['set', s1, '/offsite/' + s1]), /goed/),
    geslaagd(controle(['keten']), /keten van 1 bewijsstukken is heel/),
    geslaagd(controle(['stand']), /goed: laatste set/),
    geweigerd(controle(['sets'], { RTG_BACKUP_ROOT_IDS: '' }), 78, /vertrouwenskaart/),
    geweigerd(controle(['sets'], andereKaart()), 65, /AFGEKEURD/),
  ]);
  stap('hybride back-up in ' + delen + ' delen: geen klaartekst en geen privesleutel in de opslag, off-site kopie, controle met alleen publiek materiaal');
  return s1;
}

/* ---- Baan 1: aanvallen op het herstel, en het herstel zelf --------------- */
async function herstelbaan({ shell, kopieen, sql, herstel, proefherstel }, s1) {
  await sql("UPDATE bewijs SET tekst='bestaande rij';");
  // Sleutelmateriaal van de app zit bewust niet in de back-up; herstel mag het dus niet weggooien.
  await shell(`printf '%s' later > /app-data/db.json; printf '%s' tijdelijk > /app-data/later.json
printf '%s' kluissleutel > /app-data/vault.key; mkdir -p /app-data/tls; printf '%s' certificaat > /app-data/tls/cert.pem`);
  async function intact() {
    assert.equal(await sql('SELECT tekst FROM bewijs;'), 'bestaande rij');
    assert.equal(await shell('cat /app-data/db.json /app-data/later.json'), 'latertijdelijk');
    assert.equal(await sql(RTG_DATABASES), 'rtg', 'er blijft geen halve of proefdatabase achter');
    assert.equal(await shell(APPMAP), 'backups db.json later.json tls vault.key');
  }
  const vreemd = '/houders/anna/';
  // [wat, schade aan een eigen kopie van de opslag of null, groep, env, code, patroon]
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
    ['een verkeerde wachtzin', null, 'fout', {}, 78, /verkeerde sleutel of wachtzin/],
    ['manifest gewijzigd', `printf 'extra=1\\n' >> ${s1}.manifest`, 'ac', {}, 65, /handtekeningen onder .* kloppen niet/],
    ['post-quantumhandtekening vervangen (de klassieke klopt nog)', `head -c 4627 /dev/urandom > ${s1}.manifest.sig.mldsa87`, 'ac', {}, 65, /beide kloppen/],
    ['klassieke handtekening vervangen (de post-quantum klopt nog)', `head -c 64 /dev/urandom > ${s1}.manifest.sig.ed25519`, 'ac', {}, 65, /beide kloppen/],
    ['post-quantumhandtekening weggehaald', `rm ${s1}.manifest.sig.mldsa87`, 'ac', {}, 65, /beide kloppen/],
    ['een deel gewijzigd', `printf X | dd of=postgres/${s1}.dump.pq.0002 bs=1 seek=5000 conv=notrunc 2>/dev/null`, 'ac', {}, 65, /wijkt af/],
    ['een deel weggehaald', `rm postgres/${s1}.dump.pq.0002`, 'ac', {}, 65, /ontbreekt/],
    ['de sleutelkapsel vervangen', `head -c 1568 /dev/urandom > postgres/${s1}.dump.pq.kem`, 'ac', {}, 65, /wijkt af/],
    ['een deel gewijzigd en de controlesomlijst opnieuw berekend', `printf X | dd of=postgres/${s1}.dump.pq.0001 bs=1 seek=5000 conv=notrunc 2>/dev/null
sha256sum $(sed 's/^[0-9a-f]*  //' ${s1}.sha256) > nieuw; mv nieuw ${s1}.sha256`, 'ac', {}, 65, /niet de lijst die ondertekend is/],
    ['de set vervangen door een klassieke set met dezelfde stempel',
      `rm ${s1}.manifest* postgres/${s1}.dump.pq.* app/${s1}.tar.gz.pq.*; true > postgres/${s1}.dump.cms`, 'ac', {}, 78, /niet stilzwijgend teruggezet/],
    ['de momentopname van de sleutelmap vervangen', `head -c 4096 /dev/urandom > sleutels/${s1}.sleutels.tar`, 'ac', {}, 65, /momentopname/],
  ];
  await kopieen(AANVALLEN.map(([, kapot], i) => ['aanval' + i, kapot]).filter(([, kapot]) => kapot));
  await Promise.all(AANVALLEN.map(async ([wat, kapot, groep, env, code, patroon], i) => {
    try { await geweigerd(herstel(s1, groep, env, { opslag: kapot ? 'aanval' + i : 'backup' }), code, patroon); }
    catch (e) { e.message = 'aanval "' + wat + '": ' + e.message; throw e; }
  }));
  await intact();
  // Ook een echte set kan bij het terugzetten halverwege stuklopen. De nieuwe
  // database staat dan nog naast de bestaande en verdwijnt weer.
  await sql(`CREATE FUNCTION weiger() RETURNS event_trigger LANGUAGE plpgsql AS 'BEGIN RAISE EXCEPTION ''proef: halverwege stuk''; END';
CREATE EVENT TRIGGER weiger ON ddl_command_start WHEN TAG IN ('CREATE TABLE') EXECUTE FUNCTION weiger();`, 'template1');
  const halverwege = await herstel(s1, 'ac');
  await sql('DROP EVENT TRIGGER weiger; DROP FUNCTION weiger();', 'template1');
  assert.ok(halverwege.status !== 0 && halverwege.status !== 74, gezegd(halverwege));
  assert.match(halverwege.stderr, /proef: halverwege stuk/);
  await intact();
  stap(AANVALLEN.length + ' aanvallen op het herstel geweigerd en een herstel dat halverwege stukliep: de bestaande database en appgegevens bleven onaangeroerd');

  const proef = await geslaagd(proefherstel(s1, 'ac'), /proef geslaagd/);
  assert.match(proef.stdout, /verslag: stempel=\S+ wijze=proef envelop=hybride duur-seconden=\d+ database-bytes=\d+ app-bytes=\d+ tabellen=\d+ sleutelhouders=anna,carla/);
  await intact();
  const echt = await geslaagd(herstel(s1, 'ac'), /wijze=herstel envelop=hybride/);
  assert.equal(await sql('SELECT id,bedrag,tekst FROM bewijs;'), '1|42.15|originele rij');
  assert.equal(await sql('SELECT count(*) FROM groot;'), '60000');
  assert.equal(await sql("SELECT extname FROM pg_extension WHERE extname='pg_trgm';"), 'pg_trgm');
  assert.equal(await sql("INSERT INTO bewijs(bedrag,tekst) VALUES(1.05,'na herstel') RETURNING id;"), '2\nINSERT 0 1');
  assert.equal(await shell('cat /app-data/db.json; test ! -e /app-data/later.json; test -f /app-data/backups/20261209/.complete; cat /app-data/vault.key /app-data/tls/cert.pem'),
    '{"bewijs":"origineel"}\nkluissleutelcertificaat');
  // De enige uitgang die iets anders zegt dan "intact": de wissel zelf liep vast.
  // Dan heet dat ook zo (74), en hetzelfde herstel opnieuw draaien maakt het af.
  await shell('mkdir -p /app-data/vast/binnen; chmod 700 /app-data/vast', '0:0');
  await geweigerd(herstel(s1, 'ac'), 74, /HALVERWEGE AFGEBROKEN/);
  await shell('chown -R 1000:1000 /app-data/vast', '0:0');
  await geslaagd(herstel(s1, 'ac'));
  assert.equal(await sql('SELECT count(*) FROM groot;'), '60000');
  assert.equal(await sql(RTG_DATABASES), 'rtg');
  assert.equal(await shell(APPMAP), '.complete backups db.json tls vault.key');
  stap('herstelproef zonder iets te overschrijven en echt herstel door anna en carla: rij, bedrag, sequence, extensie, appdata en sleutelbestanden kloppen; een vastgelopen wissel is te herhalen');
  return Number(echt.stdout.match(/duur-seconden=(\d+)/)[1]);
}

/* ---- Baan 2: rotatie zonder verlies van historische toegang, en intrekken - */
async function sleutelbaan({ mount, shell, kopieen, sleutel, proefPakket, backup, controle, proefherstel, installeer, veld }, s1) {
  await geslaagd(sleutel(['roteer-teken', '/ceremonie/c2', '/ceremonie/c1/sleutelmap', '/ceremonie/c1/wortel'], WORTEL));
  await installeer('c2');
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
async function afwijkingenbaan({ shell, kopieen, sql, backup, controle, herstel }, s1) {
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
  stap('geen stille terugval: niet-gevalideerde OpenSSL en ontbrekende sleutelmap stoppen de back-up, een klassieke set gaat alleen op uitdrukkelijk verzoek terug');

  const manifesten = await shell('ls /backups/*.manifest | wc -l');
  const stuk = await backup({ PGHOST: 'bestaat-niet.invalid' });
  assert.notEqual(stuk.status, 0, gezegd(stuk));
  assert.match(stuk.stderr, /MISLUKT/);
  assert.equal(await shell('ls /backups/*.manifest | wc -l; find /backups -name ".*.tmp"'), manifesten, 'een mislukte ronde publiceert geen halve set');
  assert.match(await shell('cat /backups/uitvoeringen/*.uitvoering'), /uitslag=mislukt/);
  await Promise.all([geweigerd(controle(['stand']), 1, /mislukt/), geslaagd(controle(['keten'], HUIDIG))]);
  await stempelVan(backup());
  await new Promise(r => setTimeout(r, 2100));
  await Promise.all([geslaagd(controle(['stand'])), geweigerd(controle(['stand'], { RTG_BACKUP_RPO_SECONDS: '1' }), 1, /afgesproken is hoogstens 1/)]);
  // Een beschadigde off-site kopie wordt bij de eerstvolgende ronde gevonden.
  const offsiteDeel = `/offsite/${s1}/postgres/${s1}.dump.pq.0001`;
  await shell(`chmod u+w ${offsiteDeel}; printf X | dd of=${offsiteDeel} bs=1 seek=5000 conv=notrunc 2>/dev/null; chmod 400 ${offsiteDeel}`);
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
    const banen = [baan('-herstel'), baan('-sleutels'), baan('-afwijkingen')];
    const [een, twee, drie] = banen;
    const gestart = Promise.allSettled(banen.map(b => b.startDatabase()));
    await ceremonie(een);
    for (const r of await gestart) if (r.status === 'rejected') throw r.reason;
    console.log('Databaseversie: ' + await een.sql('SHOW server_version;'));
    console.log('Gereedschap in het image: ' + (await een.shell('openssl version | cut -d" " -f1-2; pg_dump --version')).replace(/\n/g, '; '));
    const s1 = await hybrideBackup(een);
    await Promise.all([twee.neemOver(een), drie.neemOver(een)]);
    // Elke baan loopt uit voordat er wordt opgeruimd; de eerste fout telt.
    const uitkomst = await Promise.allSettled([herstelbaan(een, s1), sleutelbaan(twee, s1), afwijkingenbaan(drie, s1)]);
    const fouten = uitkomst.filter(r => r.status === 'rejected').map(r => r.reason);
    if (fouten.length) throw new Error(fouten.map(e => e.message).join('\n---\n'));
    assert.equal(stappen, 11, 'elke bewijsstap is gezet');
    console.log('GESLAAGD: echte hybride versleutelde database/app-back-up en off-site kopie teruggezet door twee sleutelhouders; rij, bedrag, sequence en appdata geverifieerd.');
    console.log('GESLAAGD: verkeerde bevestiging, ontbrekende of te weinig sleutels, vervalste handtekeningen, gewijzigde delen en een stille terugval naar klassiek laten bestaande gegevens intact.');
    console.log('GEMETEN: ' + stappen + ' bewijsstappen in ' + Math.round(seconden()) + ' s; herstel van de proefset ' + uitkomst[0].value + ' s; sets ' + [s1, ...uitkomst[1].value].join(', ') + '.');
  } finally {
    for (const pg of databases) docker(['rm', '-f', '-v', pg], { magFalen: true });
    docker(['volume', 'rm', '-f', ...volumes.values()], { magFalen: true });
    docker(['network', 'rm', netwerk], { magFalen: true });
    if (!bestaand) docker(['image', 'rm', image], { magFalen: true });
  }
})().catch(err => { console.error(err.message); process.exitCode = 1; });
