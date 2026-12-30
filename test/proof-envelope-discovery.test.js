/* De taakinspectie behoudt exacte testpaden in referenties en Git-historie.
   Echte repositories onderscheiden geen treffers van mislukte bronlezing. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const P = require('../scripts/lib/proof-envelope');
function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-discovery-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const git = (...args) => cp.execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const write = (name, body) => { fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true }); fs.writeFileSync(path.join(root, name), body); };
  const commit = () => { git('add', '.'); git('commit', '-m', 'fixture'); return git('rev-parse', 'HEAD'); };
  git('init'); git('config', 'user.email', 'test@invalid'); git('config', 'user.name', 'test');
  write('README.md', 'synthetische repository'); commit();
  return { root, git, write, commit };
}
for (const name of ['test/gewoon.test.js', 'test/café.test.js', 'test/tab\tnaam.test.js', 'test/regel\nnaam.test.js', 'test/quote"naam.test.js', 'test/spatie naam.test.js']) {
  for (const direct of [true, false]) test(`${direct ? 'referentie' : 'historie'} bewaart ${JSON.stringify(name)}`, t => {
    const f = fixture(t);
    f.write('server/source.js', 'module.exports = 1;');
    f.write(name, direct ? '// server/source.js' : '// gelijktijdige regressietoets'); f.commit();
    const r = P.testsFor(f.root, ['server/source.js'], ['server/source.js']);
    assert.deepEqual(direct ? r.directlyReferenced : r.regressionHistory, [name], 'Git-testpaden moeten exact behouden blijven');
    assert.deepEqual(direct ? r.regressionHistory : r.directlyReferenced, []);
  });
}
test('bronpad met patroonhaken blijft letterlijk, geen andere geschiedenis', t => {
  const f = fixture(t);
  f.write('server/[ab].js', 'module.exports = 1;'); f.write('test/bedoeld.test.js', '// bedoeld'); f.commit();
  f.write('server/a.js', 'module.exports = 2;'); f.write('test/ander.test.js', '// ander'); f.commit();
  const r = P.testsFor(f.root, ['server/[ab].js'], ['server/[ab].js']);
  assert.deepEqual(r.regressionHistory, ['test/bedoeld.test.js']);
});
test('geen treffers is een geldige lege uitslag', t => {
  const f = fixture(t);
  const r = P.testsFor(f.root, ['server/niet-bestaand.js'], ['server/niet-bestaand.js']);
  assert.deepEqual(r, { directlyReferenced: [], regressionHistory: [], broadHistoryCommits: [] });
});
test('niet-repository mag geen lege veilige zoekuitslag opleveren', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-geen-repo-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  assert.throws(() => P.testsFor(root, ['server/source.js'], ['server/source.js']), /Git.*(pad|zoek|histor)/);
});
test('grote historische wijziging blijft expliciet begrensd', t => {
  const f = fixture(t);
  f.write('server/source.js', 'module.exports = 1;');
  for (let n = 0; n < 101; n++) f.write(`test/regel\n${n}.test.js`, '// fixture');
  const head = f.commit(), r = P.testsFor(f.root, ['server/source.js'], ['server/source.js']);
  assert.deepEqual(r.regressionHistory, []);
  assert.deepEqual(r.broadHistoryCommits, [head]);
});
function childProbe(f, patch, sources = ['server/source.js'], env = process.env) {
  const runner = `const cp=require('node:child_process'),original=cp.execFileSync;let shows=0;
cp.execFileSync=function(file,args,options){if(file==='git'&&args.includes('show'))shows++;${patch};return original.apply(this,arguments);};
const P=require(${JSON.stringify(require.resolve('../scripts/lib/proof-envelope'))});
try {const sources=JSON.parse(process.argv[2]);console.log(JSON.stringify({result:P.testsFor(process.argv[1],sources,sources),shows}));}
catch(e){console.log(JSON.stringify({error:e.message,shows}));}`;
  const out = cp.spawnSync(process.execPath, ['-e', runner, f.root, JSON.stringify(sources)], { encoding: 'utf8', env, timeout: 30000 });
  assert.equal(out.status, 0, out.stderr);
  return JSON.parse(out.stdout);
}
test('gemeenschappelijke historie wordt eenmaal gelezen zonder bewijsscope te verkleinen', t => {
  const f = fixture(t);
  f.write('server/source.js', '// eerste bron'); f.write('server/tweede.js', '// tweede bron');
  f.write('test/gedeeld.test.js', '// gelijktijdige toets'); f.commit();
  const r = childProbe(f, '', ['server/source.js', 'server/tweede.js']);
  assert.deepEqual(r.result.regressionHistory, ['test/gedeeld.test.js']);
  assert.equal(r.shows, 1, 'Dezelfde historische commit moet slechts eenmaal worden gelezen');
});
for (const [label, command, injected] of [
  ['zoekfout is geen lege treffer', 'grep', "throw Object.assign(new Error('leesfout'),{status:128,stdout:Buffer.alloc(0),stderr:Buffer.from('leesfout')})"],
  ['exit 1 met foutmelding is geen lege treffer', 'grep', "throw Object.assign(new Error('leesfout'),{status:1,stdout:Buffer.alloc(0),stderr:Buffer.from('leesfout')})"],
  ['ongeldige UTF-8 is geen bestandsnaam', 'grep', 'return Buffer.from([255,0])'],
  ['onvolledig padrecord wordt geweigerd', 'show', "return Buffer.from('test/afgebroken.test.js')"],
  ['mislukte historie wordt geweigerd', 'log', "throw Object.assign(new Error('leesfout'),{status:128})"],
  ['ongeldige historie wordt geweigerd', 'log', "return Buffer.from('geen-commit\\n')"]
]) test(label, t => {
  const f = fixture(t); f.write('server/source.js', '// bron'); f.commit();
  const r = childProbe(f, `if(file==='git'&&args.includes(${JSON.stringify(command)})){${injected};}`);
  assert.match(r.error || '', /Git.*(pad|histor)/, 'Onbekende zoekuitvoer mag geen groen contextsignaal worden');
});
test('vreemde Git-omgeving verandert de expliciete zoekrepository niet', t => {
  const f = fixture(t), vreemd = fixture(t);
  f.write('server/source.js', '// bron'); f.write('test/regel\nnaam.test.js', '// server/source.js'); f.commit();
  const r = childProbe(f, '', ['server/source.js'], { ...process.env, GIT_DIR: path.join(vreemd.root, '.git'), GIT_WORK_TREE: vreemd.root });
  assert.deepEqual(r.result.directlyReferenced, ['test/regel\nnaam.test.js']);
});
test('runtimezoeker bewaart de naam van een verwijzend scherm', t => {
  const f = fixture(t), source = 'public/shared/bron.js', screen = 'public/apps/regel\nnaam.html';
  f.write(source, '// bron'); f.write(screen, '<script src="/shared/bron.js"></script>'); f.commit();
  assert.deepEqual(P.runtimeReferences(f.root, [source]).files, [screen, source].sort());
});
test('meerregelig zoekpatroon wordt niet als meerdere onafhankelijke referenties behandeld', t => {
  const f = fixture(t), source = 'public/shared/een\ntwee.js';
  f.write(source, '// bron'); f.write('public/apps/onverwant.html', 'twee.js'); f.commit();
  assert.throws(() => P.runtimeReferences(f.root, [source]), /Meerregelig zoekpatroon/);
});
