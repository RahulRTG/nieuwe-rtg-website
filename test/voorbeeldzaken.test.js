/* EEN VOORBEELDZAAK EN EEN ECHTE ZAAK MET DEZELFDE CODE.

   Elke start zaait de voorbeeldwereld en ruimt haar buiten Magnaat Test meteen weer op, met personeel en
   accounts. Een zaakcode volgt uit de naam van de zaak, dus een echte zaak kan de code van een voorbeeld
   dragen. Deze toets zet op ELKE voorbeeldcode een echte zaak en start opnieuw: zij moet er precies zo uit
   komen als zij erin ging (server/kern/initdata/voorbeelden.js). */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const initdata = require('../server/kern/initdata');
require('../server/sso/koppelingen').lijst = () => []; // hier is geen identiteitskluis open
const voorbeeldcodes = require('../server/seed/voorbeeldcodes');
const planZaak = require('../server/kern/aanmeldingen/bedrijf-plan');
const kopie = x => JSON.parse(JSON.stringify(x));

/* Een keer starten op deze zaken. Geeft de zaken erna en wat er met accounts gebeurde. */
function start(suppliers, { DEMO = false } = {}) {
  const db = { data: { suppliers } }, spoor = [];
  initdata({ db, save() {}, crypto, sessions: new Map(), tokenHash: x => x, DEMO, PERSONAS: {}, GIDS_SEED_TIERS: [],
    webpush: { generateVAPIDKeys: () => ({}), setVapidDetails() {} }, ensureSupplierDefaults: s => { s.nagelopen = true; },
    accounts: { findByLogin: () => null, listStaff: () => [{ id: 1 }], deactivateStaffVanZaak: code => { spoor.push(code); return 1; } } });
  return { zaken: db.data.suppliers, spoor };
}
const echt = code => ({ code, name: 'Echte ' + code, type: 'restaurant', city: 'Utrecht', menu: [{ id: 'm1', naam: 'Soep' }], photos: [] });
// de start waarschuwt als hij iets van een demo opruimt; dat is hier de bedoeling
const stil = t => t.mock.method(console, 'warn', () => {});

const VOORBEELDEN = start([], { DEMO: true }).zaken;

test('op elke voorbeeldcode overleeft een echte zaak de start, onveranderd en met haar personeel', () => {
  const codes = [...new Set([...VOORBEELDEN.map(s => s.code), ...require('../server/seed/leveranciers').suppliers.map(s => s.code)])];
  assert.ok(codes.length > 60, 'de lijst voorbeelden is leeg of krimpt: ' + codes.length);
  const { zaken, spoor } = start(codes.map(echt));
  assert.deepEqual(kopie(zaken), codes.map(c => ({ ...echt(c), nagelopen: true })));
  assert.deepEqual(spoor, [], 'van niemand gaat het personeel buiten dienst');
});

test('dezelfde code en naam, maar een andere plaats of een ander genre: dat is een echte zaak', () => {
  for (const anders of [{ city: 'Utrecht' }, { type: 'bakkerij' }]) {
    const zaak = { ...echt('MAISON'), ...kopie(VOORBEELDEN.find(s => s.code === 'MAISON')), geseed: undefined, ...anders };
    assert.deepEqual(start([zaak]).zaken.map(s => s.code), ['MAISON'], JSON.stringify(anders));
  }
});

test('een voorbeeldzaak gaat buiten Magnaat Test weg, ook een van voor het merkteken', t => {
  stil(t);
  const oud = kopie(VOORBEELDEN).map(s => { delete s.geseed; return s; });
  const mall = [['ORFEVRE', 'Maison Orfèvre', 'retail'], ['CUIRHUIS', 'Le Cuir', 'retail'], ['HOEVE', 'Hoeve del Sol', 'boerderij']]
    .map(([code, name, type]) => ({ code, name, type, city: 'Ibiza', menu: [] }));
  const { zaken, spoor } = start([...oud, ...mall, echt('EIGENZAAK')]);
  assert.deepEqual(zaken.map(s => s.code), ['EIGENZAAK']);
  for (const s of [...oud, ...mall]) assert.ok(spoor.includes(s.code), 'het personeel van ' + s.code + ' gaat buiten dienst');
  assert.equal(spoor.includes('EIGENZAAK'), false);
});

test('ook als de zaken pas na het starten uit de database komen: de voorbeelden gaan weg, een echte met die code blijft', async t => {
  stil(t); t.mock.method(console, 'log', () => {});
  start([]); // de start zelf, op de lege stand van voor het laden
  const winkel = (code, name, type, city) => ({ code, name, type, city, menu: [] });
  const geladen = [winkel('ORFEVRE', 'Maison Orfèvre', 'retail', 'Ibiza'), winkel('CUIRHUIS', 'Le Cuir', 'retail', 'Ibiza'),
    winkel('HOEVE', 'Hoeve del Sol', 'boerderij', 'Texel'), { ...kopie(VOORBEELDEN.find(s => s.code === 'MAISON')), geseed: undefined }, echt('EIGENZAAK')];
  const db = { writable: true, data: { suppliers: geladen } };
  await require('../server/kern/initdata/na-laden')({ db, save() {}, DEMO: false,
    accounts: { findByLogin: () => null, listStaff: () => [], deactivateStaffVanZaak: () => 0 } });
  assert.deepEqual(db.data.suppliers.map(s => s.code), ['HOEVE', 'EIGENZAAK']);
});

test('in Magnaat Test staan de voorbeelden naast de echte zaken, met een Salon-profiel', () => {
  const { zaken } = start([echt('EIGENZAAK')], { DEMO: true });
  const eigen = zaken.filter(s => !s.geseed);
  assert.deepEqual(kopie(eigen), [{ ...echt('EIGENZAAK'), nagelopen: true }], 'een echte zaak krijgt geen verzonnen profiel');
  assert.equal(zaken.length, VOORBEELDEN.length + 1);
  for (const s of zaken) if (s.geseed) assert.ok(s.salon && s.salon.bio, s.code + ' heeft geen bio');
});

test('twee keer starten verandert niets meer', () => {
  const een = start([], { DEMO: true }).zaken, voor = een.length;
  const { zaken } = start(een, { DEMO: true });
  assert.equal(zaken.length, voor); assert.equal(new Set(zaken.map(s => s.code)).size, voor);
  assert.ok(zaken.every(s => s.geseed));
});

test('een nieuwe zaak krijgt nooit de code van een voorbeeld', () => {
  for (const s of [...VOORBEELDEN, { code: 'CLARA' }, { code: 'HOEVE' }]) assert.equal(voorbeeldcodes.is(s.code), true, s.code);
  assert.equal(voorbeeldcodes.is('EIGENZAAK'), false);
  const plan = (naam, suppliers = []) => planZaak({ bedrijf: { naam, type: 'zorg' } }, suppliers, 'nu').code;
  assert.equal(plan('Clara'), 'CLARA2'); assert.equal(plan('Clara', [{ code: 'CLARA2' }]), 'CLARA3');
  assert.equal(plan('Eigen Zaak'), 'EIGENZAAK');
  const { makeSupplierCode } = require('../server/kern/leverancier/zaak')({ db: { data: { suppliers: [{ code: 'BAKKER' }] } } });
  assert.equal(makeSupplierCode('Clara'), 'CLARA2'); assert.equal(makeSupplierCode('Bakker'), 'BAKKER2'); assert.equal(makeSupplierCode('Slager'), 'SLAGER');
});
