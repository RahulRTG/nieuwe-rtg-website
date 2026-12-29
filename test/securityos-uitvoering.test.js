'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const { hoofd } = require('../scripts/securityos');
const P = require('../scripts/lib/pr-voorbereiding');
const slots = require('../scripts/lib/voorbereidingsslot');
const marker = "require('node:fs').writeFileSync('.release/proef.marker', process.env.RTG_VOORBEREIDING_LEASE);";
const groen = "require('node:test')('fixture',()=>{" + marker + "});";

async function fixture(t, { bron = "console.log('bronregel');", proef = groen } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-securityos-runner-'));
  t.after(() => fs.rmSync(root, { recursive:true, force:true }));
  const git = args => execFileSync('git', args, { cwd:root, stdio:'pipe' });
  git(['init', '-q']); git(['config', 'user.name', 'RTG proef']); git(['config', 'user.email', 'test@example.invalid']);
  fs.writeFileSync(path.join(root, '.gitignore'), '.release/\n');
  fs.writeFileSync(path.join(root, 'bron.js'), bron);
  fs.writeFileSync(path.join(root, 'proef.test.js'), proef);
  await hoofd(['--inventaris'], { root });
  const commit = () => { git(['add', '.']); git(['-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', 'commit', '-qm', 'fixture']); };
  commit();
  const stappen = [{ fase:'bron', id:'bron', script:'bron.js', args:[] }];
  const hostslot = path.join(root, '.release/hostslot');
  return { root, hostslot, stappen, commit, map:path.join(root, '.release/securityos'),
    draai:extra => hoofd(['--toets'], { root, hostslot, stappen, tests:['proef.test.js'], ...extra }) };
}
const bestaat = (f, naam) => fs.existsSync(path.join(f.root, naam));

test('inventaris, controle en expliciete vrijgaveweigering voeren geen bronregels of tests uit', async t => {
  const f = await fixture(t, { bron:"throw Error('niet uitvoeren')", proef:"throw Error('niet uitvoeren')" });
  fs.writeFileSync(path.join(f.root, 'ongevolgd.txt'), 'vuil mag voor pure inventaris');
  assert.equal((await hoofd(['--controle'], f)).gecontroleerd, true);
  assert.equal((await hoofd(['--inventaris'], f)).inventaris, true);
  assert.equal((await hoofd(['--vrijgave'], f)).productievrijgave, false);
  assert.equal(bestaat(f, '.release'), false);
  await assert.rejects(hoofd(['--toets', '--zonder-bron'], f), /Gebruik/);
});

test('rode bronpoort start geen tests en bewaart de blokkade', async t => {
  const f = await fixture(t, { bron:"console.error('bronregel rood');process.exitCode=1;" });
  const r = await f.draai();
  assert.equal(r.geslaagd, false); assert.equal(r.stand, 'GEBLOKKEERD');
  assert.equal(bestaat(f, '.release/proef.marker'), false);
  assert.equal(bestaat(f, '.release/securityos/verificatie.tap'), false);
  const bron = JSON.parse(fs.readFileSync(path.join(f.root, '.release/pr-voorbereiding/bron-rapport.json')));
  assert.equal(bron.stand, 'GEZAKT'); assert.equal(r.productievrijgave, false);
  assert.equal(fs.existsSync(f.hostslot), false);
});

test('groen gebruikt exact de centrale kandidaat, bronrapportage, lease en TAP', async t => {
  const f = await fixture(t), r = await f.draai();
  assert.equal(r.geslaagd, true, JSON.stringify(r)); assert.equal(r.productievrijgave, false);
  assert.deepEqual(r.kandidaat, P.kandidaat(f.root));
  assert.equal(r.uitslag.beweringen, 1);
  const bron = JSON.parse(fs.readFileSync(path.join(f.root, r.voorbereiding.pad)));
  assert.equal(P.controleer(bron, r.kandidaat, f.stappen, path.join(f.root, '.release/pr-voorbereiding')).stand, 'VOORBEREID');
  const lease = JSON.parse(fs.readFileSync(path.join(f.root, '.release/proef.marker')));
  assert.equal(lease.slot, f.hostslot);
  assert.equal(r.artefact.sha256, P.hash(fs.readFileSync(path.join(f.root, r.artefact.pad))));
  assert.equal(fs.existsSync(f.hostslot), false);
  const tweede = await f.draai(); assert.equal(tweede.voorbereiding.hergebruikt, true);
  assert.equal(fs.readdirSync(path.join(f.map, 'historie')).length, 1);
});

