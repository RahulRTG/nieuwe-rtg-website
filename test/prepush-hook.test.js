'use strict';
/* Regressietoets voor de lokale pre-push-poort: voorkomt dat PR's zonder
   Bewijs-preflight (registers, huisregels, ci-contract) worden gepusht. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { installeerHooks } = require('../scripts/hooks-install');

const WORTEL = path.join(__dirname, '..');
const HOOK = path.join(WORTEL, '.githooks', 'pre-push');

test('pre-push hook bestaat, heeft geldige shell-syntax en draait pr:ready:voorbereiding', () => {
  assert.equal(fs.existsSync(HOOK), true, '.githooks/pre-push moet bestaan');
  const tekst = fs.readFileSync(HOOK, 'utf8');
  assert.match(tekst, /npm run pr:ready:voorbereiding/, 'moet de kanonieke 6-staps voorbereiding draaien');
  assert.match(tekst, /0000000000000000000000000000000000000000/, 'moet branch-deletions overslaan');
  const syntax = spawnSync('sh', ['-n', HOOK], { encoding: 'utf8' });
  assert.equal(syntax.status, 0, syntax.stderr || 'ongeldige shell-syntax in .githooks/pre-push');
});

test('pre-push hook slaat een delete-only push over zonder npm aan te roepen', () => {
  const r = spawnSync('sh', [HOOK], {
    input: 'refs/heads/oud 0000000000000000000000000000000000000000 refs/heads/oud 1111111111111111111111111111111111111111\n',
    encoding: 'utf8',
    env: { ...process.env, PATH: '/usr/bin:/bin' }
  });
  assert.equal(r.status, 0, r.stderr || 'delete-only push hoort door te gaan');
});

test('hooks-install zet core.hooksPath idempotent op .githooks in een losse git-repo', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-hooks-'));
  try {
    execFileSync('git', ['init', '-q'], { cwd: tmp });
    fs.mkdirSync(path.join(tmp, '.githooks'), { recursive: true });
    fs.writeFileSync(path.join(tmp, '.githooks', 'pre-push'), '#!/bin/sh\nexit 0\n');
    installeerHooks(tmp);
    installeerHooks(tmp);
    const cfg = execFileSync('git', ['config', '--local', '--get', 'core.hooksPath'], {
      cwd: tmp, encoding: 'utf8'
    }).trim();
    assert.equal(cfg, '.githooks');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

/* Git geeft een hook in een gekoppelde werkboom GIT_DIR mee. Toetsen die een eigen
   proefrepo maken, schreven daardoor in de ECHTE repo: proefcommits op de tak die werd
   gepusht, een vreemde git-naam en core.bare aan. Hier pusht een echte werkboom door de
   echte hook, met een nep-npm die doet wat zo'n toets doet. */
test('een toets in de poort raakt de gepushte repo niet, ook niet vanuit een gekoppelde werkboom', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-hookrepo-'));
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const git = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t.invalid', ...a], { cwd, encoding: 'utf8', env, stdio: 'pipe' }).trim();
  try {
    const repo = path.join(tmp, 'repo'), boom = path.join(tmp, 'boom'), bin = path.join(tmp, 'bin'), proef = path.join(tmp, 'proef');
    for (const m of [repo, bin, proef]) fs.mkdirSync(m);
    git(tmp, 'init', '-q', '--bare', 'ver.git'); git(repo, 'init', '-q'); git(repo, 'remote', 'add', 'origin', path.join(tmp, 'ver.git'));
    fs.mkdirSync(path.join(repo, '.githooks')); fs.copyFileSync(HOOK, path.join(repo, '.githooks', 'pre-push')); fs.chmodSync(path.join(repo, '.githooks', 'pre-push'), 0o755);
    git(repo, 'add', '-A'); git(repo, 'commit', '-qm', 'basis'); git(repo, 'config', 'core.hooksPath', '.githooks');
    git(repo, 'worktree', 'add', '-q', '-b', 'werk', boom);
    fs.writeFileSync(path.join(bin, 'npm'), `#!/bin/sh\ncd '${proef}' && git init -q && git config user.name proef && git config user.email p@p.invalid && git commit -q --allow-empty -m fixture && touch '${tmp}/gedraaid'\n`, { mode: 0o755 });
    const voor = git(boom, 'rev-parse', 'HEAD'), config = fs.readFileSync(path.join(repo, '.git', 'config'), 'utf8');
    execFileSync('git', ['push', '-q', 'origin', 'werk'], { cwd: boom, env: { ...env, PATH: bin + path.delimiter + env.PATH }, stdio: 'pipe' });
    assert.equal(fs.existsSync(path.join(tmp, 'gedraaid')), true, 'de poort heeft echt gedraaid');
    assert.equal(git(boom, 'rev-parse', 'HEAD'), voor, 'geen proefcommit op de gepushte tak');
    assert.equal(fs.readFileSync(path.join(repo, '.git', 'config'), 'utf8'), config, 'de instellingen van de repo zijn gelijk gebleven');
    assert.equal(git(proef, 'log', '--format=%s'), 'fixture');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('een verse sessie zet de poort zelf aan, en de widgetinventaris hoort bij de registercontrole', () => {
  const start = fs.readFileSync(path.join(WORTEL, '.claude', 'hooks', 'session-start.sh'), 'utf8');
  const aan = start.indexOf('\nnode scripts/hooks-install.js');
  assert.ok(aan > 0 && aan < start.indexOf('\nif leeft'), 'voor de vroege uitgang als de server al draait');
  assert.ok(require('../scripts/registerklopt').vind().includes('widget-afbouw.test.js'));
});
