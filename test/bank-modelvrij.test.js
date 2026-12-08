'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maak = require('../server/kern/bank/advies');

for (const stand of ['0', '1']) test('rekeningoverzicht gebruikt exacte eigen bronstanden, AI-uit=' + stand, async () => {
  const oud = process.env.RTG_AI_UIT;
  process.env.RTG_AI_UIT = stand;
  let modellen = 0;
  const gelezen = [];
  const bronnen = { a: { iban: 'A', codenaam: 'eigen', soort: 'betaal' },
    b: { iban: 'B', codenaam: 'eigen', soort: 'spaar' },
    c: { iban: 'C', codenaam: 'eigen', soort: 'betaal' },
    d: { iban: 'D', codenaam: 'ander', soort: 'spaar' } };
  const voor = JSON.stringify(bronnen);
  const bank = maak({ rekeningen: () => bronnen,
    saldoVan: iban => { gelezen.push(iban); return { A: 12345, B: 10000, C: -2345, D: 999999 }[iban]; },
    bankregie: { bankSpaarrenteBp: () => 175 },
    anthropic: { messages: { create: async () => { modellen++; throw Error('Verboden model'); } } } });
  try {
    const r = await bank.bankAdvies({ codenaam: 'eigen', opdracht: 'rekeningoverzicht' });
    assert.equal(r.handmatig, false); assert.equal(r.ai, false); assert.equal(r.werkkaart, null);
    assert.equal(r.totaalCenten, 20000); assert.equal(r.betaalPositiefCenten, 12345);
    assert.equal(r.spaarPositiefCenten, 10000); assert.equal(r.roodCenten, 2345);
    assert.equal(r.renteBp, 175); assert.equal(r.controles.negatieveStanden, 1);
    assert.deepEqual(gelezen, ['A', 'B', 'C'], 'geen lezing van andermans saldo en precies een lezing per rekening');
    assert.equal(JSON.stringify(bronnen), voor, 'geen mutatie');
    assert.doesNotMatch(JSON.stringify(r), /gezond|vul dit|zet een deel|bouwt vanzelf/i);
    assert.match(r.antwoord, /bevoegde mens/);
    const leeg = await bank.bankAdvies({ codenaam: 'onbekend', opdracht: 'rekeningoverzicht' });
    assert.deepEqual(leeg.rekeningen, []); assert.equal(leeg.totaalCenten, 0);
    for (const invoer of [{ opdracht: 'krediet' }, { opdracht: null },
      { opdracht: 'rekeningoverzicht', vraag: 'Maak geld over' }]) {
      assert.equal((await bank.bankAdvies({ codenaam: 'eigen', ...invoer })).status, 422);
    }
    assert.equal(modellen, 0);
  } finally { if (oud === undefined) delete process.env.RTG_AI_UIT; else process.env.RTG_AI_UIT = oud; }
});

test('ongeldige bron is geen berekend rekeningoverzicht; herstel leest nieuwe bron', async () => {
  let saldo = NaN;
  const bank = maak({ rekeningen: () => ({ a: { iban: 'A', codenaam: 'eigen', soort: 'betaal' } }),
    saldoVan: () => saldo, bankregie: { bankSpaarrenteBp: () => 100 } });
  const vraag = { codenaam: 'eigen', opdracht: 'rekeningoverzicht' };
  for (const fout of [NaN, Infinity, 1.5, '100', Number.MAX_SAFE_INTEGER + 1]) {
    saldo = fout;
    const r = await bank.bankAdvies(vraag);
    assert.equal(r.status, 422); assert.equal(r.totaalCenten, undefined);
  }
  saldo = 150;
  assert.equal((await bank.bankAdvies(vraag)).totaalCenten, 150);
});
