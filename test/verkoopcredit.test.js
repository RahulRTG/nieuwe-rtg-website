/* DE BTW NA EEN ANNULERING OF TERUGSTORTING: de factuur krijgt een creditnota.

   De omzet daalde al, maar de aangifte telt facturen. Zonder creditnota draagt de zaak
   btw af over geld dat zij teruggaf. De facturen komen hier uit de echte factuurmotor.

   Draai los: node --test test/verkoopcredit.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { huis } = require('./lib/commissiehuis');
const { maakPrijsmeldingen } = require('../server/kern/commercie/prijsmelding');
const { maakVerrekening } = require('../server/kern/commercie/verrekening');
const { omzetposten } = require('../server/kern/fiscaal/omzetposten');
const { terugVelden } = require('../server/kern/pay/bonterug');

const ITEMS = [{ id: 'a', name: 'Soep', qty: 1, price: 10.9 }, { id: 'b', name: 'Ramen', qty: 2, price: 21.8 }];
const OP = '2026-11-05T12:00:00.000Z';
async function opzet({ factuur = true } = {}) {
  const w = huis(), nu = () => w.klok;
  const o = w.bestel({ ref: 'V1', items: ITEMS, total: 54.5, paidAt: '2026-10-31T12:00:00.000Z' });
  w.boekFactuur = (ref = 'V1') => w.facturatie.boek({ soort: 'verkoop', verkoperCode: 'Z', verkoperNaam: 'Zaak', koper: { codenaam: 'ALFA', naam: 'ALFA' },
    ref, methode: 'rtg', betaald: true, regels: ITEMS.map(i => ({ omschrijving: i.name, aantal: i.qty, stuk: i.price, btw: 9 })) });
  if (factuur) assert.ok(!(await w.boekFactuur()).error);
  const meldingen = maakPrijsmeldingen({ db: w.db, save() {}, nu });
  const v = maakVerrekening({ db: w.db, save() {}, nu, prijsmeldingen: meldingen, facturatie: () => w.facturatie,
    rekLid: k => 'lid:' + k, rekPartner: c => 'partner:' + c, boekAsync: async b => ({ ok: true, boeking: { id: 'b-' + b.ref } }) });
  const facturen = () => w.db.data.facturen;
  return { w, o, v, meldingen, credits: () => facturen().filter(f => f.documentSoort === 'creditnota'),
    btw: () => Math.round(facturen().reduce((s, f) => s + f.btwBedrag * 100, 0)) };
}

test('een terugbetaalde bestelling: de btw is nul, en het blijft bij een creditnota', async () => {
  const { w, o, v, credits, btw } = await opzet();
  assert.equal(btw(), 450);
  assert.equal((await v.crediteerTerugbetaald()).creditnotas, 0, 'een gewone verkoop blijft staan');
  Object.assign(o, terugVelden(OP), { payTerugCenten: 5450 });
  assert.deepEqual(await v.crediteerTerugbetaald(), { creditnotas: 1, wachten: 0, mislukt: 0 });
  assert.deepEqual(await v.crediteerTerugbetaald(), { creditnotas: 0, wachten: 0, mislukt: 0 });
  assert.deepEqual([btw(), credits().length, credits()[0].totaal], [0, 1, -54.5]);
  assert.equal(o.creditnota.nummer, credits()[0].nummer);
  assert.equal(w.db.data.facturen.find(f => f.documentSoort !== 'creditnota').betaald, true, 'er staat niets open');
});

test('wat als prijsverschil al is gecrediteerd, gaat er niet nog eens af', async () => {
  const { o, v, meldingen, credits, btw } = await opzet();
  const m = meldingen.meld({ codenaam: 'ALFA', supplierCode: 'Z', ref: 'V1', itemId: 'b', aantal: 2, omschrijving: 'Ramen',
    betaaldCenten: 4360, gezienCenten: 3270 }).melding;
  meldingen.erken(m.id, 'Z'); meldingen.zetRecht(m.id);
  await v.verrekenPrijsgarantie(); await v.crediteerPrijsverschil();
  Object.assign(o, terugVelden(OP));
  assert.equal((await v.crediteerTerugbetaald()).creditnotas, 1);
  assert.deepEqual([credits().map(c => c.totaal).sort(), btw()], [[-10.9, -43.6], 0]);
});

test('een kwijtgeraakt antwoord maakt geen tweede creditnota', async () => {
  const { w, o, v, credits } = await opzet();
  Object.assign(o, terugVelden(OP));
  w.factuurAntwoordKwijt = true;
  assert.equal((await v.crediteerTerugbetaald()).mislukt, 1);
  w.factuurAntwoordKwijt = false;
  assert.deepEqual([(await v.crediteerTerugbetaald()).creditnotas, credits().length, o.creditnota.stand], [0, 1, 'klaar']);
});

test('zonder factuur wacht hij tot die er is', async () => {
  const { w, o, v } = await opzet({ factuur: false });
  Object.assign(o, terugVelden(OP));
  assert.deepEqual(await v.crediteerTerugbetaald(), { creditnotas: 0, wachten: 1, mislukt: 0 });
  await w.boekFactuur();
  assert.equal((await v.crediteerTerugbetaald()).creditnotas, 1);
});

test('een terugbetaling van voor deze regel wordt geteld en niet aangeraakt', async () => {
  const { o, v, credits } = await opzet();
  Object.assign(o, { refunded: true, refundedAt: '2026-09-01T12:00:00.000Z' });
  assert.equal((await v.crediteerTerugbetaald()).creditnotas, 0);
  assert.equal(credits().length, 0);
  assert.deepEqual(v.openstaand().zonderCreditnota, { aantal: 1, zaken: 1, centen: 5450 });
  Object.assign(o, terugVelden(OP));
  assert.equal(v.openstaand().zonderCreditnota.aantal, 0, 'een nieuwe hoort bij de ronde');
});

test('een rit en een boeking krijgen er ook een', async () => {
  const { w, v, credits } = await opzet({ factuur: false });
  await w.boekFactuur('R1'); await w.boekFactuur('B1');
  w.db.data.rides = [{ ref: 'R1', supplierCode: 'Z', paid: false, ...terugVelden(OP) }];
  w.db.data.boekingen = [{ ref: 'B1', supplierCode: 'Z', paid: false, ...terugVelden(OP) }];
  assert.equal((await v.crediteerTerugbetaald()).creditnotas, 2);
  assert.equal(credits().length, 2);
});

test('een geannuleerde rit of boeking blijft in de oude maand staan en gaat er later af', () => {
  const oud = { supplierCode: 'Z', paid: false, status: 'geweigerd', paidAt: '2026-10-05T12:00:00Z', refunded: true, refundedAt: OP };
  const maand = (bron, m) => [...omzetposten({ code: 'Z' }, bron, at => String(at).startsWith(m))].map(p => p.bedrag);
  for (const bron of [{ ritten: [{ ...oud, quote: 80 }] }, { boekingen: [{ ...oud, price: 80 }] }])
    assert.deepEqual([maand(bron, '2026-10'), maand(bron, '2026-11')], [[80], [-80]]);
  const zonderDatum = { ...oud, refundedAt: undefined };
  for (const bron of [{ ritten: [{ ...zonderDatum, quote: 80 }] }, { boekingen: [{ ...zonderDatum, price: 80 }] },
    { ritten: [{ ...oud, refunded: false, refundedAt: undefined, quote: 80 }] }])
    assert.deepEqual(maand(bron, '2026'), []);
});
