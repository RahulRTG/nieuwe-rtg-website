'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const C = require('../scripts/lib/proof-envelope-candidate');
const Review = require('../scripts/lib/proof-envelope-cure');
const cli = require('../scripts/lib/codearchitect-preflight-cli');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-cure-candidate-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const git = (...args) => cp.execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: 'pipe' }).trim();
  git('init', '-q'); git('config', 'user.email', 'test@example.invalid'); git('config', 'user.name', 'Fixture');
  const write = (name, value) => { fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true }); fs.writeFileSync(path.join(root, name), value); };
  const commit = () => { git('add', '.'); git('commit', '-qm', 'fixture'); return git('rev-parse', 'HEAD'); };
  write('bron café\n.js', 'voor'); write('oud.js', 'oud');
  const base = commit(); git('update-ref', 'refs/remotes/origin/main', base);
  write('bron café\n.js', 'na'); fs.unlinkSync(path.join(root, 'oud.js')); write('nieuw.js', 'nieuw');
  let head = commit();
  const { changes } = C.candidateChanges(root, base, head);
  const report = { format: C.FORMAT, baseCommit: base, changes, tasks: [{
    version: 1, taskId: 'fixture-task', baseCommit: base, scope: changes.map(row => row.path),
    sources: ['bron café\n.js', 'oud.js'].map(name => ({ path: name, blob: Review.sourceBlob(root, base, name) })),
    assessments: Object.fromEntries(Review.KINDS.map(kind => [kind, { decision: 'planned', finding: 'Fixture-wijziging.',
      rationale: 'Onderzoek het contract.', validationPlan: 'Voer de contractproef uit.', sources: ['bron café\n.js'] }])),
    results: Object.fromEntries(Review.KINDS.map(kind => [kind, { outcome: 'deferred', summary: 'Nog geen verbetering bewezen.',
      remaining: 'Onafhankelijke beoordeling blijft nodig.', verification: 'Alleen de bronbinding wordt hier getoetst.',
      sources: [{ path: 'nieuw.js', blob: Review.sourceBlob(root, head, 'nieuw.js') }] }]))
  }] };
  const save = () => { write(C.REPORT, JSON.stringify(report)); head = commit(); return head; };
  save();
  return { root, git, write, commit, base, report, save, validate: () => C.validateCandidate(root, base, git('rev-parse', 'HEAD')) };
}

test('kandidaatpoort bindt toegevoegde, gewijzigde en verwijderde paden zonder zelfhashlus', t => {
  const f = fixture(t);
  assert.equal(f.validate().valid, true);
  assert.equal(f.validate().changedFiles, 3);
  assert.equal(cli.verifyCandidate({ root: f.root, base: f.base, log: () => {} }), 0);
  assert.equal(C.basis(f.root), f.base);
  const merge = f.git('rev-parse', 'HEAD');
  f.git('update-ref', 'refs/remotes/origin/main', merge);
  assert.equal(C.basis(f.root), f.git('rev-parse', 'HEAD^1'));
});

test('ontbrekend rapport faalt en een ongecommitte vervanging telt niet', t => {
  const f = fixture(t);
  fs.unlinkSync(path.join(f.root, C.REPORT)); f.commit();
  f.write(C.REPORT, JSON.stringify(f.report));
  assert.throws(f.validate, /mist/);
  assert.equal(cli.verifyCandidate({ root: f.root, base: f.base, log: () => {} }), 2);
});

test('basis en inhoud mogen niet achteraf worden omgebonden', t => {
  const f = fixture(t);
  f.report.baseCommit = '0'.repeat(40); f.save();
  assert.ok(f.validate().errors.includes('candidate.base'));
  f.report.baseCommit = f.base;
  f.report.changes[0].after.sha = '0'.repeat(40); f.save();
  assert.ok(f.validate().errors.includes('candidate.changes'));
  assert.throws(() => C.candidateChanges(f.root, f.base, f.base), /verschillende/);
  assert.throws(() => C.basis(f.root, '--output=onveilig'), /SHA/);
});

test('schuld verplaatsen of een extra bestand toevoegen maakt het rapport ongeldig', t => {
  const f = fixture(t);
  f.write('verplaatst.js', 'na'); f.commit();
  const r = f.validate();
  assert.ok(r.errors.includes('candidate.changes'));
  assert.ok(r.errors.includes('candidate.uninspected:verplaatst.js'));
});