test('vuil werk en bronwijziging door de broncontrole kunnen geen uitvoerende proef bereiken', async t => {
  const f = await fixture(t, { bron:"require('node:fs').appendFileSync('bron.js','// wijziging');" });
  fs.writeFileSync(path.join(f.root, 'ongevolgd.txt'), 'vuil');
  await assert.rejects(f.draai(), /niet schoon/);
  fs.unlinkSync(path.join(f.root, 'ongevolgd.txt'));
  const r = await f.draai(); assert.equal(r.geslaagd, false); assert.equal(r.bronOngewijzigd, false);
  assert.equal(bestaat(f, '.release/proef.marker'), false);
});

test('bronwijziging door een groene test is geen groene SecurityOS-ronde', async t => {
  const f = await fixture(t, { proef:"require('node:test')('wijzigt',()=>require('node:fs').appendFileSync('bron.js','// gewijzigd'));" });
  const r = await f.draai(); assert.equal(r.geslaagd, false); assert.equal(r.bronOngewijzigd, false);
  assert.equal(r.uitslag.staat, 'GROEN', 'test zelf slaagde; bronbinding weigerde');
});

test('overgeslagen en ontbrekende verplichte tests zijn nooit groen', async t => {
  const f = await fixture(t, { proef:"require('node:test')('overgeslagen',{skip:true},()=>{});" });
  const r = await f.draai(); assert.equal(r.geslaagd, false); assert.equal(r.uitslag.staat, 'niet gemeten');
  const ontbreekt = await f.draai({ tests:['bestaat-niet.test.js'] });
  assert.equal(ontbreekt.geslaagd, false); assert.equal(ontbreekt.stand, 'GEBLOKKEERD');
  assert.equal(fs.existsSync(f.hostslot), false);
});

test('bestaande hostlease weigert een onafhankelijke parallelle SecurityOS-ronde', async t => {
  const f = await fixture(t);
  let vrij, gestart;
  const begin = new Promise(resolve => { gestart = resolve; }), einde = new Promise(resolve => { vrij = resolve; });
  const bezet = slots.metHost(f.root, async () => { gestart(); await einde; }, f);
  await begin;
  try { await assert.rejects(f.draai(), /andere lokale opdracht/); }
  finally { vrij(); await bezet; }
  assert.equal(bestaat(f, '.release/proef.marker'), false);
});

test('proceslaag erft geen externe databaseverbinding in de lokale proef', async t => {
  const namen = ['DATABASE_URL', 'PG_URL', 'REDIS_URL', 'RTG_STORE'];
  const oud = Object.fromEntries(namen.map(k => [k, process.env[k]]));
  for (const k of namen) process.env[k] = 'mag-niet-naar-de-proef';
  t.after(() => { for (const k of namen) if (oud[k] === undefined) delete process.env[k]; else process.env[k] = oud[k]; });
  const f = await fixture(t, { proef:"require('node:test')('omgeving',()=>{ for(const k of " + JSON.stringify(namen) + ") require('node:assert/strict').equal(process.env[k],undefined); });" });
  assert.equal((await f.draai()).geslaagd, true);
});

test('afgebroken test ruimt eigen kindgroep op vóór vrijgave van de lease', async t => {
  const klein = "process.on('SIGTERM',()=>{});setInterval(()=>{},1000);";
  const f = await fixture(t, { proef:"const c=require('node:child_process').spawn(process.execPath,['-e'," + JSON.stringify(klein) + "],{stdio:'ignore'});require('node:fs').writeFileSync('.release/kind.pid',String(c.pid));setInterval(()=>{},1000);" });
  const r = await f.draai({ timeoutMs:700 });
  assert.equal(r.geslaagd, false); assert.match(r.fout, /onderbroken|tijdsgrens/);
  const pid = Number(fs.readFileSync(path.join(f.root, '.release/kind.pid')));
  let leeft = false;
  try { process.kill(pid, 0); leeft = !require('../scripts/lib/procinfo').isZombie(pid); } catch (e) { assert.equal(e.code, 'ESRCH'); }
  assert.equal(leeft, false); assert.equal(fs.existsSync(f.hostslot), false);
});
