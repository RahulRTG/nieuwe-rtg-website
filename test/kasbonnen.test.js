/* Een open kamerlast blijft op de kaslijst (server/kern/kasbonnen.js). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { kortKaslijst, MAX_BONNEN } = require('../server/kern/kasbonnen');

test('afgeronde bonnen houden de grens; een open kamerlast blijft staan', () => {
  const bon = (i, extra) => ({ id: 'b' + i, method: 'contant', total: 1, ...extra });
  const lijst = Array.from({ length: 400 }, (_, i) => bon(i));
  lijst[350] = bon(350, { method: 'kamer', room: '12' });                 // open: blijft
  lijst[360] = bon(360, { method: 'kamer', room: '12', settled: true });  // afgerekend: mag weg
  const kort = kortKaslijst(lijst);
  assert.equal(kort.length, MAX_BONNEN + 1);
  assert.ok(kort.some(b => b.id === 'b350'), 'de open kamerlast is er nog');
  assert.ok(!kort.some(b => b.id === 'b360'), 'een afgerekende kamerlast is een gewone oude bon');
  assert.deepEqual(kort.slice(0, 3).map(b => b.id), ['b0', 'b1', 'b2'], 'de volgorde blijft');
  assert.equal(kortKaslijst(lijst.slice(0, 10)).length, 10);
});

test('geen enkele schrijver kort de kaslijst nog zelf in', () => {
  /* Acht plekken deden dit elk met een eigen slice, en een negende vergeet de
     open posten weer. Wie posSales inkort, gebruikt kortKaslijst. */
  const fout = [];
  const loop = (map) => { for (const n of fs.readdirSync(map, { withFileTypes: true })) {
    const p = path.join(map, n.name);
    if (n.isDirectory()) { if (n.name !== 'node_modules' && n.name !== 'data') loop(p); continue; }
    if (!n.name.endsWith('.js')) continue;
    fs.readFileSync(p, 'utf8').split('\n').forEach((regel, i) => {
      if (/(posSales\[[^\]]+\]\s*=|bewaarPosSales\()[^;]*\.slice\(0,\s*300\)/.test(regel)) fout.push(path.relative(process.cwd(), p) + ':' + (i + 1));
    });
  } };
  loop(path.join(__dirname, '..', 'server'));
  assert.deepEqual(fout, []);
});
