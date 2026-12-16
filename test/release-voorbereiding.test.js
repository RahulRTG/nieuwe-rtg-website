'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { execFileSync, spawn } = require('node:child_process');
const proc = require('../scripts/lib/procinfo');
const gate = require.resolve('../scripts/release-gate');

function fixture(t, bronnen = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-release-bron-'));
  const kinderen = [];
  t.after(async () => {
    for (const kind of kinderen) {
      if (kind.proces.exitCode === null) kind.proces.kill('SIGTERM');
      await kind.einde;
    }
    fs.rmSync(root, { recursive: true, force: true });
  });
  const git = args => execFileSync('git', args, { cwd: root, stdio: 'pipe' });
  git(['init', '-q']);
  git(['config', 'user.name', 'RTG test']);
  git(['config', 'user.email', 'test@example.invalid']);
  const bestanden = { '.gitignore': '.release/\n', 'SUITE.json': '{"ronde":1}',
    'bron.txt': 'vast', 'bron.js': 'console.log("bron gecontroleerd")',
    'bouw.js': 'require("node:fs").writeFileSync(".release/bouw", "gedaan")',
    'duur.js': 'require("node:fs").writeFileSync(".release/duur", "gedaan")', ...bronnen };
  for (const [naam, tekst] of Object.entries(bestanden)) fs.writeFileSync(path.join(root, naam), tekst);
  git(['add', '.']);
  git(['-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', 'commit', '-qm', 'fixture']);
  fs.mkdirSync(path.join(root, '.release'));
  const hostslot = path.join(root, '.release/host.lock');
  function start(opties = {}) {
    const config = { root, hostslot, bronstappen: [{fase:'bron', id:'bron', script:'bron.js', args:[]}],
      stappen: [['Frontend bouwen', process.execPath, ['bouw.js']], ['Dure stap', process.execPath, ['duur.js']]],
      ...opties };
    const env = { ...process.env, RTG_AFBOUW_SLOT:path.join(root,'.release/afbouw.lock'),
      RTG_AFLOOP_PAD:path.join(root,'.release/afloop.json') };
    for (const k of ['RTG_VOORBEREIDING_LEASE','RTG_AFBOUW_RUN_ID','RTG_AFBOUW_SLOT_ACTIEF','NODE_TEST_CONTEXT']) delete env[k];
    const code = `require(${JSON.stringify(gate)}).hoofd([],${JSON.stringify(config)})
      .then(()=>console.log('KLAAR')).catch(e=>{console.error(e.message);process.exitCode=e.exitCode||1;});`;
    const proces = spawn(process.execPath, ['-e', code], { env, stdio:['ignore','pipe','pipe'] });
    let stdout = '', stderr = '';
    proces.stdout.on('data', b => { stdout += b; });
    proces.stderr.on('data', b => { stderr += b; });
    const einde = new Promise((resolve, reject) => {
      proces.once('error', reject);
      proces.once('close', (status, signal) => resolve({status,signal,stdout,stderr}));
    });
    const kind = { proces, einde }; kinderen.push(kind); return kind;
  }
  return { root, hostslot, start, pad:naam => path.join(root,'.release',naam) };
}
const lees = pad => JSON.parse(fs.readFileSync(pad));
async function wachtOp(pad) {
  const eind = Date.now() + 15000;
  while (!fs.existsSync(pad)) {
    if (Date.now() > eind) throw Error('Eigen fixture niet gestart: ' + pad);
    await new Promise(resolve => setTimeout(resolve, 20));
  }
}

for (const vuil of [false, true]) test('rode bron start geen bouw en bewaart oud bewijs; vuil=' + vuil, async t => {
  const f = fixture(t, { 'bron.js':vuil ? '' : 'process.exitCode=9' });
  for (const naam of ['release-gate-bewijs.json','release-bewijs.json']) fs.writeFileSync(f.pad(naam), '{"oud":true}');
  if (vuil) fs.writeFileSync(path.join(f.root,'bron.txt'),'anders');
  const r = await f.start().einde;
  assert.equal(r.status,1,r.stderr);
  assert.equal(fs.existsSync(f.pad('bouw')),false);
  assert.equal(fs.existsSync(f.pad('release-gate-bewijs.json')),false);
  const historie = f.pad('release-gate-historie');
  const ronde = path.join(historie, fs.readdirSync(historie)[0]);
  assert.deepEqual(lees(path.join(ronde,'release-gate-bewijs.json')), {oud:true});
  assert.deepEqual(lees(path.join(ronde,'release-bewijs.json')), {oud:true});
  assert.equal(fs.existsSync(f.hostslot),false);
});

