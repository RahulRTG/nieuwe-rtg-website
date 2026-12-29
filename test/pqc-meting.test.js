/* DE METING VAN WAT POST-KWANTUM KOST (scripts/pqc-meting.js).

   Een meting die stil twee keer dezelfde kant meet, geeft een net getal en de
   verkeerde conclusie. Deze toets kijkt daarom niet naar tijden maar naar bytes: een
   ML-KEM-768-sleuteldeel is 1.184 bytes heen en 1.088 terug, en dat verschil hoort in
   de tabel te staan.

   MUTATIE die is gedraaid (LAT.md regel 2): de hybride kant op het beleid `klassiek`
   zetten laat de meting zelf stoppen, en deze toets zakken. */
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const beleid = require('../server/lib/tls-beleid');

test('de meting zet een echte klassieke naast een echte hybride handdruk', () => {
  const r = spawnSync(process.execPath, ['scripts/pqc-meting.js', '--rondes=1'], { cwd: path.join(__dirname, '..'), encoding: 'utf8', timeout: 60000 });
  // Een runtime zonder hybride groep heeft niets te vergelijken, en dat hoort het script zelf te weigeren.
  if (!beleid.kanHybride()) { assert.equal(r.status, 1); assert.match(r.stderr, /kent de hybride groep niet/); return; }
  assert.equal(r.status, 0, r.stderr);
  const rij = kant => { const m = r.stdout.match(new RegExp('^\\| ' + kant + ' \\|(.*)\\|$', 'm')); assert.ok(m, r.stdout); return m[1].split('|').map(v => Number(v.trim().replace(/\./g, '').replace(',', '.'))); };
  const oud = rij('klassiek'), nieuw = rij('hybride');
  assert.ok(nieuw[3] - oud[3] >= 1184 && nieuw[4] - oud[4] >= 1088 - 32, r.stdout);
  assert.match(r.stdout, /^\| Ed25519 \|.*\| 64 \|$/m);
  assert.match(r.stdout, /^\| Ed25519 en ML-DSA-87 \|.*\| 6\.264 \|$|kan niet met ML-DSA-87 tekenen/m);
});
