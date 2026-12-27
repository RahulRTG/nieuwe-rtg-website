/* EEN HERSTEL DAT DE SERVER UIT LAAT STAAN, IS EEN TWEEDE STORING.

   `live.sh restore` stopte de app, de motor en de back-up en brak daarna bij de
   eerste fout af. Een verkeerde sleutel of een beschadigde set betekende dus:
   niets hersteld, en alles uit. Het herstelscript zelf (scripts/docker/herstel.sh)
   zegt met zijn exitcode of er al iets was vervangen; hier wordt daarnaar
   geluisterd.

   Dit bestand draait live.sh als PROCES met een nep-docker die alleen opschrijft
   wat er gevraagd wordt. Dat het herstel zelf klopt, bewijst
   scripts/backupcontainerproef.js met een echte database.

   Wat hier niet mag sneuvelen:
   1. alles wat ontbreekt wordt gemeld VOORDAT er iets stopt;
   2. een geweigerd herstel zet de diensten weer aan en geeft zijn eigen code door;
   3. een wissel die halverwege is (74) of van buitenaf is afgebroken laat alles
      uit: starten met een half teruggezette stand maakt het erger;
   4. een herstelproef stopt niets, en alleen een geslaagde proef wordt genoteerd;
   5. een sleutelset komt nooit bij de back-ups te liggen, ook niet via een
      koppeling, en is compleet of er is er geen;
   6. wie een werkmap aanwijst omdat de set niet in het geheugen past, krijgt die ook.

   MUTATIES die zijn gedraaid en welke toets erop zakte (LAT.md regel 2):
   - in restore) de tak voor 74 en >=128 weggehaald
     -> "2 en 3. na een geweigerd herstel" ZAKT (RAAK)
   - in restore) het weer aanzetten van de diensten weggehaald
     -> "2 en 3. na een geweigerd herstel" ZAKT (RAAK)
   - in herstelproef) de uitslag van de pijp gebruikt in plaats van de code
     -> "4. een herstelproef" ZAKT (RAAK)
   - in sleutelset) `pwd -P` vervangen door `pwd`
     -> "5. een sleutelset" ZAKT (RAAK)

   - in herstel_vooraf() RTG_RESTORE_WORK_HOST_DIR niet meer doorgegeven
     -> "6. een grote set" ZAKT (RAAK)

   Draai los: node --test test/liveherstel.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const STEMPEL = '20261222T120000Z';
const WORTEL = 'a'.repeat(64) + ':' + 'b'.repeat(64);
const VERSLAG = '[herstel] verslag: stempel=' + STEMPEL + ' wijze=proef envelop=hybride duur-seconden=7 database-bytes=1 app-bytes=1 tabellen=2 geld=gecontroleerd sleutelbestanden=gelijk sleutelhouders=anna,carla';

function server(t, liveEnv = {}) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-liveherstel-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const map of ['scripts/docker', 'deploy', 'bin', 'houders/anna', 'opslag/diep', 'offsite', 'leeg', '.rtg-secrets']) fs.mkdirSync(path.join(root, map), { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'scripts/docker/live.sh'), path.join(root, 'scripts/docker/live.sh'));
  fs.writeFileSync(path.join(root, 'scripts/publieke-tls-proef.js'), 'process.exit(0)\n');
  fs.writeFileSync(path.join(root, 'deploy/live.env'), Object.entries({ RTG_IMAGE: 'rtg-app:live', RTG_BACKUP_ROOT_IDS: WORTEL,
    RTG_BACKUP_HOST_DIR: path.join(root, 'opslag'), RTG_BACKUP_OFFSITE_HOST_DIR: path.join(root, 'offsite'), ...liveEnv })
    .filter(([, v]) => v !== null).map(([k, v]) => k + '=' + v + '\n').join(''));
  fs.writeFileSync(path.join(root, '.env.productie'), 'APP_URL=https://rtg.example\n');
  for (const geheim of ['postgres_password', 'motor_state_key']) fs.writeFileSync(path.join(root, '.rtg-secrets', geheim), 'x\n');
  const log = path.join(root, 'docker.log');
  fs.writeFileSync(path.join(root, 'bin/docker'), '#!' + process.execPath + `
const a = process.argv.slice(2), e = process.env;
const wat = a.slice(a.findIndex(x => ['up', 'stop', 'run'].includes(x)));
require('fs').appendFileSync(${JSON.stringify(log)}, JSON.stringify({ wat, env: Object.fromEntries(Object.entries(e).filter(([k]) => /^RTG_(RESTORE|BACKUP)_/.test(k))) }) + '\\n');
if (wat[0] === 'up' && wat.includes('--wait')) process.exit(Number(e.NEP_POSTGRES || 0));
if (wat[0] === 'run' && wat.includes('herstel')) { process.stdout.write(e.NEP_UITVOER || ''); process.exit(Number(e.NEP_HERSTEL || 0)); }
process.exit(0);
`, { mode: 0o755 });
  const draai = (args, env = {}) => {
    fs.writeFileSync(log, '');
    const r = spawnSync('sh', [path.join(root, 'scripts/docker/live.sh'), ...args],
      { encoding: 'utf8', env: { PATH: path.join(root, 'bin') + ':' + process.env.PATH, HOME: root, ...env } });
    const aanroepen = fs.readFileSync(log, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));
    return { ...r, aanroepen, stappen: aanroepen.map(x => x.wat.filter(w => !w.startsWith('-')).join(' ')) };
  };
  return { root, draai, houders: { RTG_RESTORE_HOLDERS_HOST_DIR: path.join(root, 'houders') } };
}

test('1. wat er ontbreekt, wordt gemeld voordat er iets stopt', t => {
  const s = server(t), kaal = server(t, { RTG_BACKUP_ROOT_IDS: null });
  for (const [wat, r, code, patroon] of [
    ['geen stempel', s.draai(['restore'], s.houders), 78, /exacte back-uptimestamp/],
    ['geen sleutelhouders', s.draai(['restore', STEMPEL]), 78, /genoeg sleutelhouders samen[\s\S]*RTG_RESTORE_ENVELOP=klassiek/],
    ['een map met houders die er niet is', s.draai(['restore', STEMPEL], { RTG_RESTORE_HOLDERS_HOST_DIR: '/bestaat/niet' }), 78, /sleutelhouders/],
    ['geen vertrouwenskaart', kaal.draai(['restore', STEMPEL], kaal.houders), 78, /vertrouwenskaart, niet uit de back-up zelf/],
    ['klassiek zonder privesleutel', s.draai(['restore', STEMPEL], { RTG_RESTORE_ENVELOP: 'klassiek' }), 78, /offline medium/],
    ['een onbekende envelop', s.draai(['restore', STEMPEL], { ...s.houders, RTG_RESTORE_ENVELOP: 'geen' }), 78, /hybride of klassiek/],
    ['een database die niet gezond wordt', s.draai(['restore', STEMPEL], { ...s.houders, NEP_POSTGRES: '1' }), 70, /niets gestopt/],
  ]) {
    assert.equal(r.status, code, wat + ': ' + r.stdout + r.stderr);
    assert.match(r.stderr, patroon, wat);
    assert.ok(!r.stappen.some(x => x.startsWith('stop') || x.startsWith('run')), wat + ' stopte toch iets: ' + r.stappen.join(' | '));
  }
});

test('2 en 3. na een geweigerd herstel gaat alles weer aan, na een halve wissel juist niet', t => {
  const s = server(t);
  const VOOR = ['up postgres', 'stop app motor backup', 'run herstel'];
  for (const code of [1, 65, 78, 125]) {
    const r = s.draai(['restore', STEMPEL], { ...s.houders, NEP_HERSTEL: String(code) });
    assert.equal(r.status, code, 'de code van het herstel gaat door naar wie live.sh aanroept');
    assert.deepEqual(r.stappen, [...VOOR, 'up redis motor app backup']);
    assert.match(r.stderr, /voordat er iets werd vervangen; de diensten gaan weer aan/);
  }
  for (const code of [74, 137, 143]) {
    const r = s.draai(['restore', STEMPEL], { ...s.houders, NEP_HERSTEL: String(code) });
    assert.equal(r.status, code);
    assert.deepEqual(r.stappen, VOOR, 'met een half teruggezette stand start er niets');
    assert.match(r.stderr, /NIET AFGEMAAKT[\s\S]*blijven UIT[\s\S]*exact dezelfde opdracht opnieuw/);
  }
  const goed = s.draai(['restore', STEMPEL], s.houders);
  assert.equal(goed.status, 0, goed.stderr);
  assert.deepEqual(goed.stappen, [...VOOR, 'up postgres redis motor app backup']);
  assert.match(goed.stdout, new RegExp('wortel ' + WORTEL + ' is; vergelijk dat met de vertrouwenskaart op papier'));
  const { env } = goed.aanroepen[2];
  assert.deepEqual([env.RTG_RESTORE_MODE, env.RTG_RESTORE_CONFIRM, env.RTG_RESTORE_STAMP, env.RTG_RESTORE_ENVELOP, env.RTG_RESTORE_HOLDERS_HOST_DIR],
    ['herstel', 'HERSTEL-' + STEMPEL, STEMPEL, 'hybride', path.join(s.root, 'houders')]);
  assert.ok(goed.aanroepen.every(a => a.wat[0] !== 'up' || a.wat.includes('--no-build')), 'een herstel bouwt nooit een image');
});

test('4. een herstelproef stopt niets, en alleen een geslaagde proef telt', t => {
  const s = server(t), genoteerd = path.join(s.root, '.release/herstelproeven.txt');
  const mislukt = s.draai(['herstelproef', STEMPEL], { ...s.houders, NEP_HERSTEL: '65', NEP_UITVOER: VERSLAG + '\n' });
  assert.equal(mislukt.status, 65, mislukt.stderr);
  assert.match(mislukt.stderr, /NIET geslaagd \(code 65\)/);
  const stil = s.draai(['herstelproef', STEMPEL], { ...s.houders, NEP_UITVOER: 'geen verslag\n' });
  assert.equal(stil.status, 70, 'zonder verslag is er niets gemeten');
  assert.ok(!fs.existsSync(genoteerd));
  const r = s.draai(['herstelproef', STEMPEL], { ...s.houders, NEP_UITVOER: 'bezig\r\n' + VERSLAG + '\r\n' });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.stappen, ['up postgres', 'run herstel']);
  assert.deepEqual([r.aanroepen[1].env.RTG_RESTORE_MODE, r.aanroepen[1].env.RTG_RESTORE_CONFIRM], ['proef', 'PROEF-' + STEMPEL]);
  assert.match(r.stdout, /bezig/, 'wat het herstel zegt blijft te volgen');
  assert.deepEqual(fs.readdirSync(path.join(s.root, '.release')), ['herstelproeven.txt']);
  // De app leest deze regel terug; schrijver en lezer spreken dezelfde taal.
  const { laatsteProef } = require('../server/backupketenstand');
  assert.deepEqual(laatsteProef(genoteerd, Date.now()), { dagen: 0, seconden: 7, kit: false });
  assert.deepEqual(laatsteProef(genoteerd, Date.now() + 101 * 86400000), { dagen: 101, seconden: 7, kit: false });
});

test('5. een sleutelset is compleet en komt nooit bij de back-ups te liggen', t => {
  const s = server(t), leeg = path.join(s.root, 'leeg');
  fs.symlinkSync(path.join(s.root, 'opslag/diep'), path.join(s.root, 'schijnbaar-elders'));
  for (const [doel, code, patroon] of [['', 64, /absolute, lege map/], ['leeg', 64, /absolute, lege map/], [path.join(s.root, 'nergens'), 78, /bestaat niet/],
    [path.join(s.root, 'opslag/diep'), 78, /ligt in RTG_BACKUP_HOST_DIR/], [path.join(s.root, 'offsite'), 78, /ligt in RTG_BACKUP_OFFSITE_HOST_DIR/],
    [path.join(s.root, 'schijnbaar-elders'), 78, /ligt in RTG_BACKUP_HOST_DIR/]]) {
    const r = s.draai(['sleutelset', doel]);
    assert.equal(r.status, code, doel + ': ' + r.stderr);
    assert.match(r.stderr, patroon);
    assert.deepEqual(r.stappen, []);
  }
  const r = s.draai(['sleutelset', leeg]);
  assert.equal(r.status, 0, r.stderr);
  const a = r.aanroepen[0].wat, volumes = a.filter((x, i) => a[i - 1] === '--volume');
  assert.ok(a.includes('RTG_BACKUP_SLEUTELSET=/sleutelset') && a.includes('--no-deps') && a.at(-1) === 'backup');
  assert.deepEqual(volumes, [leeg + ':/sleutelset', s.root + '/.env.productie:/run/rtg-geheimen/env.productie:ro', s.root + '/deploy/live.env:/run/rtg-geheimen/live.env:ro',
    s.root + '/.rtg-secrets/postgres_password:/run/rtg-geheimen/postgres_password:ro', s.root + '/.rtg-secrets/motor_state_key:/run/rtg-geheimen/motor_state_key:ro']);
  fs.rmSync(path.join(s.root, '.rtg-secrets/motor_state_key'));
  const half = s.draai(['sleutelset', leeg]);
  assert.equal(half.status, 78);
  assert.match(half.stderr, /motor_state_key ontbreekt .* onvolledig/);
  assert.deepEqual(half.stappen, []);
});

/* Het herstelscript vraagt bij een grote set om een werkmap. Tot 27 december 2026 kwam die
   aanwijzing nergens aan: de container had geen plek om hem aan te koppelen. */
