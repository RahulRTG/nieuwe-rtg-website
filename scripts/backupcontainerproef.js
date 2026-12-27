#!/usr/bin/env node
'use strict';
/* Echte terugzetproef van de Dockerfile-sidecar tegen de Compose-database.
 * Alleen eigen wegwerpcontainers, netwerk en volumes; geen hostdata of poorten.
 * Bewijst ook dat weigeringen vóór het wissen van bestaande gegevens komen.
 * Zonder Docker is dit rood. Deze proef draait in de containerjob van CI.
 */
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const root = path.join(__dirname, '..');
const naam = 'rtg-backupproef-' + process.pid + '-' + randomBytes(4).toString('hex');
const image = naam + ':local', netwerk = naam + '-net', pg = naam + '-pg';
const volumes = Object.fromEntries(['app', 'backup', 'offsite', 'publiek', 'privaat'].map(x => [x, naam + '-' + x]));
const tekst = p => fs.readFileSync(path.join(root, p), 'utf8');
const pgImage = tekst('docker-compose.yml').match(/^  postgres:\n\s+image:\s+(\S+)/m)?.[1];
assert.ok(pgImage, 'Compose moet zijn echte PostgreSQL-image benoemen');
const args = process.argv.slice(2);
assert.ok(args.length === 0 || (args.length === 1 && /^--image=.+/.test(args[0])), 'gebruik: backupcontainerproef.js [--image=<gebouwde kandidaat>]');
const bestaand = args[0]?.slice('--image='.length);
let runtimeImage;

