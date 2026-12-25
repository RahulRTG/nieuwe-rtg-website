#!/usr/bin/env node
'use strict';
/* Installeert de repo-eigen Git-hooks (.githooks) idempotent voor deze clone,
   zodat elke push eerst `npm run pr:ready:voorbereiding` draait (dezelfde 6
   controles als Bewijs-preflight in CI). */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

function installeerHooks(root) {
  const hookDir = path.join(root, '.githooks');
  const prePush = path.join(hookDir, 'pre-push');
  if (!fs.existsSync(prePush)) {
    throw new Error('Ontbrekende hook: ' + prePush);
  }
  try {
    fs.chmodSync(prePush, 0o755);
  } catch (e) {
    /* Best-effort op Windows/read-only filesystems; sh voert alsnog uit. */
  }
  execFileSync('git', ['config', '--local', 'core.hooksPath', '.githooks'], {
    cwd: root,
    stdio: ['ignore', 'pipe', 'pipe']
  });
  return { hookDir: '.githooks', prePush: '.githooks/pre-push' };
}

if (require.main === module) {
  const root = path.join(__dirname, '..');
  const out = installeerHooks(root);
  console.log('[hooks:install] core.hooksPath ingesteld op ' + out.hookDir + ' (' + out.prePush + ' actief).');
}

module.exports = { installeerHooks };
