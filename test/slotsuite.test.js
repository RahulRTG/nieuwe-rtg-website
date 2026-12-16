'use strict';
// De echte CLI-ingangen, met alleen tijdelijke scripts in plaats van Docker,
// browsers of een brede suite. Bronpoort en hostslot blijven waarneembaar.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-lokale-ingangen-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const schrijf = (rel, tekst) => { const p = path.join(root, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, tekst); };
  const kopie = rel => schrijf(rel, fs.readFileSync(path.join(__dirname, '..', rel)));
  for (const naam of ['pr-ready', 'ci-lokaal', 'slotsuite', 'kwalificatie']) kopie('scripts/' + naam + '.js');
  kopie('scripts/lib/werkstroom.js');
  schrijf('scripts/lib/kwalificatie.js', 'module.exports={};');
  schrijf('scripts/lib/voorbereidingsslot.js', 'module.exports=require(' + JSON.stringify(require.resolve('../scripts/lib/voorbereidingsslot')) + ');');
  schrijf('scripts/lib/pr-voorbereiding.js', `const fs=require('node:fs');const path=require('node:path');
    const slots=require('./voorbereidingsslot');
    function bronpoort(root){fs.appendFileSync(path.join(root,'.events'),'bron\\n');
      if(!fs.existsSync(slots.hostpad()))throw new Error('hostslot ontbreekt');
      if(process.env.FIXTURE_ROOD==='1')throw new Error('rode bronfixture');
      return {kandidaat:{},stand:'VOORBEREID',stappen:[],rapportPad:'fixture'};}
    module.exports={STAPPEN:[],bronpoort,uitvoeren:bronpoort,alGecontroleerd:()=>false,
      zelfde:root=>{if(fs.existsSync(path.join(root,'.mutatie')))throw new Error('kandidaat veranderde');}};`);
  schrijf('scripts/plan.js', "module.exports={plan:()=>({toetsen:[{toets:'test/fixture.test.js',geraakt:1}],impact:{volledig:true},baan:'fixture',besluit:{code:'gericht'}})};");
  const stap = `const fs=require('node:fs');const s=require('./lib/voorbereidingsslot');
    if(!fs.existsSync(s.hostpad()))throw new Error('hostslot ontbreekt');fs.appendFileSync('.events','zwaar\\n');`;
  for (const naam of ['test-runner', 'toetsroutes', 'fixture', 'browserinstall', 'e2e']) schrijf('scripts/' + naam + '.js', stap);
  schrijf('scripts/build.js', stap + "fs.writeFileSync('public/dist/fixture.js','gewijzigd');");
  schrijf('public/dist/fixture.js', 'origineel');
  schrijf('.github/workflows/fixture.yml', 'on:\n  pull_request:\njobs:\n  controle:\n    steps:\n      - run: node scripts/fixture.js\n');
  schrijf('package.json', JSON.stringify({ scripts: {} }));
  schrijf('.gitignore', '.events\n.mutatie\n.cilokaal\ngebruiker/\n');
  const env = { ...process.env, HOME: path.join(root, 'gebruiker'), USERPROFILE: path.join(root, 'gebruiker') };
  delete env.RTG_VOORBEREIDING_LEASE;
  fs.mkdirSync(env.HOME);
  const git = args => execFileSync('git', args, { cwd: root, stdio: 'pipe', env });
  git(['init', '-q']); git(['config', 'user.name', 'Fixture']); git(['config', 'user.email', 'fixture@example.invalid']);
  git(['add', '.']); git(['-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', 'commit', '-qm', 'fixture']);
  return { root, schrijf, commit: () => { git(['add', '.']); git(['-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', 'commit', '-qm', 'fixturewijziging']); }, draai: (naam, args, extra = {}) => spawnSync(process.execPath,
    ['scripts/' + naam + '.js', ...args], { cwd: root, env: { ...env, ...extra }, encoding: 'utf8', timeout: 10000 }),
  events: () => fs.existsSync(path.join(root, '.events')) ? fs.readFileSync(path.join(root, '.events'), 'utf8').trim().split('\n') : [] };
}

