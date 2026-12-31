'use strict';
/* TWEE KLIKKEN OP "TEGOED KLAARZETTEN" IS EEN TEGOED. De route kent een herhaling aan
   haar sleutel, maar het scherm maakt per klik een nieuwe; de knop moet dus zelf dicht
   zolang het antwoord onderweg is. Gevonden op 30 december 2026 door de herhaalproef
   zonder sleutel. Draait de echte handler uit public/apps/zaakpay.html.
   Draai: node --test test/zaakpay-dubbeltik.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const bron = fs.readFileSync(path.join(__dirname, '..', 'public', 'apps', 'zaakpay.html'), 'utf8');

function scherm(api) {
  const el = {};
  const $ = (id) => (el[id] = el[id] || { value: '', addEventListener(_, fn) { this.klik = () => (this.disabled ? null : fn()); } });
  let n = 0;
  const van = bron.indexOf("$('#tZet').addEventListener"), tot = bron.indexOf("$('#tKopieer')");
  assert.ok(van > 0 && tot > van, 'de handler staat niet meer waar hij stond');
  vm.runInNewContext(bron.slice(van, tot), { $, api, idem: () => 'sleutel-' + (++n), meld() {}, ververs() {}, verversTegoed() {} });
  $('#tBedrag').value = '12,50';
  return el['#tZet'];
}

test('een tweede klik terwijl het antwoord onderweg is, zet geen tweede tegoed klaar', async () => {
  const oproepen = [];
  let los; const wacht = new Promise(r => { los = r; });
  const knop = scherm(async (pad, lijf) => { oproepen.push([pad, lijf.centen]); await wacht; return { tegoed: { code: 'ABC' } }; });
  const eerste = knop.klik(); knop.klik();
  los(); await eerste;
  assert.deepEqual(oproepen, [['pay/tegoed/zet', 1250]]);
  assert.equal(knop.disabled, false, 'daarna kan er een volgend tegoed komen');
});

test('na een weigering gaat de knop weer open', async () => {
  const knop = scherm(async () => { throw new Error('Te weinig saldo.'); });
  await knop.klik();
  assert.equal(knop.disabled, false);
});
