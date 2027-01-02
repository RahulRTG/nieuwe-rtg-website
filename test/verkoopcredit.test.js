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
  w.db.data.rides = [{ ref: 'R1', supplierCode: 'Z', paid: true, ...terugVelden(OP) }];
  w.db.data.boekingen = [{ ref: 'B1', supplierCode: 'Z', paid: true, ...terugVelden(OP) }];
  assert.equal((await v.crediteerTerugbetaald()).creditnotas, 2);
  assert.equal(credits().length, 2);
});

test('een geannuleerde rit of boeking blijft in de oude maand staan en gaat er later af', () => {
 for (const paid of [true, false]) { // false: rijen van voor 1 januari 2027
  const oud = { supplierCode: 'Z', paid, status: 'geweigerd', paidAt: '2026-10-05T12:00:00Z', refunded: true, refundedAt: OP };
  const maand = (bron, m) => [...omzetposten({ code: 'Z' }, bron, at => String(at).startsWith(m))].map(p => p.bedrag);
  for (const bron of [{ ritten: [{ ...oud, quote: 80 }] }, { boekingen: [{ ...oud, price: 80 }] }])
    assert.deepEqual([maand(bron, '2026-10'), maand(bron, '2026-11')], [[80], [-80]]);
  const zonderDatum = { ...oud, refundedAt: undefined };
  for (const bron of [{ ritten: [{ ...zonderDatum, quote: 80 }] }, { boekingen: [{ ...zonderDatum, price: 80 }] },
    ...(paid ? [] : [{ ritten: [{ ...oud, refunded: false, refundedAt: undefined, quote: 80 }] }])])
    assert.deepEqual(maand(bron, '2026'), []);
 }
});

/* Te laat geannuleerd: de vervoerder houdt de afgesproken kosten (kern/ervaring/leden/ritkosten.js). */
test('een rit met ingehouden kosten: dat deel blijft op de factuur en in de omzet, tot hij ook dat teruggeeft', async () => {
  const { w, v, credits } = await opzet({ factuur: false });
  const r = { ref: 'R1', supplierCode: 'Z', customerKey: 'k', quote: 40, paid: true, paidAt: '2026-10-31T12:00:00.000Z',
    ...terugVelden(OP), payTerugCenten: 3500, ritKosten: { soort: 'annuleren', centen: 500, at: OP, stand: 'betaald' } };
  w.db.data.rides = [r];
  await w.facturatie.boek({ soort: 'dienst', verkoperCode: 'Z', verkoperNaam: 'Zaak', koper: { codenaam: 'ALFA', naam: 'ALFA' },
    ref: 'R1', methode: 'rtg', betaald: true, regels: [{ omschrijving: 'Rit', aantal: 1, stuk: 40, btw: 9 }] });
  const maand = m => [...omzetposten({ code: 'Z' }, { ritten: [r] }, at => String(at).startsWith(m))].reduce((s, p) => s + p.bedrag, 0);
  assert.equal((await v.crediteerTerugbetaald()).creditnotas, 1);
  assert.equal((await v.crediteerTerugbetaald()).creditnotas, 0);
  assert.deepEqual([credits().map(c => c.totaal), maand('2026-10'), maand('2026-11')], [[-35], 40, -35]);
  Object.assign(r.ritKosten, { stand: 'terug', klaarAt: '2026-12-02T12:00:00.000Z' }); r.creditnota = { stand: 'open' };
  assert.equal((await v.crediteerTerugbetaald()).creditnotas, 1);
  assert.equal((await v.crediteerTerugbetaald()).creditnotas, 0);
  assert.deepEqual([credits().map(c => c.totaal).sort(), maand('2026-11'), maand('2026-12')], [[-35, -5], -35, -5]);
});

test('een rit die de vervoerder na de betaling teruggeeft, krijgt ook een creditnota', async () => {
  const { w, v, credits } = await opzet({ factuur: false });
  const o = { ref: 'M1', vervoerder: 'Z', ritTerug: { centen: 2500, at: OP, reden: 'x', creditnota: { stand: 'open' } } };
  w.db.data.mobOpdrachten = [o, { ref: 'M2', vervoerder: 'Z' }];
  await w.facturatie.boek({ soort: 'dienst', verkoperCode: 'Z', verkoperNaam: 'Zaak', koper: { codenaam: 'ALFA', naam: 'ALFA' },
    ref: 'M1', methode: 'rtg', betaald: true, regels: [{ omschrijving: 'Rit', aantal: 1, stuk: 25, btw: 9 }] });
  assert.equal((await v.crediteerTerugbetaald()).creditnotas, 1);
  assert.equal((await v.crediteerTerugbetaald()).creditnotas, 0);
  assert.deepEqual([credits().map(c => c.totaal), o.ritTerug.creditnota.stand], [[-25], 'klaar']);
});

test('prijsverschil, ingehouden kosten en herhaling: samen nooit meer credit dan de factuur', async () => {
  const { nogTerugCenten, bonTerug, ingehoudenCenten } = require('../server/kern/pay/bonterug');
  const { w, v, meldingen, credits, btw } = await opzet({ factuur: false });
  const r = { ref: 'R2', supplierCode: 'Z', customerKey: 'k', customerCodename: 'ALFA', quote: 40, total: 40, paid: true,
    paidAt: '2026-10-31T12:00:00.000Z', payBetaaldCenten: 4000, items: [{ id: 'rit', name: 'Rit', qty: 1, price: 40 }] };
  w.db.data.rides = [r];
  await w.facturatie.boek({ soort: 'dienst', verkoperCode: 'Z', verkoperNaam: 'Zaak', koper: { codenaam: 'ALFA', naam: 'ALFA' },
    ref: 'R2', methode: 'rtg', betaald: true, regels: [{ omschrijving: 'Rit', aantal: 1, stuk: 40, btw: 9 }] });
  const m = meldingen.meld({ codenaam: 'ALFA', supplierCode: 'Z', ref: 'R2', itemId: 'rit', aantal: 1, omschrijving: 'Rit',
    betaaldCenten: 4000, gezienCenten: 3700 }).melding;
  meldingen.erken(m.id, 'Z'); meldingen.zetRecht(m.id);
  await v.verrekenPrijsgarantie(); await v.crediteerPrijsverschil();
  assert.equal(nogTerugCenten(r), 3700, 'drie euro is al terug');
  const geboekt = [], pay = { terugZaak: async x => { geboekt.push(x.centen); return { ok: true, terugCenten: x.centen }; } };
  assert.ok(!(await bonTerug(pay, r, 'Rit, min de afgesproken kosten', 500)).error);
  Object.assign(r, terugVelden(OP), { ritKosten: { soort: 'annuleren', centen: 500, at: OP, stand: 'betaald' } });
  const ronde = async () => { await v.crediteerPrijsverschil(); await v.crediteerTerugbetaald(); };
  const samen = () => Math.round(credits().reduce((n, c) => n - c.totaal * 100, 0));
  await ronde(); await ronde();
  assert.deepEqual([geboekt, samen(), ingehoudenCenten(r)], [[3200], 3500, 500], 'factuur min de credits is precies wat de vervoerder houdt');
  Object.assign(r.ritKosten, { stand: 'terug', klaarAt: '2026-12-02T12:00:00.000Z' }); r.creditnota = { stand: 'open' };
  await ronde(); await ronde();
  r.creditnota = { stand: 'open' }; await ronde();
  assert.deepEqual([samen(), btw(), credits().length], [4000, 0, 3], 'tot op de cent de factuur, en geen vierde stuk');
});
