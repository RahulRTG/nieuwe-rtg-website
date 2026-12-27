/* DE SLEUTELWISSELS UIT HET DRAAIBOEK, OP EEN SERVER DIE VIA live.sh DRAAIT.

   DATALEK.md gaf voor Docker alleen de kale compose-opdrachten. Op een publieke server
   mist zo'n opdracht het image en de instellingen: de app lag dan al stil en de volgende
   stap liep vast. live.sh heeft er daarom drie opdrachten voor. Dit bestand draait live.sh
   als PROCES met een nep-docker die alleen opschrijft wat er gevraagd wordt.

   Wat hier niet mag sneuvelen:
   1. beheer draait in het image dat live staat, en start of herstart geen andere dienst;
   2. alleen de vaste scripts en opties. Een sleutel op de opdrachtregel wordt geweigerd
      en niet herhaald; de oude RTG_SECRET_KEY gaat op naam mee;
   3. stop-app en start-app raken alleen de app, starten bouwt nooit en vervangt ook een
      app die al draait;
   4. elke opdracht die DATALEK.md voor de publieke server noemt, bestaat.

   MUTATIES die zijn gedraaid (LAT.md regel 2) en die elk een toets laten zakken: de
   uitgerolde release niet eisen (1), de lijst met opties weglaten (2), de oude sleutel met
   zijn waarde meegeven (2), --no-deps of --force-recreate weglaten bij start-app (3),
   en `systemctl start` in de tabel van DATALEK.md (4).

   Draai los: node --test test/livebeheer.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const OUD = 'c'.repeat(64);

function server(t, uitgerold = true) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-livebeheer-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const map of ['scripts/docker', 'deploy', 'bin']) fs.mkdirSync(path.join(root, map), { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'scripts/docker/live.sh'), path.join(root, 'scripts/docker/live.sh'));
  fs.writeFileSync(path.join(root, 'scripts/publieke-tls-proef.js'), 'process.exit(0)\n');
  fs.writeFileSync(path.join(root, 'deploy/live.env'), 'RTG_IMAGE=rtg-app:oud\n');
  fs.writeFileSync(path.join(root, '.env.productie'), 'APP_URL=https://rtg.example\n');
  if (uitgerold) fs.writeFileSync(path.join(root, '.rtg-live-release'), 'sha256:app\nsha256:backup\npin\n');
  const log = path.join(root, 'docker.log');
  fs.writeFileSync(path.join(root, 'bin/docker'), '#!' + process.execPath + `
const a = process.argv.slice(2), e = process.env;
require('fs').appendFileSync(${JSON.stringify(log)}, JSON.stringify({ args: a, wat: a.slice(a.lastIndexOf('-f') + 2).join(' '), image: e.RTG_IMAGE, oud: e.RTG_SECRET_KEY_OUD || null }) + '\\n');
process.exit(Number(e.NEP_CODE || 0));
`, { mode: 0o755 });
  return (args, env = {}) => {
    fs.writeFileSync(log, '');
    const r = spawnSync('sh', [path.join(root, 'scripts/docker/live.sh'), ...args],
      { encoding: 'utf8', env: { PATH: path.join(root, 'bin') + ':' + process.env.PATH, HOME: root, ...env } });
    return { ...r, aanroepen: fs.readFileSync(log, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) };
  };
}

test('1. beheer draait in het image dat live staat, zonder een andere dienst te starten', t => {
  const draai = server(t);
  for (const [args, wat] of [
    [['kluisbeheer'], 'node scripts/kluisbeheer.js'], [['kluisbeheer', '--roteer'], 'node scripts/kluisbeheer.js --roteer'],
    [['opslagsleutel', '--hersleutel'], 'node scripts/opslagsleutel.js --hersleutel'],
    [['bearercode-herseal', '--uitvoeren', '--roteer', '--bevestig=HERZEGEL-BEARERCODE-V2'],
      'node scripts/bearercode-herseal.js --uitvoeren --roteer --bevestig=HERZEGEL-BEARERCODE-V2']]) {
    const r = draai(['beheer', ...args]);
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(r.aanroepen.map(a => [a.wat, a.image]), [['run --rm --no-deps -T app ' + wat, 'sha256:app']]);
    assert.ok(r.aanroepen[0].args.some(a => a.endsWith('/docker-compose.live.yml')), 'zonder het tweede bestand mist de app haar instellingen');
  }
  assert.equal(draai(['beheer', 'kluisbeheer'], { NEP_CODE: '1' }).status, 1, 'de uitslag van het script gaat door');
  const leeg = server(t, false);
  for (const args of [['beheer', 'kluisbeheer'], ['start-app']]) {
    const r = leeg(args);
    assert.equal(r.status, 78); assert.match(r.stderr, /nog geen release uitgerold/); assert.deepEqual(r.aanroepen, []);
  }
});

test('2. alleen de vaste scripts en opties, en nooit een sleutel op de opdrachtregel', t => {
  const draai = server(t);
  for (const args of [[], ['sonde'], ['../server/server'], ['kluisbeheer', '--hersleutel'], ['sessiesleutel', '--afronden', OUD],
    ['sessiesleutel', '--afronden --migreer'], ['bearercode-herseal', '--bevestig=x'], ['kluisbeheer', '-e', 'X=1']]) {
    const r = draai(['beheer', ...args]);
    assert.equal(r.status, 64, args.join(' ')); assert.deepEqual(r.aanroepen, [], args.join(' '));
    assert.ok(!(r.stdout + r.stderr).includes(OUD), 'de weigering herhaalt de sleutel');
  }
  const r = draai(['beheer', 'sessiesleutel', '--afronden'], { RTG_SECRET_KEY_OUD: OUD });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.aanroepen[0].wat, 'run --rm --no-deps -T -e RTG_SECRET_KEY_OUD app node scripts/sessiesleutel.js --afronden');
  assert.equal(r.aanroepen[0].oud, OUD, 'docker leest de waarde uit de omgeving');
});

test('3. stop-app en start-app raken alleen de app', t => {
  const draai = server(t);
  assert.deepEqual(draai(['stop-app']).aanroepen.map(a => a.wat), ['stop app']);
  const r = draai(['start-app']);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.aanroepen.map(a => [a.wat, a.image]), [['up -d --no-build --no-deps --force-recreate app', 'sha256:app']],
    'zonder --force-recreate blijft een draaiende app met de oude sleutels staan');
});

test('4. wat DATALEK.md voor de publieke server noemt, bestaat', t => {
  const draai = server(t), tekst = fs.readFileSync(path.join(ROOT, 'DATALEK.md'), 'utf8');
  const genoemd = [...tekst.matchAll(/sh scripts\/docker\/live\.sh ([a-z][^`\n<]*)(?=[`\n])/g)].map(m => m[1].trim());
  assert.ok(genoemd.length >= 4, 'te weinig opdrachten gevonden: ' + genoemd.join(' | '));
  for (const g of genoemd) assert.equal(draai(g.split(/\s+/)).status, 0, g);
  // Ook zonder live.sh laat een gewone start een draaiende app staan.
  assert.match(tekst, /app \(her\)starten/);
  assert.match(tekst, /`systemctl restart rtg`/); assert.doesNotMatch(tekst, /systemctl start rtg/);
  assert.match(tekst, /`docker compose up -d --force-recreate app`/); assert.doesNotMatch(tekst, /up -d app/);
});
