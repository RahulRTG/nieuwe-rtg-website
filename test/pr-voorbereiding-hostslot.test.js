'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawn, spawnSync } = require('node:child_process');

const motor = require.resolve('../scripts/lib/pr-voorbereiding');
function omgeving(t) {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-hostvoorbereiding-'));
  const afronden = [];
  t.after(async () => {
    for (const stop of afronden) await stop();
    fs.rmSync(map, { recursive: true, force: true });
  });
  const home = path.join(map, 'gebruiker');
  fs.mkdirSync(home);
  const env = { ...process.env, HOME: home, USERPROFILE: home };
  delete env.RTG_VOORBEREIDING_LEASE;
  function repo(naam, bron) {
    const root = path.join(map, naam);
    fs.mkdirSync(root);
    const git = args => execFileSync('git', args, { cwd: root, env, stdio: 'pipe' });
    git(['init', '-q']);
    git(['config', 'user.name', 'RTG test']);
    git(['config', 'user.email', 'test@example.invalid']);
    fs.writeFileSync(path.join(root, '.gitignore'), '.release/\n');
    fs.writeFileSync(path.join(root, 'controle.js'), bron);
    git(['add', '.']);
    git(['-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', 'commit', '-qm', 'fixture']);
    return root;
  }
  const code = (root, producent = false) => `const m=require(${JSON.stringify(motor)});
    m.uitvoeren(${JSON.stringify(root)}, {${producent ? "doel:'prestatiebewijs'" : "stappen:[{fase:'bron',id:'controle',script:'controle.js',args:[]}]"},
      timeoutMs:10000, meld:()=>{if(process.send)process.send({begonnen:true});}})
    .then(r=>console.log(JSON.stringify({stand:r.stand,hergebruikt:r.hergebruikt})))
    .catch(e=>{console.error(e.message);process.exitCode=2;})
    .finally(()=>{if(process.connected)process.disconnect();});`;
  const draai = (root, producent = false) => spawnSync(process.execPath, ['-e', code(root, producent)], {
    env: { ...env, ...(producent ? { CI: 'true', GITHUB_EVENT_NAME: 'workflow_dispatch',
      GITHUB_REPOSITORY: 'rtg/fixture', GITHUB_RUN_ID: '19', GITHUB_RUN_ATTEMPT: '1',
      GITHUB_WORKFLOW_REF: 'rtg/fixture/.github/workflows/ronde.yml@refs/heads/proef', GITHUB_WORKFLOW_SHA: 'a'.repeat(40) } : {}) },
    encoding: 'utf8', timeout: 15000 });
  async function houd(root) {
    const kind = spawn(process.execPath, ['-e', code(root)], { env, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
    let uitvoer = '', fouten = '';
    kind.stdout.on('data', b => { uitvoer += b; });
    kind.stderr.on('data', b => { fouten += b; });
    const einde = new Promise((resolve, reject) => {
      kind.once('error', reject);
      kind.once('close', status => resolve({ status, uitvoer, fouten }));
    });
    const stop = async () => {
      fs.mkdirSync(path.join(root, '.release'), { recursive: true });
      fs.writeFileSync(path.join(root, '.release', 'klaar'), 'klaar');
      return einde;
    };
    afronden.push(stop);
    await new Promise((resolve, reject) => {
      kind.once('message', resolve);
      kind.once('error', reject);
      kind.once('close', () => reject(new Error('voorbereiding startte niet: ' + fouten)));
    });
    return stop;
  }
  return { repo, draai, houd };
}
const wacht = 'const fs=require("node:fs"); const klaar=()=>fs.existsSync(".release/klaar");' +
  'const w=fs.watch(".release",()=>{if(klaar())w.close();});if(klaar())w.close();';
const meet = 'require("node:fs").writeFileSync(".release/uitgevoerd", "ja");';

test('aparte Git-repositories delen standaard één voorbereidingsslot op dezelfde host', async t => {
  const f = omgeving(t), eerste = f.repo('eerste', wacht), tweede = f.repo('tweede', meet);
  const stop = await f.houd(eerste);
  const bezet = f.draai(tweede);
  assert.equal(bezet.status, 2, 'een tweede checkout mag geen zware controles starten');
  assert.match(bezet.stderr, /voorbereiding actief of onderbroken/);
  assert.equal(fs.existsSync(path.join(tweede, '.release', 'uitgevoerd')), false);
  assert.equal(fs.existsSync(path.join(tweede, '.release', 'pr-voorbereiding', 'rapport.json')), false,
    'een bezette host is geen mislukte testronde');
  assert.equal((await stop()).status, 0);
  const vrij = f.draai(tweede);
  assert.equal(vrij.status, 0, vrij.stderr);
  assert.equal(JSON.parse(vrij.stdout).stand, 'VOORBEREID');
});

test('geverifieerd hergebruik blijft mogelijk terwijl een andere checkout meet', async t => {
  const f = omgeving(t), klaar = f.repo('klaar', meet), bezig = f.repo('bezig', wacht);
  assert.equal(f.draai(klaar).status, 0);
  const stop = await f.houd(bezig);
  const hergebruik = f.draai(klaar);
  assert.equal(hergebruik.status, 0, hergebruik.stderr);
  assert.equal(JSON.parse(hergebruik.stdout).hergebruikt, true);
  assert.equal((await stop()).status, 0);
});


test('het gesloten producentdoel krijgt geen tweede hostslot naast gewone voorbereiding', async t => {
  const f = omgeving(t), eerste = f.repo('actief', wacht), tweede = f.repo('producent', meet);
  const stop = await f.houd(eerste);
  const bezet = f.draai(tweede, true);
  assert.equal(bezet.status, 2);
  assert.match(bezet.stderr, /voorbereiding actief of onderbroken/);
  assert.equal(fs.existsSync(path.join(tweede, '.release/pr-voorbereiding/rapport.json')), false);
  assert.equal((await stop()).status, 0);
});
