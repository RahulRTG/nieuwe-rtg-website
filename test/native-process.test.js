'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { stop } = require('../scripts/lib/native-process');

test('native cleanup kan een nooit gestart proces begrensd afhandelen', { timeout:2000 }, async () => {
  const child = spawn('/definitely-absent-rtg-native-executable', [], { stdio:'ignore' });
  const [error] = await once(child, 'error'); assert.equal(error.code, 'ENOENT');
  await stop(child);
});
test('native cleanup wacht op het einde van uitsluitend zijn eigen kindproces', { timeout:5000 }, async t => {
  const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio:'ignore' });
  // Ook bij een defecte stop() ruimt de toets alleen dit eigen kind op.
  t.after(async () => {
    if (!child.pid || child.exitCode !== null || child.signalCode) return;
    const exited = once(child, 'exit'); child.kill('SIGKILL'); await exited;
  });
  await once(child, 'spawn'); await stop(child);
  assert.equal(child.signalCode, 'SIGTERM');
});


for (const [onderdeel, code, verwacht] of [['motor', 17, 17], ['app', 0, 1]])
test('de echte ketenwikkel bewaart een onverwachte ' + onderdeel + '-uitgang als fout', { timeout:10000 }, t => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const { spawnSync } = require('node:child_process');
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-keten-exit-'));
  const schrijf = (naam, tekst, mode) => { const p = path.join(map, naam);
    fs.mkdirSync(path.dirname(p), { recursive:true }); fs.writeFileSync(p, tekst, { mode:mode || 0o600 }); };
  t.after(() => {
    for (const naam of ['motor', 'app', 'sentinel']) {
      try { const pid = Number(fs.readFileSync(path.join(map, naam + '.pid')));
        if (Number.isInteger(pid) && pid > 1) process.kill(pid, 'SIGKILL'); } catch (_) {}
    }
    fs.rmSync(map, { recursive:true, force:true });
  });
  schrijf('scripts/start-met-motor.js', fs.readFileSync(require.resolve('../scripts/start-met-motor.js')));
  schrijf('scripts/build.js', '');
  schrijf('scripts/release-bewijs.js', "require('fs').writeFileSync('.release/release-bewijs.json','{}');");
  schrijf('.release/placeholder', ''); schrijf('.sentinel-token', 'synthetische-sleutel');
  for (const [naam, bestand] of [['motor', 'motor/target/release/rtg-motor'],
    ['sentinel', 'motor/target/release/rtg-sentinel'], ['app', 'server/trio.js']]) {
    const inhoud = "require('fs').writeFileSync(" + JSON.stringify(path.join(map, naam + '.pid')) + ",String(process.pid));" +
      (naam === onderdeel ? 'setTimeout(()=>process.exit(' + code + '),100);' : 'setInterval(()=>{},1000);');
    schrijf(bestand, (naam === 'app' ? '' : '#!' + process.execPath + '\n') + inhoud, 0o700);
  }
  const r = spawnSync(process.execPath, ['scripts/start-met-motor.js'], { cwd:map, timeout:5000, encoding:'utf8' });
  assert.ifError(r.error);
  assert.equal(r.status, verwacht, r.stderr);
});
