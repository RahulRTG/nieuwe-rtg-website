'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const maak = require('../server/kern/bank/entiteit-afschrift');
const rekening = { iban: 'NL-RTG-E1', codenaam: 'entiteit:E1' };
const boeking = extra => ({ id: 'B1', van: 'extern:bank', naar: rekening.iban, centen: 10000,
  at: Date.parse('2026-01-01T10:00:00Z'), soort: 'sepa', ref: 'R1', oms: 'Ontvangst', ...extra });
function fixture({ regels = [], saldo = 0, rekeningen = { [rekening.iban]: rekening } } = {}) {
  let gelezen = 0;
  const bron = { rekeningen, regels, saldo };
  const bank = maak({ lezen: { rekeningen: () => { gelezen++; return bron.rekeningen; },
    grootboek: () => { gelezen++; return bron.regels; } }, saldoVan: iban => {
      assert.equal(iban, rekening.iban); gelezen++; return bron.saldo;
    } });
  return { bron, gelezen: () => gelezen, lees: args => bank.entiteitBoekhoudAfschrift({
    entiteitId: 'E1', van: '2026-01-01', tot: '2026-01-31', ...args }) };
}
function onvolledig(uit) {
  assert.equal(uit.beschikbaar, true);
  assert.equal(uit.compleet, false);
  assert.equal(uit.beginMinor, null);
  assert.equal(uit.eindMinor, null);
}

test('nummer- en ISO-tijdstippen vormen dezelfde UTC-periode met begin- en eindsaldo', () => {
  const regels = [boeking(), boeking({ id: 'B2', van: rekening.iban, naar: 'extern:leverancier', centen: 3000,
    at: '2026-01-31T23:30:00-01:00' }), boeking({ id: 'B3', van: rekening.iban, naar: 'extern:leverancier',
    centen: 2000, at: '2026-01-31T23:59:59.999Z' })];
  const f = fixture({ regels, saldo: 5000 }), voor = structuredClone(f.bron);
  const uit = f.lees({ van: '2026-01-31' });
  assert.equal(uit.beschikbaar, true); assert.equal(uit.compleet, true);
  assert.equal(uit.beginMinor, 10000); assert.equal(uit.eindMinor, 8000);
  assert.deepEqual(uit.regels, [{ id: 'B3', datum: '2026-01-31', mutatieMinor: -2000,
    geldig: true, soort: 'sepa', omschrijving: 'Ontvangst', referentie: 'R1', tegenrekening: 'extern:leverancier' }]);
  assert.match(uit.uitleg, /geen externe afwikkeling/);
  assert.equal(f.lees({ van: '2026-02-01', tot: '2026-02-01' }).eindMinor, 5000);
  assert.deepEqual(f.bron, voor);
});

test('een lege eigen rekening is nul; onbekende saldi worden geen nulbewijs', () => {
  const uit = fixture().lees();
  assert.equal(uit.compleet, true); assert.equal(uit.beginMinor, 0); assert.equal(uit.eindMinor, 0);
  assert.deepEqual(uit.regels, []);
  for (const saldo of [1, null, undefined, '0', NaN, Infinity, 0.1]) {
    const f = fixture(); f.bron.saldo = saldo; onvolledig(f.lees());
  }
});

test('null, coercies en ongeldige kalendertijd worden nooit 1970 of een andere geldige boekingsdag', () => {
  for (const at of [undefined, null, false, true, '', ' ', [], {}, '2026-01-01', '2026-02-30T00:00:00Z',
    '2026-01-01T24:00:00Z', '2026-01-01T12:00:00', '2026-01-01T12:60:00Z', NaN, Infinity, 0.5, 9e15]) {
    const uit = fixture({ regels: [boeking({ at })], saldo: 10000 }).lees();
    onvolledig(uit);
    assert.equal(uit.regels.length, 1);
    assert.equal(uit.regels[0].datum, null);
    assert.equal(uit.regels[0].geldig, false);
  }
  const epoch = fixture({ regels: [boeking({ at: 0 })], saldo: 10000 }).lees({ van: '1970-01-01', tot: '1970-01-01' });
  assert.equal(epoch.compleet, true, 'expliciete epoch-milliseconden zijn wel een tijdstip');
  assert.equal(epoch.regels[0].datum, '1970-01-01');
});

