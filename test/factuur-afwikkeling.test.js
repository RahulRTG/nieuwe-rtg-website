'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const moduleVan = require('../server/kern/facturatie/afwikkeling');
function fixture() {
  const f = { id: 'F1', nummer: 'RTG-1', totaal: 120, betaald: false, verkoper: { code: 'S', naam: 'Zaak' }, koper: { supplierCode: 'K' }, vervaldatum: '2026-12-26' };
  let writes = 0;
  const k = moduleVan({ vind: id => id === f.id ? f : null, save: () => { writes++; }, crypto, nu: () => '2026-12-12T12:00:00Z', inBundel: () => true });
  const doe = (b = {}) => k.afwikkelInBundel({ factuurId: 'F1', verkoperCode: 'S', actor: 'persoon', versie: k.afwikkeling(f).versie,
    soort: 'ontvangst', bedragMinor: 4000, datum: '2026-12-12', referentie: crypto.randomUUID(), reden: 'Afschrift gecontroleerd', ...b });
  return { f, k, doe, writes: () => writes };
}
test('deelontvangst, betwisting en herstel behouden de factuur en hun volledige historie', () => {
  const { f, k, doe } = fixture();
  const een = doe(); assert.equal(een.afwikkeling.openMinor, 8000); assert.equal(f.betaald, false);
  assert.equal(doe({ soort: 'betwisting', bedragMinor: 3000, reden: 'Materiaal nog niet geleverd' }).afwikkeling.verwachtMinor, 5000);
  assert.equal(doe({ bedragMinor: 8001 }).status, 400);
  assert.equal(doe({ bedragMinor: 8000 }).afwikkeling.openMinor, 0); assert.equal(f.betaald, true);
  const herstel = doe({ soort: 'herstel', correctieVan: een.afwikkeling.historie[0].id, reden: 'Verkeerde factuur gekozen' });
  assert.equal(herstel.afwikkeling.openMinor, 4000); assert.equal(f.betaald, false);
  assert.equal(herstel.afwikkeling.historie.length, 4); assert.equal(f.totaal, 120);
  assert.equal(doe({ soort: 'herstel', correctieVan: een.afwikkeling.historie[0].id }).status, 409);
  const oplossing = doe({ soort: 'betwisting', bedragMinor: 0 }); assert.equal(oplossing.afwikkeling.betwistMinor, 0);
  assert.equal(k.afwikkeling(f).versie, 5);
});
test('versie, verkoper, datums, herhaalde bankreferentie en legacy-afboeking zijn bewaakt', () => {
  const { f, doe, writes } = fixture();
  for (const b of [{ verkoperCode: 'K' }, { actor: '' }, { versie: 9 }, { bedragMinor: 0 }, { bedragMinor: 1.5 },
    { datum: '2026-02-31' }, { datum: '2026-12-13' }, { datum: null }, { referentie: '' }, { reden: '' }]) assert.ok(doe(b).error);
  assert.equal(writes(), 0);
  assert.equal(doe({ referentie: 'A-1' }).ok, true); assert.equal(doe({ referentie: 'A-1' }).status, 409);
  const af = require('../server/kern/facturatie/afboeken')({ store: () => ({ facturen: [f] }), nu: () => '', factuurSave() { throw new Error('verboden'); }, ctx: {} });
  assert.equal(af.factuurBetaald('F1', 'S', true).status, 409);
});
test('debiteur en crediteur lezen hetzelfde restbedrag; betwist deel is geen verwachte kasontvangst', () => {
  const { f, doe } = fixture(); doe(); doe({ soort: 'betwisting', bedragMinor: 3000 });
  const db = { data: { facturen: [f], suppliers: [{ code: 'S' }, { code: 'K' }] } }, t = Date.parse('2026-12-12T12:00:00Z');
  const zaakVan = o => db.data.suppliers.find(s => s.code === o.supplierCode);   // de zaak van een beheerder, zoals kern/onderneming/zaakband.js hem geeft
  const deb = require('../server/kern/onderneming/debiteuren')({ db, zaakVan }).debiteuren({ supplierCode: 'S' }, t);
  const cred = require('../server/kern/onderneming/crediteuren')({ db, zaakVan }).crediteuren({ supplierCode: 'K' }, t);
  assert.equal(deb.bedrag, 80); assert.equal(cred.bedrag, 80);
  const kas = require('../server/kern/onderneming/kas')({ save() {} }).kas13Weken({}, deb, { alle: [] }, null, t);
  assert.equal(kas.weken[1].inkomend, 50); assert.equal(kas.betwist, 30);
  assert.equal(kas.onzeker.bedrag, 0);
});