for (const [naam, args] of [['pr-ready', []], ['ci-lokaal', ['--snel', '--alleen=fixture']],
  ['slotsuite', ['--snel', '--alleen=tests']], ['kwalificatie', ['--lokaal']]]) {
  test(naam + ': rode bronpoort blokkeert de uitvoerende ingang, ook bij selectie', t => {
    const f = fixture(t), uit = f.draai(naam, args, { FIXTURE_ROOD: '1' });
    assert.equal(uit.status, 1, uit.stderr);
    assert.match(uit.stderr, /rode bronfixture/);
    assert.deepEqual(f.events(), ['bron']);
  });
}

for (const [naam, args] of [['pr-ready', []], ['ci-lokaal', ['--snel', '--alleen=fixture']], ['slotsuite', ['--snel', '--alleen=tests']]]) {
  test(naam + ': bronpoort gaat vooraf en het hostslot blijft tijdens uitvoering staan', t => {
    const f = fixture(t), uit = f.draai(naam, args);
    assert.equal(uit.status, 0, uit.stderr + uit.stdout);
    assert.equal(f.events()[0], 'bron');
    assert.ok(f.events().includes('zwaar'));
  });
}

test('Slotsuite stopt na bouwdrift voordat de tests beginnen', t => {
  const f = fixture(t), uit = f.draai('slotsuite', ['--snel', '--alleen=bouw,tests']);
  assert.equal(uit.status, 1, uit.stderr + uit.stdout);
  assert.deepEqual(f.events(), ['bron', 'zwaar']);
  assert.match(uit.stdout, /bouwsel veranderde/);
});

for (const args of [['--lijst'], ['--json'], ['--controle']]) {
  test('ci-lokaal ' + args[0] + ' plant zonder uitvoerende bronpoort', t => {
    const f = fixture(t), uit = f.draai('ci-lokaal', args, { FIXTURE_ROOD: '1' });
    assert.equal(uit.status, 0, uit.stderr + uit.stdout);
    assert.deepEqual(f.events(), []);
  });
}

for (const [naam, args, script] of [['pr-ready', [], 'test-runner'],
  ['ci-lokaal', ['--alleen=fixture'], 'fixture'], ['slotsuite', ['--alleen=tests'], 'test-runner']]) {
  test(naam + ': bronmutatie door een stap stopt het vervolg', t => {
    const f = fixture(t);
    f.schrijf('scripts/' + script + '.js', "const fs=require('node:fs');fs.appendFileSync('.events','zwaar\\n');fs.writeFileSync('.mutatie','ja');");
    f.commit();
    const uit = f.draai(naam, args);
    assert.equal(uit.status, 1, uit.stderr + uit.stdout);
    assert.match(uit.stderr, /kandidaat veranderde/);
    assert.deepEqual(f.events(), ['bron', 'zwaar']);
  });
}

test('kwalificatie controleert de bron ook na de laatste uitvoerende stap', t => {
  const f = fixture(t);
  f.schrijf('.github/workflows/release-image.yml', 'on:\n  workflow_dispatch:\njobs:\n  image:\n    steps:\n      - run: docker build .\n      - run: node scripts/kwalificatie.js --controle --fase=na\n');
  f.schrijf('bin/docker', '#!' + process.execPath + '\n' + `
    const fs=require('node:fs');
    if(process.argv[2]==='build') {
      fs.appendFileSync(${JSON.stringify(path.join(f.root, '.events'))},'zwaar\\n');
      fs.writeFileSync(${JSON.stringify(path.join(f.root, '.mutatie'))},'ja');
    } else if(process.argv[2]==='image') { console.error('No such image: fixture');process.exitCode=1; }
    else console.log('fixture');
  `);
  fs.chmodSync(path.join(f.root, 'bin/docker'), 0o700);
  f.commit();
  const uit = f.draai('kwalificatie', ['--lokaal'], { PATH: path.join(f.root, 'bin') + path.delimiter + process.env.PATH });
  assert.equal(uit.status, 1, uit.stderr + uit.stdout);
  assert.match(uit.stderr, /kandidaat veranderde/);
  assert.deepEqual(f.events(), ['bron', 'zwaar']);
});