test('ontbrekende entiteit en ongeldige periode lezen geen rekeninggegevens', () => {
  for (const args of [{ entiteitId: undefined }, { entiteitId: null }, { entiteitId: '' }, { entiteitId: ' ' },
    { entiteitId: 1 }, { van: null }, { tot: undefined }, { van: '2026-02-30' }, { tot: '2025-12-31' }]) {
    const f = fixture({ regels: [boeking()], saldo: 10000 });
    const uit = f.lees(args);
    assert.equal(uit.beschikbaar, false); assert.equal(uit.compleet, false);
    assert.deepEqual(uit.regels, []); assert.equal(f.gelezen(), 0);
  }
});

test('verkeerde, dubbele of kruislings geregistreerde entiteit geeft geen eigen afschrift', () => {
  const kaarten = [
    { [rekening.iban]: { ...rekening, codenaam: 'entiteit:E2' } },
    { verkeerd: rekening },
    { [rekening.iban]: rekening, ander: { iban: 'ander', codenaam: rekening.codenaam } },
    { [rekening.iban]: rekening, ander: { iban: rekening.iban, codenaam: 'entiteit:E2' } }
  ];
  for (const rekeningen of kaarten) {
    const f = fixture({ rekeningen, regels: [boeking()], saldo: 10000 });
    const uit = f.lees();
    assert.equal(uit.beschikbaar, false); assert.equal(uit.compleet, false);
    assert.deepEqual(uit.regels, []); assert.equal(f.gelezen(), 1);
  }
});

test('een geraakte globale weergavecap blijft onvolledig, ook wanneer eigen regels aansluiten', () => {
  const andere = boeking({ id: 'anders', van: 'extern:bank', naar: 'NL-ANDER' });
  const regels = Array(99998).fill(andere).concat(boeking());
  assert.equal(fixture({ regels, saldo: 10000 }).lees().compleet, true);
  onvolledig(fixture({ regels: [...regels, andere], saldo: 10000 }).lees());
});

test('fout buiten de opgevraagde maand en saldoafwijking blokkeren volledige historie', () => {
  onvolledig(fixture({ regels: [boeking()], saldo: 9999 }).lees());
  onvolledig(fixture({ regels: [boeking(), boeking({ id: 'B2', at: '2026-03-01T12:00:00Z', centen: '10000' })], saldo: 10000 }).lees());
  for (const extra of [{ id: undefined }, { id: '' }, { centen: -10000 }, { centen: 0 }, { centen: 0.5 },
    { centen: Number.MAX_SAFE_INTEGER + 1 }, { van: rekening.iban }, { naar: null }]) {
    onvolledig(fixture({ regels: [boeking(extra)], saldo: 0 }).lees());
  }
  onvolledig(fixture({ regels: [boeking(), boeking()], saldo: 20000 }).lees());
  onvolledig(fixture({ regels: [boeking(), null], saldo: 10000 }).lees());
});

test('onveilige tussen- of periodesaldi worden niet door een later sluitend totaal verborgen', () => {
  const regels = [boeking({ id: 'B1', centen: Number.MAX_SAFE_INTEGER, at: '2025-12-31T12:00:00Z' }),
    boeking({ id: 'B2', centen: 1, at: '2025-12-31T13:00:00Z' }),
    boeking({ id: 'B3', van: rekening.iban, naar: 'extern:bank', centen: 2, at: '2026-01-02T12:00:00Z' })];
  onvolledig(fixture({ regels, saldo: Number.MAX_SAFE_INTEGER - 1 }).lees());
});

test('vreemde rekeningregels lekken niet en herhaald lezen verandert geen bron of volgorde', () => {
  const f = fixture({ regels: [boeking({ id: 'B2', centen: 2000, at: '2026-01-02T12:00:00Z' }), boeking(),
    boeking({ id: 'B3', van: 'NL-E2', naar: 'extern:bank', centen: 99999 })], saldo: 12000 });
  for (const r of f.bron.regels) Object.freeze(r);
  Object.freeze(f.bron.regels); Object.freeze(f.bron.rekeningen); Object.freeze(f.bron);
  const een = f.lees(), twee = f.lees();
  assert.equal(een.compleet, true);
  assert.deepEqual(een.regels.map(r => r.id), ['B1', 'B2']);
  assert.deepEqual(een, twee);
  assert.deepEqual(f.bron.regels.map(r => r.id), ['B2', 'B1', 'B3']);
});
