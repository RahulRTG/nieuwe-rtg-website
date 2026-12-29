'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const C = require('../scripts/lib/proof-envelope-cure');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-cure-review-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const git = (...args) => cp.execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  git('init'); git('config', 'user.email', 'fixture@example.invalid'); git('config', 'user.name', 'Fixture');
  const name = 'bron café\nregel.js';
  fs.writeFileSync(path.join(root, name), 'module.exports = 1;\n');
  git('add', '--', name); git('commit', '-m', 'basis');
  const head = git('rev-parse', 'HEAD');
  const options = { root, head, taskId: 'fixture-task', allowedFiles: [name] };
  const review = {
    version: 1, taskId: options.taskId, baseCommit: head, scope: [name],
    sources: [{ path: name, blob: git('rev-parse', head + ':' + name) }],
    assessments: Object.fromEntries(C.KINDS.map(kind => [kind, {
      decision: 'deferred', finding: 'De voorbeeldmodule bevat één export.',
      rationale: 'Semantische gelijkwaardigheid is niet aangetoond.',
      validationPlan: 'Contract en afnemers onderzoeken vóór enige wijziging.', sources: [name]
    }]))
  };
  return { root, git, head, name, options, review };
}

test('drie afzonderlijke beoordelingen behouden speciale bestandsidentiteiten', t => {
  const { options, review } = fixture(t);
  assert.deepEqual(C.validateReview(review, options), []);
  for (const decision of ['planned', 'none', 'deferred']) {
    review.assessments.debtReduction.decision = decision;
    assert.deepEqual(C.validateReview(review, options), []);
  }
});

test('ontbrekende, lege, verkeerde of administratief groene beoordelingen stoppen', t => {
  const { options, review } = fixture(t);
  const variants = [null, [], {}, { ...review, version: 2 }, { ...review, taskId: 'andere-taak' },
    { ...review, scope: [] }, { ...review, scope: [...review.scope, ...review.scope] },
    { ...review, sources: [] }, { ...review, sources: [...review.sources, ...review.sources] }];
  for (const kind of C.KINDS) {
    for (const change of [null, { decision: 'proven' }, { rationale: '' }, { finding: ' ' },
      { validationPlan: '' }, { sources: [] }, { sources: ['onbekend.js'] }]) {
      const copy = structuredClone(review);
      copy.assessments[kind] = change === null ? null : { ...copy.assessments[kind], ...change };
      variants.push(copy);
    }
  }
  for (const invalid of variants) assert.ok(C.validateReview(invalid, options).length > 0);
});

test('bronverval, gewijzigde scope en vervalste blob worden afgewezen', t => {
  const f = fixture(t);
  const bad = structuredClone(f.review);
  bad.sources[0].blob = '0'.repeat(40);
  assert.ok(C.validateReview(bad, f.options).includes('cure.source-stale:' + f.name));
  fs.writeFileSync(path.join(f.root, f.name), 'module.exports = 2;\n');
  f.git('commit', '-am', 'gewijzigd');
  const next = { ...f.options, head: f.git('rev-parse', 'HEAD') };
  assert.ok(C.validateReview(f.review, next).includes('cure.stale-base'));
  assert.ok(C.validateReview(f.review, next).includes('cure.source-stale:' + f.name));
  assert.ok(C.validateReview(f.review, { ...f.options, allowedFiles: ['anders.js'] }).includes('cure.scope'));
});

test('scope mag geen bestaand bestand zonder inspectie bevatten', t => {
  const f = fixture(t);
  fs.writeFileSync(path.join(f.root, 'tweede.js'), 'module.exports = 2;');
  f.git('add', 'tweede.js'); f.git('commit', '-m', 'tweede');
  f.options.head = f.git('rev-parse', 'HEAD'); f.review.baseCommit = f.options.head;
  f.options.allowedFiles.push('tweede.js'); f.review.scope.push('tweede.js');
  assert.ok(C.validateReview(f.review, f.options).includes('cure.scope-uninspected:tweede.js'));
});

test('onbekende bron, padontsnapping, Git-pathspec en symlink zijn geen bronbewijs', t => {
  const f = fixture(t);
  for (const name of ['../buiten', '/tmp/buiten', 'a/../b', 'a\\b', 'onbekend', ':(glob)*', ''])
    assert.equal(C.sourceBlob(f.root, f.head, name), null);
  fs.symlinkSync(f.name, path.join(f.root, 'link.js'));
  f.git('add', 'link.js'); f.git('commit', '-m', 'link');
  assert.equal(C.sourceBlob(f.root, f.git('rev-parse', 'HEAD'), 'link.js'), null);
  assert.equal(C.sourceBlob(f.root, '--output=onveilig', f.name), null);
});

test('reviewbestand moet begrensde JSON binnen de repository zijn', t => {
  const f = fixture(t);
  const target = path.join(f.root, 'review.json');
  fs.writeFileSync(target, JSON.stringify(f.review));
  assert.deepEqual(C.readReview(f.root, 'review.json'), f.review);
  fs.writeFileSync(target, '{');
  assert.throws(() => C.readReview(f.root, 'review.json'));
  fs.writeFileSync(target, ' '.repeat(256 * 1024 + 1));
  assert.throws(() => C.readReview(f.root, 'review.json'));
  assert.throws(() => C.readReview(f.root, '.'));
  fs.symlinkSync(os.tmpdir(), path.join(f.root, 'outside'));
  assert.throws(() => C.readReview(f.root, 'outside'));
});

test('inspectiebudget begrenst grote scope en bronlijsten', t => {
  const f = fixture(t);
  assert.deepEqual(C.validateReview({ ...f.review, scope: Array(201).fill(f.name) }, f.options), ['cure.scope-too-large']);
  assert.deepEqual(C.validateReview({ ...f.review, sources: Array(201).fill(f.review.sources[0]) }, f.options), ['cure.sources-too-large']);
});

test('broninspectie gebruikt de expliciete repository onder een geerfde Git-omgeving', t => {
  const f = fixture(t), foreign = fixture(t);
  fs.writeFileSync(path.join(f.root, f.name), 'module.exports = 37;\n');
  f.git('commit', '-am', 'unieke inspectie');
  f.options.head = f.git('rev-parse', 'HEAD'); f.review.baseCommit = f.options.head;
  f.review.sources[0].blob = f.git('rev-parse', f.options.head + ':' + f.name);
  const runner = `const C=require(${JSON.stringify(require.resolve('../scripts/lib/proof-envelope-cure'))});
const f=JSON.parse(process.argv[1]);console.log(JSON.stringify(C.validateReview(f.review,f.options)));`;
  const out = cp.spawnSync(process.execPath, ['-e', runner, JSON.stringify(f)], {
    cwd: foreign.root, encoding: 'utf8', timeout: 30000,
    env: { ...process.env, GIT_DIR: path.join(foreign.root, '.git'), GIT_WORK_TREE: foreign.root }
  });
  assert.equal(out.status, 0);
  assert.deepEqual(JSON.parse(out.stdout), [], 'Broninspectie moet de expliciete repository gebruiken');
});