test('volledige groene procesfixture behoudt gewijzigde SUITE en de exacte bronpoortbinding', async t => {
  const f = fixture(t);
  fs.writeFileSync(path.join(f.root,'SUITE.json'),'{"ronde":2}');
  const r = await f.start().einde;
  assert.equal(r.status,0,r.stderr);
  const gate = lees(f.pad('release-gate-bewijs.json'));
  const bron = lees(f.pad('pr-voorbereiding/bron-rapport.json'));
  assert.deepEqual(gate.kandidaat,bron.kandidaat);
  assert.equal(gate.voorbereiding.rapportHash,bron.rapportHash);
  assert.equal(gate.bron.commit,gate.kandidaat.commit);
  assert.match(gate.kandidaat.releaseBewijs['SUITE.json'],/^[a-f0-9]{64}$/);
  assert.equal(lees(path.join(f.root,'SUITE.json')).ronde,2);
  assert.equal(lees(f.pad('afloop.json')).stand,'PASSED');
  assert.equal(fs.existsSync(f.pad('duur')),true);
  assert.equal(fs.existsSync(f.hostslot),false);
});

test('een gewijzigde bouwstempel stopt vóór dure proeven en vóór groen bewijs', async t => {
  const f = fixture(t, { 'bouw.js':'require("node:fs").writeFileSync("bron.txt","gewijzigde bouw")' });
  const r = await f.start().einde;
  assert.equal(r.status,1,r.stderr);
  assert.equal(fs.existsSync(f.pad('duur')),false);
  assert.equal(fs.existsSync(f.pad('release-gate-bewijs.json')),false);
  assert.equal(lees(f.pad('afloop.json')).stand,'FAILED');
});

test('tijdoverschrijding blijft rood als het kind vrijwillig nul teruggeeft', async t => {
  const f = fixture(t, { 'bouw.js':"process.on('SIGTERM',()=>process.exit(0));setInterval(()=>{},1000);" });
  const r = await f.start({timeoutMs:300}).einde;
  assert.equal(r.status,1,r.stderr);
  assert.match(r.stderr,/tijdsgrens/);
  assert.equal(fs.existsSync(f.pad('duur')),false);
  assert.equal(fs.existsSync(f.pad('release-gate-bewijs.json')),false);
  assert.equal(fs.existsSync(f.hostslot),false);
});

test('tweede checkout wacht op de host; SIGTERM ruimt ook een weigerend kleinkind op', async t => {
  const klein = "process.on('SIGTERM',()=>{});require('node:fs').writeFileSync('.release/klein.pid',String(process.pid));setInterval(()=>{},1000);";
  const f = fixture(t, { 'bouw.js':`require('node:child_process').spawn(process.execPath,['-e',${JSON.stringify(klein)}],{stdio:'ignore'});setInterval(()=>{},1000);` });
  const eerste = f.start(); await wachtOp(f.pad('klein.pid'));
  const pid = Number(fs.readFileSync(f.pad('klein.pid')));
  const tweede = fixture(t), r = await tweede.start({hostslot:f.hostslot}).einde;
  assert.equal(r.status,1,r.stderr);
  assert.match(r.stderr,/voorbereiding actief of onderbroken/);
  assert.equal(fs.existsSync(tweede.pad('bouw')),false);
  eerste.proces.kill('SIGTERM');
  const einde = await eerste.einde;
  assert.equal(einde.status,1,einde.stderr);
  let levend = false;
  try { process.kill(pid,0); levend = !proc.isZombie(pid); } catch (e) { assert.equal(e.code,'ESRCH'); }
  assert.equal(levend,false);
  assert.equal(fs.existsSync(f.hostslot),false);
  assert.equal(fs.existsSync(f.pad('release-gate-bewijs.json')),false);
  assert.equal(lees(f.pad('afloop.json')).stand,'FAILED');
});
