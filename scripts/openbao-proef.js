#!/usr/bin/env node
'use strict';
// Zelfde expliciete dienstproef lokaal en in CI. Geen zelfskip in unit-tests.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const haal = require('../server/lib/haal');
const { execFileSync, spawnSync } = require('node:child_process');
async function main() {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-openbao-proef-'));
  try {
    let bin = process.env.RTG_OPENBAO_BIN;
    if (!bin) {
      if (process.platform !== 'linux' || process.arch !== 'x64')
        throw new Error('Stel RTG_OPENBAO_BIN in op de geverifieerde OpenBao 2.7.4 voor deze machine.');
      const r = await haal.extern('https://github.com/openbao/openbao/releases/download/v2.7.4/openbao_2.7.4_linux_amd64.tar.gz',
        { signal: AbortSignal.timeout(120000) });
      if (!r.ok) throw new Error('OpenBao-download mislukt.');
      const bytes = Buffer.from(await r.arrayBuffer());
      if (createHash('sha256').update(bytes).digest('hex') !== '07da74902ea02b35acf06dd5e446e02fd8dd982f82ca06a0ae6c4e27a38d0cd4')
        throw new Error('OpenBao-download wijkt af van de gepinde SHA-256.');
      const archief = path.join(map, 'bao.tar.gz'); fs.writeFileSync(archief, bytes);
      execFileSync('tar', ['-xzf', archief, '-C', map, 'bao']);
      bin = path.join(map, 'bao');
    }
    const r = spawnSync(process.execPath, ['--test', 'test/lib/openbao-dienstproef.js',
      'test/beheerde-sleutels.test.js', 'test/selfhost.test.js', 'test/motor-initialisatie.test.js'],
      { cwd: path.join(__dirname, '..'), env: { ...process.env, RTG_OPENBAO_BIN: bin }, stdio: 'inherit' });
    if (r.error) throw r.error;
    process.exitCode = r.status == null ? 1 : r.status;
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
}
main().catch(e => { console.error(e.message); process.exitCode = 1; });
