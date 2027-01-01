'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const slots = require('../scripts/lib/voorbereidingsslot');
const proc = require('../scripts/lib/procinfo');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-slot-contract-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return { root, hostslot: path.join(root, 'host.lock') };
}
async function wachtOp(pad) {
  const tot = Date.now() + 10000;
  while (!fs.existsSync(pad)) {
    if (Date.now() > tot) throw new Error('Eigen procesfixture meldde zich niet: ' + pad);
    await new Promise(resolve => setTimeout(resolve, 20));
  }
}
function levend(pid) {
  try { process.kill(pid, 0); return !proc.isZombie(pid); } catch (e) { return e.code !== 'ESRCH'; }
}

test('geneste ingangen delen de eigenaar; een andere gelijktijdige opdracht wordt geweigerd', async t => {
  const f = fixture(t);
  let vrij, begonnen;
  const start = new Promise(resolve => { begonnen = resolve; });
  const einde = new Promise(resolve => { vrij = resolve; });
  const ronde = slots.metHost(f.root, async () => {
    const id = JSON.parse(fs.readFileSync(path.join(f.hostslot, 'eigenaar.json'))).id;
    await slots.metHost(f.root, async () => {
      assert.equal(JSON.parse(fs.readFileSync(path.join(f.hostslot, 'eigenaar.json'))).id, id);
      const code = `const s=require(${JSON.stringify(require.resolve('../scripts/lib/voorbereidingsslot'))});
        s.metHost(${JSON.stringify(f.root)}, async()=>console.log('genest')).catch(e=>{console.error(e.message);process.exitCode=1;});`;
      const kind = await slots.proces(process.execPath, ['-e', code]);
      assert.equal(kind.status, 0, kind.stderr);
      assert.match(kind.stdout, /genest/);
    });
    begonnen();
    await einde;
  }, f);
  await start;
  await assert.rejects(slots.metHost(f.root, async () => {}, f), /andere lokale opdracht/);
  assert.ok(fs.existsSync(f.hostslot));
  vrij();
  await ronde;
  assert.equal(fs.existsSync(f.hostslot), false);
});

test('een vervalste of verlopen erfenis geeft geen toegang', async t => {
  const f = fixture(t);
  await slots.metHost(f.root, async () => {
    const eigenaar = JSON.parse(fs.readFileSync(path.join(f.hostslot, 'eigenaar.json')));
    const code = `const s=require(${JSON.stringify(require.resolve('../scripts/lib/voorbereidingsslot'))});
      s.metHost(${JSON.stringify(f.root)}, async()=>{throw new Error('mag niet starten');}).catch(e=>{console.error(e.message);process.exitCode=2;});`;
    const r = spawnSync(process.execPath, ['-e', code], { encoding: 'utf8', env: { ...process.env,
      [slots.OMGEVING]: JSON.stringify({ slot: f.hostslot, id: eigenaar.id + '-vals' }) } });
    assert.equal(r.status, 2);
    assert.match(r.stderr, /niet aantoonbaar actief/);
    assert.doesNotMatch(r.stderr, /mag niet starten/);
  }, f);
});

test('annulering stopt ook een SIGTERM negerend kleinkind voordat de host vrij komt', async t => {
  const f = fixture(t), marker = path.join(f.root, 'kleinkind.pid');
  const controller = new AbortController();
  const klein = `process.on('SIGTERM',()=>{});require('node:fs').writeFileSync(${JSON.stringify(marker)},String(process.pid));setInterval(()=>{},1000);`;
  const ouder = `require('node:child_process').spawn(process.execPath,['-e',${JSON.stringify(klein)}],{stdio:'ignore'});setInterval(()=>{},1000);`;
  const ronde = slots.metHost(f.root, async () => {
    await slots.proces(process.execPath, ['-e', ouder]);
  }, { ...f, signaal: controller.signal });
  await wachtOp(marker);
  const pid = Number(fs.readFileSync(marker));
  assert.ok(levend(pid));
  assert.ok(fs.existsSync(f.hostslot));
  controller.abort();
  await assert.rejects(ronde, /onderbroken/);
  assert.equal(levend(pid), false);
  assert.equal(fs.existsSync(f.hostslot), false);
});

test('een geëindigde ouder laat geen doorlopend kleinkind achter bij normaal vrijgeven', async t => {
  const f = fixture(t), marker = path.join(f.root, 'kleinkind.pid');
  const klein = `require('node:fs').writeFileSync(${JSON.stringify(marker)},String(process.pid));setInterval(()=>{},1000);`;
  const ouder = `const c=require('node:child_process').spawn(process.execPath,['-e',${JSON.stringify(klein)}],{stdio:'ignore'});c.unref();
    const t=setInterval(()=>{if(require('node:fs').existsSync(${JSON.stringify(marker)}))clearInterval(t);},10);`;
  await slots.metHost(f.root, async () => {
    const uit = await slots.proces(process.execPath, ['-e', ouder]);
    assert.equal(uit.status, 0);
  }, f);
  assert.equal(levend(Number(fs.readFileSync(marker))), false);
  assert.equal(fs.existsSync(f.hostslot), false);
});

