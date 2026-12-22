/* De self-hosted voordeur: geheimen mogen niet in Compose lekken, een private
   beta mag nooit publiek worden, en het installatiecommando mag bestaande
   sleutels niet stil vervangen. */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { leesEnv, bouwOmgeving } = require('../scripts/docker/start');
const { valideer } = require('../server/config');
const { bereidVoor } = require('../scripts/motor-initialisatie');

const ROOT = path.join(__dirname, '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-selfhost-'));
test.after(() => { try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {} });

test('het Docker-geheimenbestand wordt letterlijk gelezen, nooit als shell', () => {
  const marker = path.join(TMP, 'mag-niet-bestaan');
  const waarden = leesEnv('GOED=waarde=met=tekens\nLETTERLIJK=$(touch ' + marker + ')\nexport QUOTED="abc def"\n');
  assert.equal(waarden.GOED, 'waarde=met=tekens');
  assert.match(waarden.LETTERLIJK, /^\$\(touch /);
  assert.equal(waarden.QUOTED, 'abc def');
  assert.equal(fs.existsSync(marker), false, 'er is niets uitgevoerd');
});

test('de startwikkel bouwt de database-URL uit een apart geheim en bewaart expliciete overrides', () => {
  const envPad = path.join(TMP, 'rtg.env');
  const pgPad = path.join(TMP, 'pg.secret');
  fs.writeFileSync(envPad, 'RTG_OWNER_EMAIL=bestand@voorbeeld.test\nRTG_MOTOR_TOKEN=' + 'm'.repeat(32) + '\n');
  fs.writeFileSync(pgPad, 'een wachtwoord/met tekens\n');
  const env = { RTG_ENV_FILE: envPad, RTG_POSTGRES_PASSWORD_FILE: pgPad, RTG_OWNER_EMAIL: 'orchestrator@voorbeeld.test' };
  bouwOmgeving(env);
  assert.equal(env.RTG_OWNER_EMAIL, 'orchestrator@voorbeeld.test', 'de orchestrator wint');
  assert.equal(env.REDIS_URL, 'redis://redis:6379');
  assert.match(env.DATABASE_URL, /een%20wachtwoord%2Fmet%20tekens/);
});

function veiligeBasis(extra) {
  const fs = require('node:fs'); const os = require('node:os'); const pad = require('node:path');
  const pub = pad.join(fs.mkdtempSync(pad.join(os.tmpdir(), 'rtg-anker-')), 'audit-anker.pub');
  fs.writeFileSync(pub, require('node:crypto').generateKeyPairSync('ed25519').publicKey.export({ type: 'spki', format: 'pem' }));
  return Object.assign({
    RTG_AUDIT_ANKER_DIRS: '/srv/anker-a,/srv/anker-b', RTG_AUDIT_ANKER_PUBLIC_KEY_FILE: pub,
    NODE_ENV: 'production', RTG_ENC_KEY: 'e'.repeat(64), RTG_VAULT_KEY: 'v'.repeat(64),
    RTG_SECRET_KEY: 's'.repeat(64), RTG_OWNER_EMAIL: 'eigenaar@voorbeeld.test',
    DATABASE_URL: 'postgresql://rtg:test@postgres/rtg',
    REDIS_URL: 'redis://redis:6379', RTG_PRIVATE_BETA: '1', RTG_BETALEN_UIT: '1',
    RTG_ISOLATIE_AFDWINGEN: '1', RTG_MEDIA_BACKEND: 's3',
    RTG_MEDIA_S3_BUCKET: 'rtg-private-beta-media', RTG_MEDIA_S3_KEY: 'test-sleutel',
    RTG_MEDIA_S3_SECRET: 'test-geheim'
  }, extra || {});
}

test('private beta is alleen op localhost, .local of een privaat LAN-adres toegestaan', () => {
  for (const url of ['http://127.0.0.1:3000', 'http://rtg-mini.local:3000', 'http://192.168.1.10:3000']) {
    const r = valideer(veiligeBasis({ APP_URL: url }));
    assert.equal(r.fouten.length, 0, url + ': ' + r.fouten.join('; '));
    assert.ok(r.waarschuwingen.some(w => /PRIVATE_BETA/.test(w)));
  }
  const publiek = valideer(veiligeBasis({ APP_URL: 'https://app.rtg.example' }));
  assert.ok(publiek.fouten.some(f => /nooit per ongeluk publiek/.test(f)));
});

test('selfhost:init maakt alle Docker-geheimen en overschrijft ze niet stil', () => {
  const envPad = path.join(TMP, '.env.productie');
  const pgPad = path.join(TMP, '.rtg-secrets', 'postgres_password');
  const motorSleutelPad = path.join(TMP, '.rtg-secrets', 'motor_state_key');
  const args = ['scripts/sleutels.js', '--docker', '--prive-beta', '--schrijf',
    '--eigenaar=eigenaar@voorbeeld.test', '--doel=' + envPad, '--postgres-doel=' + pgPad,
    '--motor-sleutel-doel=' + motorSleutelPad];
  const eerste = spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8' });
  assert.equal(eerste.status, 0, eerste.stderr);
  const init = bereidVoor({ envPad, sleutelPad: motorSleutelPad,
    randomBytes: () => Buffer.alloc(16, 0x42) });
  const envEerst = fs.readFileSync(envPad, 'utf8');
  const pgEerst = fs.readFileSync(pgPad, 'utf8');
  const motorSleutelEerst = fs.readFileSync(motorSleutelPad, 'utf8');
  assert.match(envEerst, /RTG_PRIVATE_BETA=1/);
  assert.match(envEerst, /RTG_BETALEN_UIT=1/,
    'een private bouwversie gebruikt geen fictieve betaalprovider');
  assert.match(envEerst, /RTG_ISOLATIE_AFDWINGEN=1/,
    'ook een productie-beta mag een persoonlijke isolatiestand niet veinzen');
  assert.doesNotMatch(envEerst, /^OFFICE_(?:CODE|TOTP_SECRET)=/m,
    'de productie-installatie maakt geen ongebruikte gedeelde kantoorgeheimen');
  assert.match(envEerst, /RTG_MOTOR_TOKEN=[a-f0-9]{64}/);
  assert.match(envEerst, /^RTG_MOTOR_STATE_KEY_FILE=\/run\/secrets\/rtg-motor-state-key$/m);
  assert.match(motorSleutelEerst, /^k-[a-f0-9]{16}:[a-f0-9]{64}\n$/);
  assert.doesNotMatch(envEerst, /VUL-IN/);
  assert.equal(fs.statSync(envPad).mode & 0o777, 0o600);
  assert.equal(fs.statSync(pgPad).mode & 0o777, 0o600);
  assert.equal(fs.statSync(motorSleutelPad).mode & 0o777, 0o600);

  const tweede = spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8' });
  assert.notEqual(tweede.status, 0, 'bestaande geheimen horen de tweede run te blokkeren');
  assert.equal(fs.readFileSync(envPad, 'utf8'), envEerst);
  assert.equal(fs.readFileSync(pgPad, 'utf8'), pgEerst);
  assert.equal(fs.readFileSync(motorSleutelPad, 'utf8'), motorSleutelEerst);

  const bewust = spawnSync(process.execPath, [...args, '--force'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(bewust.status, 0, bewust.stderr);
  assert.match(fs.readFileSync(envPad, 'utf8'), new RegExp('^RTG_MOTOR_EXPECT_GENESIS=' + init.genesisId + '$', 'm'));
  assert.equal(fs.readFileSync(pgPad, 'utf8'), pgEerst, '--force roteert PostgreSQL niet');
  assert.equal(fs.readFileSync(motorSleutelPad, 'utf8'), motorSleutelEerst, '--force roteert de snapshot niet');
});

test('Compose sluit de data-laag af en geeft geheimen niet als environment door', () => {
  const compose = fs.readFileSync(path.join(ROOT, 'docker-compose.yml'), 'utf8');
  const app = compose.match(/^  app:\n[\s\S]*?(?=^  sentinel:\n)/m)[0];
  const sentinel = compose.match(/^  sentinel:\n[\s\S]*?(?=^  motor:\n)/m)[0];
  assert.doesNotMatch(app, /^    ports:/m, 'Node heeft bewust geen hostpoort');
  assert.match(sentinel, /RTG_SENTINEL_BIND:-127\.0\.0\.1/,
    'alleen Sentinel publiceert standaard op loopback');
  assert.match(app, /RTG_CAPABILITY_RUST_BIN: \/app\/rtg-motor/);
  assert.match(app, /RTG_CAPABILITY_RUST_MODE: \$\{RTG_CAPABILITY_RUST_MODE:-uit\}/);
  assert.match(app, /RTG_RUST_ALLES_UIT: \$\{RTG_RUST_ALLES_UIT:-0\}/);
  assert.match(compose, /data:\n\s+internal: true/);
  assert.match(compose, /no-new-privileges:true/);
  assert.match(compose, /cap_drop:\n\s+- ALL/);
  assert.match(compose, /file: \$\{RTG_ENV_FILE:-\.env\.productie\}/);
  assert.equal((compose.match(/^secrets:/gm) || []).length, 1,
    'Compose heeft exact één top-level geheimenregister');
  assert.match(compose, /sentinel_token:\n\s+file: \$\{RTG_SENTINEL_TOKEN_FILE:-\.sentinel-token\}/);
  assert.match(compose, /motor_state_key:\n\s+file: \$\{RTG_MOTOR_STATE_KEY_SECRET_FILE:-\.rtg-secrets\/motor_state_key\}/);
  assert.match(compose, /source: motor_state_key\n\s+target: rtg-motor-state-key/);
  assert.doesNotMatch(compose, /^\s+RTG_VAULT_KEY:/m);
  assert.doesNotMatch(compose, /POSTGRES_PASSWORD:\s*\$\{/);
  assert.match(compose, /service_healthy/);
  assert.match(compose, /entrypoint: \["\/bin\/sh", "\/usr\/local\/bin\/rtg-backup"\]/);
  /* De sidecar is root zonder rechten, en de app schrijft zijn dagback-up met
     0600. Zonder dit ene leesrecht bestond elke set alleen uit de database
     (scripts/backupcontainerproef.js, stap "zelfhost-opstelling"). */
  const backup = compose.match(/^  backup:\n[\s\S]*?(?=^  [a-z]+:\n|^[a-z]+:\n)/m)[0];
  assert.match(backup, /cap_drop:\n\s+- ALL\n(?:\s+#[^\n]*\n)*\s+cap_add:\n\s+- DAC_READ_SEARCH\n(?!\s+- [A-Z])/,
    'de sidecar krijgt precies een recht terug: lezen');
  assert.match(backup, /- rtg-data:\/app-data:ro\n\s+- rtg-motor:\/motor-data:ro\n/, 'gegevens en grootboek zijn voor de back-up alleen te lezen');
  assert.match(backup, /test: \["CMD", "\/bin\/sh", "\/usr\/local\/bin\/rtg-backup-controle", "stand"\]/,
    'een sidecar die draait maar geen back-up maakt, mag niet gezond heten');
  // De app ziet de stand van de sidecar en kan hem niet zelf op groen zetten.
  assert.match(backup, /RTG_BACKUP_STATUS_FILE: \/stand\/rtg-backup\.stand[\s\S]*- rtg-backup-stand:\/stand\n/);
  assert.match(app, /RTG_BACKUP_STAND_FILE: \/run\/rtg-backup-stand\/rtg-backup\.stand[\s\S]*- rtg-backup-stand:\/run\/rtg-backup-stand:ro\n/);
  assert.doesNotMatch(compose, /scripts\/docker\/backup\.sh:/,
    'een hostscript mag de getekende backupimage niet overschrijven');
  assert.match(compose, /clamav\/clamav:1\.5\.3-debian13-slim/);
  assert.match(compose, /RTG_CLAMD_HOST: clamav/);
  assert.doesNotMatch(compose, /^\s+ports:\s*\n(?:.|\n){0,120}3310/m,
    'de ClamAV-poort mag nooit op de Docker-host worden gepubliceerd');
});
