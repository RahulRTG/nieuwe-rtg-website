/* HET BEWIJS VAN EEN BETALING, tegen de echte RTG Pay (nalezen van 31 december 2026). Een
   naloop geeft een kaartje, een bestelling of geld terug op grond van deze lezers. Zij horen
   dus precies DIE betaling te vinden: niet een andere ontvanger of een ander bedrag onder
   dezelfde sleutel, en zij boeken niets.

   Draai los: node --test test/lusgeld-bewijs.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { proefVrijgave } = require('../scripts/lib/proefvrijgave');

function maakPay() {
  const db = { data: {} };
  return require('../server/kern/pay')({ db, save: () => {}, bijeen: async (w) => w(), vrijgave: proefVrijgave(),
    payBoekingenVoegToe: require('../server/kern/pay/loshistorie')(db), crypto, betaal: { AANBIEDER: 'simulatie' },
    keyVanCodenaam: () => ({ key: 'proef' }), sseToCustomer: () => {}, schoon: (x) => String(x || ''),
    betaaldienstKosten: () => 0, betaalOpdrachten: { registreerTeruggang() {}, maak: () => ({}), dienIn: async () => ({}) },
    betaalWaarheid: { maak() {}, begin() {}, van() {}, registreerAfhandeling() {} } }).pay;
}

test('een betaling aan een lid of aan een zaak wordt gevonden op sleutel, ontvanger en bedrag', async () => {
  const pay = maakPay(); await pay.oplaadAfronden({ codenaam: 'VOS', centen: 5000, ref: 'start' });
  const lid = { van: 'VOS', aanCodenaam: 'MAKER', centen: 500, idem: 'k1', soort: 'podium' }, zaak = { codenaam: 'VOS', supplierCode: 'W', centen: 700, idem: 'k1' };
  assert.equal(pay.ontvangstStuur(lid), null); assert.equal(pay.ontvangstPartner(zaak), null);
  assert.equal((await pay.stuur(lid)).ok, true); assert.equal((await pay.partnerIn({ ...zaak, soort: 'winkel' })).ok, true);
  const saldo = () => pay.saldoVan(pay.rekLid('VOS')); assert.equal(saldo(), 3800);
  assert.equal(pay.ontvangstStuur(lid).ok, true); assert.equal(pay.ontvangstPartner(zaak).ok, true);
  for (const anders of [{ aanCodenaam: 'ANDER' }, { centen: 501 }, { idem: 'k2' }, { van: 'BEER' }]) assert.equal(pay.ontvangstStuur({ ...lid, ...anders }), null, JSON.stringify(anders));
  for (const anders of [{ supplierCode: 'X' }, { centen: 1 }, { idem: 'k2' }, { codenaam: 'BEER' }]) assert.equal(pay.ontvangstPartner({ ...zaak, ...anders }), null, JSON.stringify(anders));
  assert.equal(saldo(), 3800, 'vragen boekt niets');
});