test('weggelaten scope en dubbele taakidentiteiten worden niet aanvaard', t => {
  const f = fixture(t);
  f.report.tasks[0].scope.pop(); f.report.tasks.push(structuredClone(f.report.tasks[0])); f.save();
  const r = f.validate();
  assert.ok(r.errors.includes('candidate.task'));
  assert.ok(r.errors.some(e => e.startsWith('candidate.uninspected:')));
});

for (const kind of Review.KINDS) {
  test('een ontbrekende eindbeoordeling blokkeert: ' + kind, t => {
    const f = fixture(t); delete f.report.tasks[0].results[kind]; f.save();
    assert.ok(f.validate().errors.includes('candidate.result:fixture-task:' + kind));
  });
}

test('een aangepast eindbewijs of het rapport zelf kan geen bewijsbron zijn', t => {
  const f = fixture(t);
  f.report.tasks[0].results.consolidation.sources[0].blob = '0'.repeat(40); f.save();
  assert.ok(f.validate().errors.includes('candidate.result-source:fixture-task:consolidation'));
  f.report.tasks[0].results.consolidation.sources[0].path = C.REPORT; f.save();
  assert.ok(f.validate().errors.includes('candidate.result-source:fixture-task:consolidation'));
});

test('onbekende JSON, rapportversie, symlink en niet-ancestor falen gesloten', t => {
  const f = fixture(t);
  f.write(C.REPORT, '{'); f.commit(); assert.throws(f.validate);
  f.report.format = 'zelf-goedgekeurd'; f.save(); assert.throws(f.validate, /formaat/);
  assert.throws(() => C.validateCandidate(f.root, f.git('rev-parse', 'HEAD'), f.base));
  fs.symlinkSync('nieuw.js', path.join(f.root, 'link')); f.commit();
  assert.throws(f.validate, /niet-reguliere/);
});

test('een hernoeming blijft als twee te inspecteren kanten zichtbaar', t => {
  const f = fixture(t);
  fs.renameSync(path.join(f.root, 'nieuw.js'), path.join(f.root, 'hernoemd.js')); f.commit();
  assert.ok(f.validate().errors.includes('candidate.changes'));
  assert.ok(f.validate().errors.includes('candidate.uninspected:hernoemd.js'));
});

test('de bestaande lokale en CI-voorbereiding verplicht de kandidaatcontrole', () => {
  const { STAPPEN } = require('../scripts/lib/pr-voorbereiding');
  assert.deepEqual(STAPPEN[0], { id: 'cure-inspectie', script: 'scripts/codearchitect.js', args: ['verify-candidate'] });
  const workflow = fs.readFileSync(path.join(__dirname, '../.github/workflows/ci.yml'), 'utf8');
  assert.match(workflow, /RTG_CURE_BASIS:.*github\.event\.pull_request\.base\.sha.*github\.event\.before/);
  const { beleidsbestand } = require('../scripts/lib/ci-beleidsgrens');
  assert.equal(beleidsbestand(C.REPORT), false, 'inspectiegegevens zijn onbevoegde invoer');
  assert.equal(beleidsbestand('scripts/lib/proof-envelope-candidate.js'), true, 'de controle blijft onafhankelijk te beoordelen beleid');
});


test('een ververste hoofdlijn wordt niet stil teruggebracht tot een ouder aftakpunt', t => {
  const f = fixture(t);
  const newer = f.git('commit-tree', f.git('rev-parse', 'HEAD^{tree}'), '-p', f.base, '-m', 'nieuwere hoofdlijn');
  f.git('update-ref', 'refs/remotes/origin/main', newer);
  assert.equal(C.basis(f.root), newer);
  assert.throws(() => C.validateCandidate(f.root, C.basis(f.root), f.git('rev-parse', 'HEAD')));
});

test('niet-UTF-8-padbytes in Git-objecten mogen geen vervangende identiteit krijgen', t => {
  const f = fixture(t);
  const blob = f.git('rev-parse', 'HEAD:nieuw.js');
  const input = Buffer.concat([Buffer.from('100644 blob ' + blob + '\tonbekend-'), Buffer.from([255, 0])]);
  // Bouw een Git-object zonder afhankelijkheid van wat het host-filesysteem
  // toestaat. Deze bytes zijn geldige Git-padbytes maar geen geldige UTF-8.
  const tree = cp.execFileSync('git', ['mktree', '-z'], { cwd: f.root, input, encoding: 'utf8' }).trim();
  const head = f.git('commit-tree', tree, '-p', f.base, '-m', 'onvertaalbaar pad');
  assert.throws(() => C.candidateChanges(f.root, f.base, head), /encoded data|UTF-8/);
});
