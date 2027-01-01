'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const tijdzone = require('../server/kern/tijdzone');
const { TE_KLEINE_GROEP } = require('../server/kern/bedrijfsmaat/poort');
const maakWeek = () => require('../server/kern/kantoor/metrics-week')({
  invoices: () => [], fondsAfdrachten: () => [], muntOntvangsten: () => []
});

test('kantoor rekent met acht huisgrenzen, ook boven de formattercachegrens', t => {
  const orders = Array.from({ length: 600 }, (_, i) => ({ supplierCode: 'Z' + i % 5,
    total: 1, paidAt: new Date(Date.parse('2026-07-16T10:00:00Z') + i * 1000).toISOString() }));
  const datumVan = tijdzone.datumVan;
  const teller = t.mock.method(tijdzone, 'datumVan', at => datumVan(at));
  const middernacht = tijdzone.middernacht;
  const grenzen = t.mock.method(tijdzone, 'middernacht', dag => middernacht(dag));
  const uit = maakWeek().weekEnStats(orders, [], [], Date.parse('2026-07-16T12:00:00Z'));
  assert.equal(uit.stats.omzetWeek, 600);
  assert.equal(uit.stats.aantalVandaag, 600);
  assert.equal(teller.mock.callCount(), 0, 'geen kalenderformatter per transactietijdstip');
  assert.equal(grenzen.mock.callCount(), 8, 'zeven huisdagen hebben acht echte middernachtgrenzen');
});

for (const [dag, voor, na] of [
  ['2026-01-16', '2026-01-15T22:59:59Z', '2026-01-15T23:00:00Z'],
  ['2026-03-29', '2026-03-28T22:59:59Z', '2026-03-28T23:00:00Z'],
  ['2026-10-25', '2026-10-24T21:59:59Z', '2026-10-24T22:00:00Z']
]) test('kantoor behoudt de Amsterdamse kalenderdag op ' + dag, () => {
  const orders = [voor, na].flatMap(at => Array.from({ length: 5 }, (_, i) => ({ at, supplierCode: 'Z' + i, total: 2 })));
  const ritten = [voor, na].map(at => ({ at, supplierCode: 'Z0', quote: 3 }));
  const uit = maakWeek().weekEnStats(orders, ritten, [], Date.parse(dag + 'T12:00:00Z'));
  assert.deepEqual(uit.week.slice(5).map(d => [d.date, d.omzet, d.aantal]),
    [[tijdzone.plusDagen(dag, -1), 13, 6], [dag, 13, 6]]);
  assert.equal(uit.stats.omzetWeek, 26);
});

test('de groepspoort blijft per dag en voor de week dicht bij een te kleine groep', () => {
  const orders = Array.from({ length: 5 }, (_, i) => ({ at: '2026-07-15T12:00:00Z', supplierCode: 'Z' + i, total: 10 }));
  const ritten = Array.from({ length: 4 }, (_, i) => ({ at: '2026-07-16T12:00:00Z', supplierCode: 'Z' + i, quote: 20 }));
  const uit = maakWeek().weekEnStats(orders, ritten, [], Date.parse('2026-07-16T13:00:00Z'));
  assert.deepEqual(uit.week.slice(5).map(d => [d.omzet, d.aantal]), [[50, 5], [null, null]]);
  assert.equal(uit.week[6].stand, TE_KLEINE_GROEP);
  assert.equal(uit.stats.omzetWeek, null);
  assert.equal(uit.stats.omzetStand, TE_KLEINE_GROEP);
  assert.deepEqual(uit.week.slice(0, 5).map(d => d.omzet), [0, 0, 0, 0, 0]);
  const eenZaak = maakWeek().weekEnStats(orders.map(o => ({ ...o, supplierCode: 'Z0' })), [], [], Date.parse('2026-07-16T13:00:00Z'));
  assert.equal(eenZaak.stats.omzetWeek, null, 'herhaalde transacties zijn geen verschillende zaken');
});

test('voorrang, ongeldige tijden en toekomstige of oude transacties behouden hun betekenis', () => {
  const at = '2026-07-16T12:00:00Z';
  const orders = Array.from({ length: 5 }, (_, i) => ({ at, supplierCode: 'Z' + i, total: 1 }));
  orders.push({ at, paidAt: 'rommel', total: 999 }, { at, paidAt: '', total: 2 },
    { at: '', total: 999 }, { total: 999 }, { at: '2026-07-09T12:00:00Z', total: 999 },
    { at: '2026-07-17T12:00:00Z', total: 999 });
  const ritten = [{ at: Date.parse(at), quote: 3 }, { at: new Date(at), quote: 4 }];
  const uit = maakWeek().weekEnStats(orders, ritten, [], Date.parse(at));
  assert.equal(uit.stats.omzetVandaag, 14);
  assert.equal(uit.stats.aantalVandaag, 8);
  assert.equal(uit.stats.omzetWeek, 14);
});

test('een volgend kantooroverzicht ziet gewijzigde inhoud en een nieuwe kalenderdag', () => {
  const m = maakWeek(), orders = Array.from({ length: 5 }, (_, i) => ({
    at: '2026-07-16T12:00:00Z', supplierCode: 'Z' + i, total: 1
  }));
  const voor = JSON.stringify(orders);
  assert.equal(m.weekEnStats(orders, [], [], Date.parse('2026-07-16T13:00:00Z')).stats.omzetVandaag, 5);
  assert.equal(JSON.stringify(orders), voor, 'het overzicht verandert zijn bron niet');
  orders[0].total = 6;
  const na = m.weekEnStats(orders, [], [], Date.parse('2026-07-17T13:00:00Z'));
  assert.equal(na.stats.omzetVandaag, 0);
  assert.equal(na.week[5].omzet, 10);
});
