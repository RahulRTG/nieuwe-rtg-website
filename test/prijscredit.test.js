/* DE BOEKHOUDING NA EEN PRIJSVERSCHIL: omzet, btw en de factuur van het lid dalen mee.

   Twee tellingen moeten het weten: het maandoverzicht telt verkopen
   (kern/fiscaal/omzetposten.js) en de btw-aangifte telt facturen. De facturen komen hier
   uit de echte factuurmotor (test/lib/commissiehuis.js).

   Draai los: node --test test/prijscredit.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { huis } = require('./lib/commissiehuis');
const { maakPrijsmeldingen } = require('../server/kern/commercie/prijsmelding');
const { maakVerrekening } = require('../server/kern/commercie/verrekening');
const { omzetposten } = require('../server/kern/fiscaal/omzetposten');

const ITEMS = [{ id: 'a', name: 'Soep', qty: 1, price: 10.9 }, { id: 'b', name: 'Ramen', qty: 2, price: 21.8 }];
async function opzet({ factuur = true } = {}) {
  const w = huis(), nu = () => w.klok;
  const o = w.bestel({ ref: 'V1', items: ITEMS, total: 54.5, paidAt: '2026-10-31T12:00:00.000Z' });
  w.boekFactuur = () => w.facturatie.boek({ soort: 'verkoop', verkoperCode: 'Z', verkoperNaam: 'Zaak', koper: { codenaam: 'ALFA', naam: 'ALFA' },
    ref: 'V1', methode: 'rtg', betaald: true, regels: ITEMS.map(i => ({ omschrijving: i.name, aantal: i.qty, stuk: i.price, btw: 9 })) });
  if (factuur) assert.ok(!(await w.boekFactuur()).error);
  const meldingen = maakPrijsmeldingen({ db: w.db, save() {}, nu });
  const v = maakVerrekening({ db: w.db, save() {}, nu, prijsmeldingen: meldingen, facturatie: () => w.facturatie,
    rekLid: k => 'lid:' + k, rekPartner: c => 'partner:' + c, boekAsync: async b => ({ ok: true, boeking: { id: 'b-' + b.ref } }) });
  const m = meldingen.meld({ codenaam: 'ALFA', supplierCode: 'Z', ref: 'V1', itemId: 'b', aantal: 2, omschrijving: 'Ramen',
    betaaldCenten: 4360, gezienCenten: 3270 }).melding;
  meldingen.erken(m.id, 'Z'); meldingen.zetRecht(m.id);
  await v.verrekenPrijsgarantie();
  const omzet = maand => Math.round([...omzetposten({ code: 'Z' }, { orders: w.db.data.orders }, at => String(at).startsWith(maand))]
    .reduce((s, p) => s + p.bedrag * 100, 0)) / 100;
  return { w, o, v, omzet, credits: () => w.db.data.facturen.filter(f => f.documentSoort === 'creditnota') };
}

test('de omzet daalt in de maand van betalen, niet in de afgesloten maand', async () => {
  const { w, o, omzet } = await opzet();
  assert.deepEqual([omzet('2026-10'), omzet('2026-11')], [54.5, -10.9]);
  const post = [...omzetposten({ code: 'Z' }, { orders: [o] }, at => at.startsWith('2026-11'))][0];
  assert.equal(post.item.name, 'Ramen', 'het gerecht zelf, want daar hangt het btw-tarief aan');
  Object.assign(o, { refunded: true, refundedAt: '2026-12-05T12:00:00.000Z' });
  assert.deepEqual([omzet('2026-10'), omzet('2026-11'), omzet('2026-12')], [54.5, -10.9, -43.6], 'samen precies nul');
  assert.equal(w.db.data.orders.length, 1);
});

test('een boeking daalt op dezelfde manier', () => {
  const b = { supplierCode: 'Z', paid: true, price: 100, paidAt: '2026-10-05T12:00:00Z', prijsverschillen: [{ centen: 1500, op: '2026-11-05T12:00:00Z' }] };
  assert.deepEqual([...omzetposten({ code: 'Z' }, { boekingen: [b] }, () => true)].map(p => [p.cat, p.bedrag]), [['dienst', 100], ['dienst', -15]]);
});

test('de factuur krijgt een creditnota op de juiste regel, een keer', async () => {
  const { v, credits, w } = await opzet();
  assert.equal((await v.crediteerPrijsverschil()).creditnotas, 1);
  assert.equal((await v.crediteerPrijsverschil()).creditnotas, 0);
  const [c] = credits();
  assert.deepEqual([credits().length, c.totaal, c.btwBedrag, c.regels[0].omschrijving], [1, -10.9, -0.9, 'Ramen']);
  const f = w.db.data.facturen.find(x => x.id === c.creditVan.id);
  assert.equal(f.betaald, true, 'er staat niets open: het geld is al terug');
});

test('een kwijtgeraakt antwoord maakt geen tweede creditnota', async () => {
  const { v, credits, w } = await opzet();
  w.factuurAntwoordKwijt = true;
  assert.equal((await v.crediteerPrijsverschil()).mislukt, 1);
  w.factuurAntwoordKwijt = false;
  assert.deepEqual([(await v.crediteerPrijsverschil()).creditnotas, credits().length], [0, 1]);
  assert.ok(w.db.data.prijsmeldingen[0].creditnota.nummer);
});

test('zonder factuur wacht hij, en komt de creditnota zodra die er is', async () => {
  const { v, credits, w } = await opzet({ factuur: false });
  assert.deepEqual(await v.crediteerPrijsverschil(), { creditnotas: 0, wachten: 1, mislukt: 0 });
  await w.boekFactuur();
  assert.equal((await v.crediteerPrijsverschil()).creditnotas, 1);
  assert.equal(credits().length, 1);
});
