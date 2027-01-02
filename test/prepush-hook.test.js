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

test('een verse sessie zet de poort zelf aan, en de widgetinventaris hoort bij de registercontrole', () => {
  const start = fs.readFileSync(path.join(WORTEL, '.claude', 'hooks', 'session-start.sh'), 'utf8');
  const aan = start.indexOf('\nnode scripts/hooks-install.js');
  assert.ok(aan > 0 && aan < start.indexOf('\nif leeft'), 'voor de vroege uitgang als de server al draait');
  assert.ok(require('../scripts/registerklopt').vind().includes('widget-afbouw.test.js'));
});
