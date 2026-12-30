'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const M = require('../scripts/mutationproof-model'), runner = require('../scripts/mutationproof');
const { temp, fixture } = require('./mutationproof-fixture');

function padFixture(t) {
  const root = temp(t), cp = require('node:child_process');
  const git = (...args) => cp.execFileSync('git', args, { cwd: root, stdio: 'pipe' });
  const schrijf = (p, inhoud = 'voor\n') => fs.writeFileSync(path.join(root, p), inhoud);
  git('init', '--quiet'); git('config', 'user.name', 'Fixture'); git('config', 'user.email', 'fixture@invalid');
  schrijf('MUTATIES.json', '{}\n');
  const commit = () => { git('add', '--all'); git('commit', '--quiet', '-m', 'padfixture'); };
  return { root, git, schrijf, commit };
}
const bijzonderePaden = ['regel\nbreuk.js', 'tab\tnaam.js', 'quote"naam.js',
  '漢字.js', ' voor.js', 'na.js ', '[pad]*.js', 'gewoon.js'];
for (const quotePath of ['true', 'false']) {
  for (const status of ['werkboom', 'index', 'ongevolgd']) test(`mutatiebron bewaart exacte paden: ${status}, quotePath=${quotePath}`, t => {
    const f = padFixture(t), C = require('../scripts/mutationproof-capture');
    f.git('config', 'core.quotePath', quotePath);
    if (status !== 'ongevolgd') for (const p of bijzonderePaden) f.schrijf(p);
    f.commit();
    for (const p of bijzonderePaden) f.schrijf(p, 'na\n');
    f.schrijf('MUTATIES.json', '{"toetsen":{}}\n');
    if (status === 'index') f.git('add', '--all');
    assert.deepEqual(C.changes(f.root), bijzonderePaden.slice().sort().map(p => ({ path: p, sha256: M.hash('na\n') })),
      'Mutatiebewijs moet de exacte Git-padidentiteit behouden');
  });
}
test('mutatiebron houdt beide kanten van hernoeming en verwijdering zichtbaar', t => {
  const f = padFixture(t), C = require('../scripts/mutationproof-capture');
  f.schrijf('oud\n.js'); f.schrijf('weg\t.js'); f.commit();
  fs.renameSync(path.join(f.root, 'oud\n.js'), path.join(f.root, 'nieuw\t.js'));
  fs.rmSync(path.join(f.root, 'weg\t.js')); f.git('add', '--all');
  assert.deepEqual(C.changes(f.root), [
    { path: 'nieuw\t.js', sha256: M.hash('voor\n') }, { path: 'oud\n.js', sha256: null }, { path: 'weg\t.js', sha256: null }
  ], 'Een verdwenen mutatiebron mag niet uit het bewijs verdwijnen');
});
test('mutatiebron blijft leeg bij ongewijzigde code en uitsluitend een registerwijziging', t => {
  const f = padFixture(t), C = require('../scripts/mutationproof-capture');
  f.schrijf('ongewijzigd.js'); f.commit();
  assert.deepEqual(C.changes(f.root), []);
  f.schrijf('MUTATIES.json', '{"toetsen":{}}\n');
  assert.deepEqual(C.changes(f.root), []);
});
test('mutatiebron weigert een symlink en een ontbrekende Git-bron', t => {
  const f = padFixture(t), C = require('../scripts/mutationproof-capture');
  f.schrijf('doel.js'); f.commit(); fs.symlinkSync('doel.js', path.join(f.root, 'alias.js'));
  assert.throws(() => C.changes(f.root), /Symlink/);
  assert.throws(() => C.changes(temp(t)));
});
test('mutatiebron weigert onvertaalbare Git-padbytes', t => {
  const cp = require('node:child_process'), C = require('../scripts/mutationproof-capture');
  const f = padFixture(t); f.commit();
  const nativeExec = cp.execFileSync;
  try {
    cp.execFileSync = () => Buffer.from([0xff]);
    assert.throws(() => C.changes(f.root), /encoded data|UTF-8/i);
  } finally { cp.execFileSync = nativeExec; }
});
test('restoration retains raw motor output but reinstates exact candidate register bytes', t => {
  const C = require('../scripts/mutationproof-capture'), dir = temp(t);
  const source = path.join(dir, 'source'), clone = path.join(dir, 'clone'), out = path.join(dir, 'out');
  for (const d of [source, clone, out]) fs.mkdirSync(d);
  const original = '{"toetsen":{}}\n', result = '{"toetsen":{"example.test.js":{"staat":"gezakt"}}}\n';
  fs.writeFileSync(path.join(source, 'MUTATIES.json'), original); fs.writeFileSync(path.join(clone, 'MUTATIES.json'), original);
  const git = args => require('node:child_process').execFileSync('git', args, { cwd: clone, stdio: 'pipe' });
  git(['init', '--quiet']); git(['add', 'MUTATIES.json']);
  git(['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '--quiet', '-m', 'frozen candidate']);
  fs.writeFileSync(path.join(clone, 'MUTATIES.json'), result);
  assert.equal(C.registerMatches(clone, M.hash(original)), false);
  assert.throws(() => C.restoreRegister(clone, source, out, M.hash('wrong candidate')), /changed/);
  C.restoreRegister(clone, source, out, M.hash(original));
  assert.equal(C.registerMatches(clone, M.hash(original)), true);
  assert.equal(fs.readFileSync(path.join(out, 'motor-register.json'), 'utf8'), result);
  assert.equal(fs.readFileSync(path.join(source, 'MUTATIES.json'), 'utf8'), original);
  const altered = original + ' ';
  fs.writeFileSync(path.join(source, 'MUTATIES.json'), altered);
  assert.throws(() => C.restoreRegister(clone, source, out, M.hash(altered)), /does not contain/);
  assert.equal(fs.readFileSync(path.join(clone, 'MUTATIES.json'), 'utf8'), original);
  fs.appendFileSync(path.join(clone, 'MUTATIES.json'), 'modified by restoration test');
  assert.equal(C.registerMatches(clone, M.hash(original)), false);
});
test('capture keeps raw calls and allocates a different disposable PG database for each phase', t => {
  const vm = require('node:vm'), { dir, evidence, original } = fixture(t), out = path.join(dir, 'capture'); fs.mkdirSync(out);
  fs.mkdirSync(path.join(dir, 'test'));
  const commit = 'a'.repeat(40), fixtureFile = path.join(dir, 'test/fixture.test.js'), commands = [];
  fs.copyFileSync(path.join(dir, 'fixture.test.js'), fixtureFile);
  const child = { spawnSync(cmd, args, options) {
    commands.push({ cmd, args, env: options?.env });
    if (args.includes('--test')) {
      const c = evidence.calls[fs.readFileSync(path.join(dir, 'subject.js'), 'utf8') === original ? 0 : 1];
      return { status: c.status, signal: null, stdout: fs.readFileSync(path.join(dir, c.stdout), 'utf8'), stderr: '' };
    }
    let stdout = '';
    if (cmd === 'git' && args[0] === 'rev-parse') stdout = commit;
    if (cmd === 'git' && args[0] === 'diff' && fs.readFileSync(path.join(dir, 'subject.js'), 'utf8') !== original) stdout = 'subject.js';
    if (cmd === 'git' && args[0] === 'show') stdout = Buffer.from(original);
    return { status: 0, stdout, stderr: '' };
  }, execFileSync(cmd, args) {
    assert.equal(cmd, 'git');
    assert.ok(args.includes('-z'), 'De gedeelde lezer moet nulgescheiden paden opvragen');
    if (args.includes('diff')) return Buffer.from(fs.readFileSync(path.join(dir, 'subject.js'), 'utf8') !== original ? 'M\0subject.js\0' : '');
    assert.ok(args.includes('ls-files'));
    return Buffer.alloc(0);
  } };
  const basisContext = { module: { exports: {} }, process, TextDecoder,
    require(id) { return id === 'child_process' ? child : require(id); } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../scripts/lib/basis.js'), 'utf8'), basisContext);
  const context = { module: { exports: {} }, process: { env: {}, argv: [] },
    require(id) { if (id === 'node:child_process') return child; if (id === './mutationproof-model') return M;
      if (id === './lib/basis') return basisContext.module.exports; return require(id); } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../scripts/mutationproof-capture.js'), 'utf8'), context);
  const config = { root: dir, output: out, name: 'fixture.test.js', pg: true, commit, testSha256: M.hash(fs.readFileSync(fixtureFile)) };
  let undo = context.module.exports.install(config);
  const run = () => child.spawnSync(process.execPath, ['--test', fixtureFile], { cwd: dir, env: {} });
  run(); fs.writeFileSync(path.join(dir, 'subject.js'), 'module.exports=false;\n'); run(); undo();
  fs.writeFileSync(path.join(dir, 'subject.js'), original);
  undo = context.module.exports.install({ ...config, phase: 'restored' }); run(); undo();
  const calls = fs.readFileSync(path.join(out, 'calls.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
  assert.deepEqual(calls.map(c => c.phase), ['baseline', 'mutant', 'restored']);
  assert.deepEqual(calls.map(c => c.database), ['mutation_1', 'mutation_2', 'mutation_3']);
  assert.equal(commands.filter(c => c.cmd.endsWith('/dropdb')).length, 3);
  assert.equal(commands.filter(c => c.cmd === 'redis-cli').length, 3);
  assert.equal(calls[1].sources[0].originalSha256, M.hash(original));
  assert.equal(M.verdict({ calls, sourceRestored: true, motorExit: 0, sideEffects: [], motorRecord: { staat: 'gezakt' } }, out).measured, true);
  // No PostgreSQL or Redis process is started by this fixture; only their
  // argument boundary is exercised. The actual integration belongs to CI.
});