test('een tijdgrens is ook bij vrijwillige exit nul geen geslaagde opdracht', async t => {
  const f = fixture(t);
  await slots.metHost(f.root, async () => {
    const uit = await slots.proces(process.execPath, ['-e', "process.on('SIGTERM',()=>process.exit(0));setInterval(()=>{},1000);"], { timeout: 300 });
    assert.equal(uit.status, 0);
    assert.match(uit.error.message, /tijdsgrens/);
  }, f);
  assert.equal(fs.existsSync(f.hostslot), false);
});

test('onzekere externe afloop houdt het bestaande slot dicht', async t => {
  const f = fixture(t);
  await assert.rejects(slots.metHost(f.root, async () => slots.behoud('fixture-daemon niet gemeten'), f), /hostslot blijft staan/);
  assert.ok(fs.existsSync(path.join(f.hostslot, 'eigenaar.json')));
  await assert.rejects(slots.metHost(f.root, async () => {}, f), /actief of onderbroken/);
});

test('onzekere geneste kwalificatie verhindert ook vrijgave door de buitenste eigenaar', async t => {
  const f = fixture(t);
  const code = `const s=require(${JSON.stringify(require.resolve('../scripts/lib/voorbereidingsslot'))});
    s.metHost(${JSON.stringify(f.root)},async()=>s.behoud('geneste fixture-daemon niet gemeten'))
    .catch(e=>{console.error(e.message);process.exitCode=1;});`;
  await assert.rejects(slots.metHost(f.root, async () => {
    const kind = await slots.proces(process.execPath, ['-e', code]);
    assert.equal(kind.status, 0, kind.stderr);
  }, f), /hostslot blijft staan.*geneste fixture-daemon/);
  assert.ok(fs.existsSync(path.join(f.hostslot, 'eigenaar.json')));
  assert.match(fs.readFileSync(path.join(f.hostslot, 'onzeker.log'), 'utf8'), /geneste fixture-daemon/);
});

for (const toestand of ['verdwenen', 'kind-blijft', 'kind-zonder-race', 'onleesbaar', 'vervangen', 'geen-startbinding'])
test('groepscleanup kwalificeert een verdwenen leider opnieuw: ' + toestand, async t => {
  const f = fixture(t), pad = path.join(f.root, 'groep.json'); fs.writeFileSync(pad, '{}');
  const bestand = require.resolve('../scripts/lib/voorbereidingsproces'), oud = require.cache[bestand];
  delete require.cache[bestand];
  t.after(() => { delete require.cache[bestand]; if (oud) require.cache[bestand] = oud; });
  let lezingen = 0, gestopt = false; const signalen = [];
  t.mock.method(require('node:child_process'), 'execFileSync', (cmd, args) => {
    assert.equal(cmd, 'ps'); assert.ok(args.includes('pgid=')); lezingen++;
    if (gestopt) return '';
    if (toestand === 'kind-zonder-race') return '987655 987654 S\n';
    if (lezingen === 1 || ['onleesbaar', 'vervangen', 'geen-startbinding'].includes(toestand)) return '987654 987654 S\n';
    return toestand === 'kind-blijft' ? '987655 987654 S\n' : '';
  });
  t.mock.method(proc, 'procesStart', () => toestand === 'vervangen' ? 456 : null);
  // Synthetische pids: deze proef mag nooit echte processen signaleren.
  t.mock.method(process, 'kill', (pid, signaal) => { signalen.push([pid, signaal]); gestopt = true; });
  const groep = { pid: 987654, start: toestand === 'geen-startbinding' ? null : 123, pad };
  const werk = require(bestand).ruimGroep(groep);
  // Bij een verdwenen leider tussen twee lezingen is een overlevend kind
  // geen bewijs van dezelfde groep: behouden en niet signaleren.
  if (['kind-blijft', 'onleesbaar', 'vervangen', 'geen-startbinding'].includes(toestand)) {
    await assert.rejects(werk, /Procesidentiteit veranderde/);
    assert.deepEqual(signalen, []); assert.equal(fs.existsSync(pad), true);
  } else {
    await werk;
    assert.equal(fs.existsSync(pad), false); assert.ok(lezingen >= 2);
    assert.deepEqual(signalen, toestand === 'kind-zonder-race' ? [[-987654, 'SIGTERM']] : []);
  }
});