test('6. een grote set: de aangewezen werkmap en env.productie komen in de herstelcontainer aan', t => {
  const s = server(t), werk = path.join(s.root, 'leeg');
  const env = r => r.aanroepen.find(a => a.wat.includes('herstel')).env;
  for (const [args, opgegeven] of [[['restore', STEMPEL], werk], [['herstelproef', STEMPEL], 'leeg']]) {
    const e = env(s.draai(args, { ...s.houders, RTG_RESTORE_WORK_HOST_DIR: opgegeven, NEP_UITVOER: VERSLAG + '\n' }));
    assert.equal(e.RTG_RESTORE_WORK_HOST_DIR, werk);
    assert.equal(e.RTG_RESTORE_ENV_HOST_FILE, path.join(s.root, '.env.productie'));
    assert.match(e.RTG_RESTORE_COMPOSE, /^docker compose --env-file \S+deploy\/live\.env -f \S+docker-compose\.yml -f \S+docker-compose\.live\.yml$/);
  }
  assert.equal(env(s.draai(['restore', STEMPEL], s.houders)).RTG_RESTORE_WORK_HOST_DIR, '', 'niets aangewezen is ook niets aangekoppeld');
  const nergens = s.draai(['restore', STEMPEL], { ...s.houders, RTG_RESTORE_WORK_HOST_DIR: '/bestaat/niet' });
  assert.equal(nergens.status, 78);
  assert.match(nergens.stderr, /RTG_RESTORE_WORK_HOST_DIR .* bestaat niet/);
  assert.deepEqual(nergens.stappen, []);
  // Wat live.sh doorgeeft moet Compose ook aankoppelen, op de plek die de container te horen krijgt.
  const herstel = fs.readFileSync(path.join(ROOT, 'docker-compose.live.yml'), 'utf8').match(/^  herstel:\n[\s\S]*?(?=^\S)/m)[0];
  for (const [host, binnen, naam, ro] of [['RTG_RESTORE_WORK_HOST_DIR', '/werk', 'RTG_RESTORE_WORK_DIR', ''], ['RTG_RESTORE_ENV_HOST_FILE', '/run/rtg-env.productie', 'RTG_RESTORE_ENV_FILE', ':ro']]) {
    assert.ok(herstel.includes('      - ${' + host + ':-/dev/null}:' + binnen + ro + '\n'), host);
    assert.ok(herstel.includes('      ' + naam + ': ${' + host + ':+' + binnen + '}\n'), naam);
  }
});
