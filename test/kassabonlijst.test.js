/* HOEVEEL KASSABONNEN EEN ZAAK BIJ DE HAND HOUDT (server/kern/kassa/bonlijst.js).

   De lijst hield driehonderd bonnen, en een open kamerrekening viel er op een drukke dag stil af. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { kort, HOUD } = require('../server/kern/kassa/bonlijst');
const klok = require('../server/lib/klok');

const uur = n => new Date(klok.nu() - n * 3600e3).toISOString();
const bon = (id, uren, extra) => ({ id, at: uur(uren), method: 'contant', total: 1, ...extra });
const vol = uren => Array.from({ length: HOUD }, (_, i) => bon('n' + i, uren));
const ids = l => l.map(b => b.id);

test('wat op een kamer of tafel nog open staat, valt er nooit af', () => {
  const oud = [bon('kamer', 900, { method: 'kamer', room: '12' }), bon('tafel', 900, { method: 'tafel', room: 'T4' }),
    bon('betaald', 900, { method: 'kamer', settled: true }), bon('contant', 900)];
  assert.deepEqual(ids(kort([...vol(1), ...oud])).slice(HOUD), ['kamer', 'tafel']);
});

test('de bonnen van de laatste twee dagen blijven, ook als het er meer dan driehonderd zijn', () => {
  const uit = kort([...vol(1), bon('gisteren', 47), bon('eerder', 49)]);
  assert.deepEqual(ids(uit).slice(HOUD), ['gisteren']);
  assert.equal(kort([...vol(1), bon('zonder', 1, { at: undefined })]).length, HOUD, 'een bon zonder tijd telt niet als vers');
});

test('een korte lijst blijft wie zij is, en de volgorde blijft staan', () => {
  const l = [bon('a', 5000), bon('b', 6000)];
  assert.equal(kort(l), l);
  const lang = [...vol(5000), bon('open', 5000, { method: 'kamer' })];
  assert.deepEqual(ids(kort(lang)), ids(lang));
});

test('elke plek die een kassabon bijschrijft, kort de lijst langs deze ene weg', () => {
  const wortel = path.join(__dirname, '..', 'server');
  const zelf = [];
  for (const f of fs.readdirSync(wortel, { recursive: true })) {
    if (!f.endsWith('.js')) continue;
    const s = fs.readFileSync(path.join(wortel, f), 'utf8');
    for (const regel of s.split('\n')) if (/posSales/i.test(regel) && /\.slice\(0, 300\)|length = 300/.test(regel)) zelf.push(f);
  }
  assert.deepEqual(zelf, []);
});
