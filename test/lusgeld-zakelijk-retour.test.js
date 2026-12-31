/* TWEE HOTELS ZEGGEN NEE EN HET DERDE ZEGT JA, op rekening van een bedrijf; en EEN RETOUR DIE
   TWEE MANAGERS TEGELIJK AFHANDELEN (nalezen van 31 december 2026).

   Draai los: node --test test/lusgeld-zakelijk-retour.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const tz = require('../server/kern/tijdzone');
const D = n => tz.plusDagen(tz.datumIn(), n), S = { key: 'lid', tier: 'rtg' }, stil = () => {};

function hotels(kenmerk) {
  const zaken = ['A', 'B', 'C'].map((code, i) => ({ code, name: 'Huis ' + code, type: 'hotel', city: 'Porto', rooms: [{ id: 'k', name: 'Kamer', price: 100 - i, available: true }] }));
  const db = { data: { suppliers: zaken, verblijven: [], posSales: {} } }, vind = c => zaken.find(z => z.code === c);
  const k = require('../server/kern/verblijf')({ db, save: stil, crypto, schoon: (x, n) => String(x || '').slice(0, n), findSupplier: vind, notify: stil, notifySupplier: stil, sseToSupplier: stil, sseToCustomer: stil });
  const aankoop = require('../server/kern/aankoop')({ db, accounts: { getStaffByIdAny: () => null }, beleid: {}, findSupplier: vind, notify: stil, notifySupplier: stil, schoon: x => x, save: stil,
    facturatie: () => ({ metCollecties: async () => ({ ok: true, factuur: { id: 'f1', nummer: 'F-1' }, totaal: 98 }) }) });
  k.verblijfZakelijk(aankoop);
  const rij = () => db.data.verblijven, laatste = () => rij().find(v => v.status === 'aangevraagd'), beslis = (v, actie) => k.verblijfBeslis(vind(v.supplierCode), v.id, actie);
  const eerst = k.verblijfBoek(S, 'Zwaluw', { supplierCode: 'A', roomId: 'k', aankomst: D(0), vertrek: D(1) }).verblijf;
  rij().find(v => v.id === eerst.id).zakelijk = { org: 'W', orgNaam: 'Werk', staffId: 1, centen: 10000, sinds: 'toen', ...kenmerk };
  return { k, vind, rij, laatste, beslis, eerst: rij().find(v => v.id === eerst.id),
    vraag: (id, keuze) => { const o = k.verblijfHerstel.opties('lid', id, D(0), D(1)).find(x => x.keuze === keuze); return k.verblijfHerstel.vraag(S, { kenmerk: id, keuze, van: D(0), tot: D(1), totaal: o.totaal }); } };
}

test('zeggen twee hotels nee, dan gaat het akkoord van het bedrijf mee en kan de gast bij het derde uitchecken', async () => {
  for (const [kenmerk, stand] of [[{ status: 'vrij' }, 'vrij'], [{ status: 'akkoord', besluitDoor: 'Baas' }, 'akkoord']]) {
    const h = hotels(kenmerk); assert.ok(h.vraag(h.eerst.id, 'B:k').ok);
    h.beslis(h.eerst, 'weiger'); assert.equal(h.eerst.zakelijk.status, 'geannuleerd', 'de aankoop bij dit hotel is gestopt');
    const b = h.laatste(); assert.equal(b.supplierCode, 'B'); h.beslis(b, 'weiger');
    if (h.laatste().supplierCode === 'A') h.beslis(h.laatste(), 'weiger'); // RTG vraagt eerst nog eens het eigen huis
    const c = h.laatste(); assert.equal(c.supplierCode, 'C'); assert.equal(c.zakelijk.status, stand);
    h.beslis(c, 'bevestig'); assert.equal(h.k.verblijfCheckin(h.vind('C'), c.id, 'Balie').ok, true);
    const uit = await h.k.verblijfCheckout(h.vind('C'), c.id); assert.equal(uit.ok, true, JSON.stringify(uit)); assert.equal(uit.factuur.nummer, 'F-1');
  }
});

test('zei het bedrijf zelf nee, dan gaat dat akkoord niet mee', () => {
  const h = hotels({ status: 'geweigerd', besluitDoor: 'Baas' }), r = h.vraag(h.eerst.id, 'B:k');
  assert.equal(r.status, 409); assert.match(r.error, /geen akkoord meer/);
});

/* ---------- de retour ---------- */
function retour(pay) {
  const koopbaar = require('../server/kern/commerce/koopbaar').vanAanbod({ id: 'jas', bron: 'retail', type: 'product', titel: 'Jas', aanbieder: { soort: 'zaak', code: 'MODE', naam: 'Mode' }, prijs: { bedrag: 50, eenheid: 'per stuk', valuta: 'EUR', vanaf: false }, beschikbaar: { voorraad: 3 }, bezorgt: true });
  const R = require('../server/kern/commerce/retour')({ db: { data: {} }, save: stil, nu: () => 1700000000000, zaakVan: () => ({ code: 'MODE', type: 'retail', settings: { land: 'NL' } }), btwUit: () => ({ btwCenten: 0 }) });
  R.koppelPay(pay);
  const id = R.vraag({ sleutel: 'lid', codenaam: 'VOS', orderRef: 'O', grond: 'defect', centen: 5000, koopbaar }).retour.id;
  for (const s of [{ naar: 'aanvaard' }, { naar: 'onderweg', door: 'koper' }, { naar: 'beoordeeld', staat: 'ongebruikt' }, { naar: 'afgehandeld', uitkomst: 'geld-terug' }]) { const r = R.zet({ id, door: 'verkoper', ...s }); assert.ok(r.ok, r.error); }
  return { R, voer: () => R.voerUit({ id, verkoper: 'MODE', wie: 'Een' }), buitenom: () => R.buitenom({ id, verkoper: 'MODE', wie: 'Twee' }), stappen: () => R.bij(id).stappen.filter(s => s.uitbetaald).length };
}

test('terwijl RTG Pay terugbetaalt kan een tweede manager niet melden dat het contant terug is', async () => {
  let los; const h = retour(() => new Promise(r => { los = r; })), eerste = h.voer();
  assert.equal(h.buitenom().status, 409); los({ ok: true }); assert.equal((await eerste).ok, true);
  assert.equal(h.buitenom().alGedaan, true); assert.equal(h.stappen(), 1);
});

test('zegt RTG Pay nee, dan mag het weer contant; blijft het antwoord weg, dan pas na uitsluitsel', async () => {
  const nee = retour(async () => ({ status: 409, error: 'Te weinig.' })); await nee.voer(); assert.equal(nee.buitenom().ok, true);
  let uit = () => { throw new Error('weg'); }; const h = retour(async () => uit());
  await assert.rejects(h.voer()); assert.equal(h.buitenom().status, 409);
  uit = () => ({ ok: true }); assert.equal((await h.voer()).ok, true, 'nog eens drukken vraagt het na'); assert.equal(h.stappen(), 1);
});

test('twee keer tegelijk drukken is een teruggave en een regel in de geschiedenis', async () => {
  const wacht = []; const h = retour(() => new Promise(r => wacht.push(r))), twee = [h.voer(), h.voer()];
  for (const r of wacht) r({ ok: true }); assert.ok((await Promise.all(twee)).every(x => x.ok)); assert.equal(h.stappen(), 1);
});
