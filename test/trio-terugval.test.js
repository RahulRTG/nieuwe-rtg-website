/* Een app die de productiekeuring niet haalt, mag niet eindeloos op volle snelheid
   herstarten: dat vulde een schijf met steeds dezelfde fouten. De tweede toets start
   daarom de ECHTE poortwachter met een instelling die geweigerd wordt, en leest zijn log. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { herstartNa } = require('../server/trio-terugval');

test('een mislukte start wacht steeds langer, tot een minuut; een omgevallen server komt snel terug', () => {
  const s = {};
  assert.deepEqual(Array.from({ length: 8 }, () => herstartNa(s, false)), [2000, 4000, 8000, 16000, 32000, 60000, 60000, 60000]);
  assert.equal(herstartNa(s, true), 2000, 'hij had gedraaid: snel terug');
  assert.equal(herstartNa(s, false), 2000, 'en de teller begint opnieuw');
});

test('de echte poortwachter remt af als de keuring weigert', { timeout: 60000 }, async () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-terugval-'));
  const basis = 20000 + Math.floor(Math.random() * 20000);
  const kind = spawn(process.execPath, [path.join(__dirname, '..', 'server', 'trio.js')], { stdio: ['ignore', 'pipe', 'ignore'],
    env: { PATH: process.env.PATH, NODE_ENV: 'production', PORT: String(basis), RTG_BIND: '127.0.0.1', RTG_DATA_DIR: map, STUN_UIT: '1' } });
  const gezien = [];
  try {
    let rest = '';
    for await (const stuk of kind.stdout) {
      rest += stuk;
      const regels = rest.split('\n'); rest = regels.pop();
      for (const r of regels) { const m = /server 1 is uitgevallen.*herstart over (\d+) seconden/.exec(r); if (m) gezien.push(Number(m[1])); }
      if (gezien.length >= 3) break;
    }
  } finally { kind.kill('SIGTERM'); await once(kind, 'exit').catch(() => {}); fs.rmSync(map, { recursive: true, force: true }); }
  assert.deepEqual(gezien.slice(0, 3), [2, 4, 8]);
});
