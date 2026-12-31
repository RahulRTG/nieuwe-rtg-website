/* ZES PLEKKEN WAAR EEN STORING OF EEN TEKEN GELD, UREN OF EEN OPDRACHT KOSTTE (31 december 2026).
   Een retour telde als omzet erbij, het Z-rapport brak de avond om middernacht UTC, een
   herhaalde tik klokte iemand weer uit, een budget kon dubbel, een tweede kassa rekende een
   vooruitbetaalde tafel vol af, en een doos verloor zijn opdracht als de lijn wegviel.
   Draai los: node --test test/kritieke-punten.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const opzet = require('./eten-lus-helper');
const { maakFiscaal } = require('../server/kern/fiscaal');
const { btwSplit } = require('../server/kern/afgeleid');
const { bonomzet } = require('../server/kern/kassa/bonregels');
const rondEuro = n => Math.round(n * 100) / 100;
const Z = { code: 'K', type: 'horeca', country: 'NL', menu: [{ name: 'Sushi', station: 'keuken' }, { name: 'Sake', station: 'bar' }], settings: { land: 'NL' } };
const boek = data => maakFiscaal({ db: { data: { orders: [], posSales: {}, rides: [], boekingen: [], giftcards: [], klok: {}, reserveringen: [], verblijven: [], ...data }, capsVan: () => ['menu'] }, rondEuro, btwSplit });
const som = btw => rondEuro(btw.reduce((n, r) => n + r.omzet, 0));

test('een retour gaat van de omzet en de btw af, in het dagrapport en in de maand', () => {
  const at = new Date().toISOString(), items = [{ name: 'Sushi', qty: 1, price: 10 }];
  const f = boek({ posSales: { K: [{ total: 10, method: 'contant', items, at }, { total: -10, method: 'contant', retour: true, items, at }] } });
  const z = f.dagrapport(Z);
  assert.deepEqual([z.omzet, som(z.btw), z.betaalwijzen.contant], [0, 0, 0]);
  assert.equal(som(f.financeVoor(Z).btw), 0, 'ook de maandboekhouding komt op nul');
  // ZAKT OP: een retour met regels in twee btw-tarieven die niet precies op het totaal uitkomt
  const r = bonomzet({ total: -9.99, items: [{ name: 'Sushi', qty: 3, price: 2 }, { name: 'Sake', qty: 1, price: 4 }] });
  assert.ok(r.every(x => x.bedrag < 0)); assert.equal(rondEuro(r.reduce((n, x) => n + x.bedrag, 0)), -9.99);
  assert.deepEqual(f.shiftSamenvatting(Z).toppers, [], 'wat terugkwam is niet verkocht');
});

test('een terugbetaalde bestelling telt negatief op de dag van de terugbetaling', () => {
  const order = { supplierCode: 'K', paid: true, paidAt: '2026-05-10T12:00:00Z', refunded: true, refundedAt: '2026-05-12T12:00:00Z', items: [{ name: 'Sushi', qty: 2, price: 10 }] };
  const f = boek({ orders: [order] }), dag = d => { const z = f.dagrapport(Z, d); return [z.omzet, som(z.btw), z.bonnen, z.betaalwijzen.app || 0]; };
  assert.deepEqual([dag('2026-05-10'), dag('2026-05-11'), dag('2026-05-12')], [[20, 20, 1, 20], [0, 0, 0, 0], [-20, -20, 0, -20]]);
});

test('het Z-rapport houdt de avond bij elkaar, tot vijf uur lokale tijd', () => {
  const bon = at => ({ total: 5, method: 'contant', items: null, at });
  // 23:30, 00:30 en 04:59 horen bij 14 januari; 05:00 is de nieuwe dag
  const f = boek({ posSales: { K: ['2026-01-14T22:30:00Z', '2026-01-14T23:30:00Z', '2026-01-15T03:59:00Z', '2026-01-15T04:00:00Z'].map(bon) } });
  assert.deepEqual([f.dagrapport(Z, '2026-01-14').bonnen, f.dagrapport(Z, '2026-01-15').bonnen], [3, 1]);
});

test('een doos houdt zijn opdracht tot hij zegt dat hij hem heeft', () => {
  const data = { doosMetingen: [], doosOpdrachten: [{ id: 'b', doos: 'bar', actie: 'hulp', klaar: false }, { id: 'a', doos: 'bar', actie: 'reset', klaar: false }] };
  const w = require('../server/kern/afdelingen/bewaking/wereld')({ d: () => data, db: { data }, save() {}, audit() {}, nu: () => 'nu', lijst: x => x || [], crypto: require('node:crypto') });
  const eerst = w.opdrachtVoorDoos('bar', '');
  assert.deepEqual(w.opdrachtVoorDoos('bar', ''), eerst, 'het antwoord viel weg: dezelfde opdracht nog eens');
  assert.equal(data.doosOpdrachten.filter(o => o.klaar).length, 0);
  const daarna = w.opdrachtVoorDoos('bar', eerst.id);
  assert.notEqual(daarna.id, eerst.id); assert.equal(w.opdrachtVoorDoos('bar', daarna.id), null);
  // een oudere doos stuurt niets mee: ophalen is klaar
  data.doosOpdrachten.push({ id: 'c', doos: 'oud', actie: 'hulp', klaar: false });
  assert.deepEqual([w.opdrachtVoorDoos('oud'), w.opdrachtVoorDoos('oud')], [{ actie: 'hulp' }, null]);
});

test('een tweede kassa rekent een vooruitbetaalde tafel niet vol af terwijl de eerste bezig is', async () => {
  const klok = require('../server/lib/klok');
  const r = { id: 'r', supplierCode: 'K', status: 'aangekomen', tafel: 'T1', aanbetaling: { stand: 'betaald', centen: 2000, betaaldAt: 'x' } };
  const v = require('../server/kern/ervaring/tafel-verrekenen')({ reserveringen: () => [r], save() {}, vindTafel: () => r, zetTerug() {}, werkTerugAf: async () => {}, meldGeld() {}, bezet: x => klok.nu() - Date.parse(x.aanbetaling.verrekend.sinds) < 2 * 60000, nu: () => klok.datum().toISOString() });
  assert.equal(v.pakTegoed('K', 'T1', 5000, 'bon1').centen, 2000);
  assert.equal(v.pakTegoed('K', 'T1', 5000, 'bon1').centen, 2000, 'dezelfde bon mag door');
  for (const bon of ['bon2', undefined]) assert.equal(v.pakTegoed('K', 'T1', 5000, bon).weigering.status, 409);
  assert.equal(v.pakTegoed('K', 'T2', 5000, 'bon2').weigering, undefined, 'een andere tafel merkt niets');
  r.aanbetaling.verrekend.sinds = new Date(klok.nu() - 3 * 60000).toISOString();
  assert.equal(v.pakTegoed('K', 'T1', 5000, 'bon2').centen, 2000, 'na twee minuten mag een ander het afmaken');
});

test('inklokken, pauze en een budget: nog eens drukken na een storing doet niets extra', async () => {
  const o = await opzet({ naam: 'kritiek' });
  try {
    const p = (pad, b, t = o.MENS) => o.post(pad, b, t);
    const klok = actie => p('/api/staff/clock', { actie }), pauze = actie => p('/api/staff/pauze', { actie });
    if ((await klok('uit')).status !== 200) assert.fail('uitklokken');
    const [a, b] = [await klok('in'), await klok('in')];
    assert.deepEqual([a.body.actie, a.body.klok.open, b.body.actie, b.body.klok.open, b.body.herhaald], ['in', true, 'in', true, true]);
    await pauze('in'); const nog = await pauze('in');
    assert.deepEqual([nog.body.actie, nog.body.herhaald, !!nog.body.pauze.pauze], ['in', true, true]);
    await pauze('uit'); assert.equal((await pauze('uit')).body.herhaald, true);
    assert.equal((await klok('uit')).body.klok.open, false); assert.equal((await klok('uit')).body.klok.open, false);
    const budget = await p('/api/supplier/pay/budget', { aan: 'x', centen: 500 }, o.MGR);
    assert.deepEqual([budget.status, budget.body.code], [400, 'IDEM_NODIG']);
  } finally { await o.dicht(); }
});
