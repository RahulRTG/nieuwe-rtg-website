/* De Proof Envelope bewaart Git-padidentiteiten bij gelijktijdig werk.
   Echte tijdelijke worktrees toetsen overlap, afwezigheid van overlap en leesfalen. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const P = require('../scripts/lib/proof-envelope');
function fixture(t, name = 'bron.js', folder = 'andere') {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-envelope-worktrees-'));
  const root = path.join(temp, 'repo'), other = path.join(temp, folder);
  fs.mkdirSync(root);
  const gitAt = (cwd, ...args) => cp.execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const git = (...args) => gitAt(root, ...args);
  git('init'); git('config', 'user.email', 'test@invalid'); git('config', 'user.name', 'test');
  fs.writeFileSync(path.join(root, name), 'module.exports = 1;\n');
  git('add', '.'); git('commit', '-m', 'basis');
  const base = git('rev-parse', 'HEAD'), branch = git('branch', '--show-current');
  git('worktree', 'add', '-b', 'ander-werk', other, base);
  t.after(() => { try { git('worktree', 'remove', '--force', other); } finally { fs.rmSync(temp, { recursive: true, force: true }); } });
  return { root, other, base, branch, git, gitAt, name };
}
function inspect(f, allowed = [f.name]) { return P.worktreeConflicts(f.root, allowed, f.base, f.branch); }
function conflict(r, name, source) {
  assert.equal(r.conflicts.length, 1, 'Overlap mag niet verdwijnen door Git-padpresentatie');
  assert.ok(r.conflicts[0].files.includes(name));
  assert.ok(r.conflicts[0].sources[source].includes(name));
}
for (const name of ['bron.js', 'café.js', 'tab\tbron.js', 'regel\nbron.js', 'quote"bron.js', 'spatie .js']) {
  for (const committed of [false, true]) test(`behoudt ${JSON.stringify(name)} ${committed ? 'gecommit' : 'lokaal'}`, t => {
    const f = fixture(t, name);
    fs.appendFileSync(path.join(f.other, name), '// ander werk\n');
    if (committed) { f.gitAt(f.other, 'add', '.'); f.gitAt(f.other, 'commit', '-m', 'ander werk'); }
    conflict(inspect(f), name, committed ? 'committed' : 'uncommitted');
    assert.equal(f.git('status', '--porcelain'), '');
  });
}
test('behoudt nieuwe regels in worktreemap', t => {
  const f = fixture(t, 'bron.js', 'andere\nmap');
  fs.appendFileSync(path.join(f.other, f.name), '// ander werk');
  conflict(inspect(f), f.name, 'uncommitted');
});
test('neemt beide kanten van een hernoeming mee', t => {
  const f = fixture(t);
  f.gitAt(f.other, 'mv', f.name, 'nieuwe\tnaam.js');
  conflict(inspect(f), f.name, 'uncommitted');
  conflict(inspect(f, ['nieuwe\tnaam.js']), 'nieuwe\tnaam.js', 'uncommitted');
});
test('ongevolgd bestand blijft zichtbaar en genegeerd bestand is geen bronwijziging', t => {
  const f = fixture(t);
  fs.writeFileSync(path.join(f.other, 'nieuw\nbestand.js'), '// werk');
  fs.writeFileSync(path.join(f.root, '.git/info/exclude'), 'genegeerd.js\n');
  fs.writeFileSync(path.join(f.other, 'genegeerd.js'), '// gegenereerd');
  conflict(inspect(f, ['nieuw\nbestand.js']), 'nieuw\nbestand.js', 'uncommitted');
  assert.deepEqual(inspect(f, ['genegeerd.js']).conflicts, []);
});
test('onafhankelijke wijziging geeft geen conflict', t => {
  const f = fixture(t);
  fs.writeFileSync(path.join(f.other, 'onafhankelijk.js'), '// ander bereik');
  assert.deepEqual(inspect(f).conflicts, []);
  assert.equal(inspect(f).checked.length, 1);
});
test('detached gecommitteerd werk kan ook overlappen', t => {
  const f = fixture(t);
  f.gitAt(f.other, 'checkout', '--detach');
  fs.appendFileSync(path.join(f.other, f.name), '// detached werk');
  f.gitAt(f.other, 'add', '.'); f.gitAt(f.other, 'commit', '-m', 'detached werk');
  conflict(inspect(f), f.name, 'committed');
});
test('onleesbare geregistreerde worktree wordt niet als conflictvrij behandeld', t => {
  const f = fixture(t);
  const marker = fs.readFileSync(path.join(f.other, '.git'));
  try {
    fs.writeFileSync(path.join(f.other, '.git'), 'gitdir: /niet-bestaande-rtg-worktree\n');
    assert.throws(() => inspect(f), /worktree|Git|git/i);
  } finally { fs.writeFileSync(path.join(f.other, '.git'), marker); }
});
test('hoofdbranchnaam geeft ander gecommitteerd werk geen vrijstelling', t => {
  const f = fixture(t);
  f.gitAt(f.other, 'branch', '-m', f.branch === 'main' ? 'master' : 'main');
  fs.appendFileSync(path.join(f.other, f.name), '// niet vrijgesteld');
  f.gitAt(f.other, 'add', '.'); f.gitAt(f.other, 'commit', '-m', 'ander werk');
  conflict(inspect(f), f.name, 'committed');
});
test('gecommitteerde hernoeming blijft aan de oude verantwoordelijkheid gekoppeld', t => {
  const f = fixture(t);
  f.gitAt(f.other, 'mv', f.name, 'nieuw.js'); f.gitAt(f.other, 'commit', '-m', 'hernoeming');
  conflict(inspect(f), f.name, 'committed');
  conflict(inspect(f, ['nieuw.js']), 'nieuw.js', 'committed');
});
test('verwijdering van bestaande bron blijft een overlap', t => {
  const f = fixture(t);
  fs.rmSync(path.join(f.other, f.name));
  conflict(inspect(f), f.name, 'uncommitted');
});
test('mislukte Git-inventaris levert geen lege veilige uitslag', t => {
  const f = fixture(t);
  const geenRepo = path.join(path.dirname(f.root), 'geen-repository');
  fs.mkdirSync(geenRepo);
  assert.throws(() => P.worktreeConflicts(geenRepo, [f.name], f.base), /Git-worktreeinventaris/);
});
test('vreemde Git-omgeving verandert inventaris en gewijzigde paden niet', t => {
  const f = fixture(t, 'regel\nbron.js'), vreemd = fixture(t, 'vreemd.js');
  fs.appendFileSync(path.join(f.other, f.name), '// gelijktijdige wijziging');
  const runner = `const P=require(${JSON.stringify(require.resolve('../scripts/lib/proof-envelope'))});
const f=JSON.parse(process.argv[1]);console.log(JSON.stringify(P.worktreeConflicts(f.root,[f.name],f.base)));`;
  const r = cp.spawnSync(process.execPath, ['-e', runner, JSON.stringify(f)], {
    cwd: f.root, encoding: 'utf8', timeout: 30000,
    env: { ...process.env, GIT_DIR: path.join(vreemd.root, '.git'), GIT_WORK_TREE: vreemd.root,
      GIT_INDEX_FILE: path.join(vreemd.root, '.git/index'), GIT_CONFIG_COUNT: '1',
      GIT_CONFIG_KEY_0: 'core.quotePath', GIT_CONFIG_VALUE_0: 'false' }
  });
  assert.equal(r.status, 0, 'Expliciete worktreewortel moet onder vreemde Git-omgeving blijven gelden: ' + r.stderr);
  conflict(JSON.parse(r.stdout), f.name, 'uncommitted');
});

test('ontbrekende gemeenschappelijke geschiedenis blokkeert de inspectie', t => {
  const f = fixture(t);
  f.gitAt(f.other, 'checkout', '--orphan', 'losse-geschiedenis');
  f.gitAt(f.other, 'add', '.'); f.gitAt(f.other, 'commit', '-m', 'onafhankelijke oorsprong');
  assert.throws(() => inspect(f), /gemeenschappelijke Git-basis/);
});
test('ontbrekende vergelijkingsbasis wordt niet als geen overlap behandeld', t => {
  const f = fixture(t);
  assert.throws(() => P.worktreeConflicts(f.root, [f.name]), /Geen Git-basis/);
});