function docker(args, opties = {}) {
  const { magFalen, ...rest } = opties;
  const r = spawnSync('docker', args, { cwd: root, encoding: 'utf8', timeout: 600000,
    maxBuffer: 16 * 1024 * 1024, ...rest });
  if (!magFalen && (r.error || r.status !== 0))
    throw new Error('docker ' + args[0] + ': ' + (r.error?.message || '') + '\n' + r.stdout + r.stderr);
  return r;
}
const mount = (v, p, ro = false) => ['-v', volumes[v] + ':' + p + (ro ? ':ro' : '')];
function shell(script, extra = [], user = '1000:1000') {
  return docker(['run', '--rm', '--user', user, '--entrypoint', 'sh', ...mount('app', '/app-data'),
    ...mount('backup', '/backups'), ...mount('offsite', '/offsite'),
    ...mount('publiek', '/publiek'), ...extra, runtimeImage, '-c', script]).stdout.trim();
}
function sql(query) {
  return docker(['exec', '-i', pg, 'psql', '-X', '-U', 'rtg', '-d', 'rtg', '-At', '-v', 'ON_ERROR_STOP=1'],
    { input: query }).stdout.trim();
}
function sidecar(script, env, privaat = false) {
  return docker(['run', '--rm', '--network', netwerk, '--user', '1000:1000',
    '--read-only', '--cap-drop=ALL', '--security-opt=no-new-privileges:true',
    '--tmpfs', '/tmp:rw,noexec,nosuid,size=128m', '--entrypoint', 'sh',
    ...mount('app', '/app-data', script === 'rtg-backup'), ...mount('backup', '/backups', script === 'rtg-herstel'),
    ...mount('offsite', '/offsite'), ...mount('publiek', '/run/secrets', true),
    ...(privaat ? mount('privaat', '/offline', true) : []),
    '-e', 'PGHOST=' + pg, '-e', 'PGUSER=rtg', '-e', 'PGDATABASE=rtg',
    ...Object.entries(env).flatMap(([k, v]) => ['-e', k + '=' + v]),
    runtimeImage, '/usr/local/bin/' + script], { magFalen: true });
}
function geslaagd(r) { assert.equal(r.status, 0, r.stdout + r.stderr); }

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
    for (const v of Object.values(volumes)) docker(['volume', 'create', v]);
    docker(['run', '--rm', '-d', '--name', pg, '--network', netwerk,
      '-e', 'POSTGRES_USER=rtg', '-e', 'POSTGRES_DB=rtg', '-e', 'POSTGRES_PASSWORD=proefgeheim', pgImage]);
    let klaar = false;
    for (let n = 0; n < 120; n++) {
      // De tijdelijke initialisatieserver luistert alleen op de Unix-socket.
      if (docker(['exec', pg, 'pg_isready', '-h', '127.0.0.1', '-U', 'rtg', '-d', 'rtg'], { magFalen: true }).status === 0) { klaar = true; break; }
      await new Promise(r => setTimeout(r, 500));
    }
    assert.ok(klaar, 'de echte PostgreSQL moet bereikbaar zijn');
    sql("CREATE TABLE bewijs(id serial primary key, bedrag numeric(12,2), tekst text); INSERT INTO bewijs(bedrag,tekst) VALUES(42.15,'originele rij');");
    console.log('Databaseversie: ' + sql('SHOW server_version;'));
    shell(`set -eu
mkdir -p /app-data/backups/20261209
printf '%s\\n' '{"bewijs":"origineel"}' > /app-data/backups/20261209/db.json
printf '%s\\n' compleet > /app-data/backups/20261209/.complete
printf '%s\\n' proefgeheim > /publiek/postgres_password
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=RTG-wegwerpproef -keyout /offline/private.pem -out /publiek/public.pem >/dev/null 2>&1
chown -R 1000:1000 /app-data /backups /offsite /publiek /offline
chmod 700 /offline
chmod 400 /offline/private.pem`, mount('privaat', '/offline'), '0:0');
    const backup = sidecar('rtg-backup', { RTG_BACKUP_ONCE: '1',
      RTG_BACKUP_PUBLIC_CERT_FILE: '/run/secrets/public.pem', RTG_BACKUP_OFFSITE_DIR: '/offsite' });
    geslaagd(backup);
    const stempel = backup.stdout.match(/compleet: (\d{8}T\d{6}Z)/)?.[1];
    assert.ok(stempel, backup.stdout + backup.stderr);
    assert.equal(shell('find /backups -type f \\( -name "*.dump" -o -name "*.tar.gz" -o -name "*.tmp" \\)'), '',
      'geen plaintext- of tijdelijke back-upbestanden achterlaten');
    shell(`set -eu; test -f /offsite/${stempel}/.complete; cd /offsite/${stempel}; sha256sum -c ${stempel}.sha256`);
    sql("UPDATE bewijs SET tekst='bestaande rij';");
    shell(`printf '%s' later > /app-data/db.json; printf '%s' tijdelijk > /app-data/later.json`);
    const env = { RTG_RESTORE_STAMP: stempel, RTG_RESTORE_CONFIRM: 'HERSTEL-' + stempel,
      RTG_BACKUP_PRIVATE_KEY_FILE: '/offline/private.pem' };
    function intact() {
      assert.equal(sql('SELECT tekst FROM bewijs;'), 'bestaande rij');
      assert.equal(shell('cat /app-data/db.json'), 'later');
    }
    let r = sidecar('rtg-herstel', { ...env, RTG_RESTORE_CONFIRM: 'verkeerd' }, true);
    assert.equal(r.status, 78, r.stdout + r.stderr); intact();
    r = sidecar('rtg-herstel', env);
    assert.equal(r.status, 78, r.stdout + r.stderr); intact();
    shell(`printf '%s\\n' 'ongeldige controlesom' > /backups/${stempel}.sha256`);
    r = sidecar('rtg-herstel', env, true);
    assert.notEqual(r.status, 0, r.stdout + r.stderr); intact();
    shell(`cp /offsite/${stempel}/${stempel}.sha256 /backups/${stempel}.sha256`);
    geslaagd(sidecar('rtg-herstel', env, true));
    assert.equal(sql('SELECT id,bedrag,tekst FROM bewijs;'), '1|42.15|originele rij');
    assert.equal(sql("INSERT INTO bewijs(bedrag,tekst) VALUES(1.05,'na herstel') RETURNING id;"), '2\nINSERT 0 1');
    assert.equal(shell('cat /app-data/db.json'), '{"bewijs":"origineel"}');
    assert.equal(shell('test ! -e /app-data/later.json; test -f /app-data/backups/20261209/.complete; printf klaar'), 'klaar');
    assert.equal(shell('test -d /app-data/.eap-restore-block && printf klaar'), 'klaar');
    console.log('GESLAAGD: echte versleutelde database/app-back-up en off-site kopie teruggezet; rij, bedrag, sequence en appdata geverifieerd.');
    console.log('GESLAAGD: verkeerde bevestiging, ontbrekende privésleutel en ongeldige controlesom laten bestaande gegevens intact.');
  } finally {
    docker(['rm', '-f', '-v', pg], { magFalen: true });
    for (const v of Object.values(volumes)) docker(['volume', 'rm', v], { magFalen: true });
    docker(['network', 'rm', netwerk], { magFalen: true });
    if (!bestaand) docker(['image', 'rm', image], { magFalen: true });
  }
})().catch(err => { console.error(err.message); process.exitCode = 1; });
