'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const reken = require('../server/bedrijf/ondernemen-milieu');
const b = { hoeveelheid: 125, eenheid: 'kWh', factor: 0.3, factorEenheid: 'kg CO2e/kWh', meetwijze: 'gemeten', meetdatum: '2026-12-01',
  meetbron: 'Meter A', factorBron: 'Eigen factorblad', factorVersie: '2026.1', bereik: 'Alleen gebruikte elektriciteit' };
test('hoeveelheid, factorversie en bereik reizen mee; ontbrekend is geen nul', () => {
  const r = reken(b); assert.equal(r.berekening.kgCO2e, 37.5); assert.equal(r.berekening.factorVersie, '2026.1');
  assert.match(r.berekening.let, /niet onafhankelijk gevalideerd/);
  assert.equal(reken().berekening, null); assert.equal(reken({ ...b, hoeveelheid: 0 }).berekening.kgCO2e, 0);
  for (const delta of [{ factor: null }, { hoeveelheid: null }, { factor: -1 }, { factor: Infinity }, { hoeveelheid: 1e15 },
    { factorEenheid: 'kg CO2e/km' }, { factorVersie: '' }, { meetbron: '' }, { bereik: '' }, { meetdatum: '2026-02-31' }, { meetwijze: 'aangenomen-waarheid' }])
    assert.ok(reken({ ...b, ...delta }).error);
});
test('scenario en emissieberekening veranderen bron of invoer niet en blijven afzonderlijke maten', () => {
  const scenario = require('../server/bedrijf/ondernemen-scenario');
  const p = { bronVersie: 'v1', geld: { valuta: 'EUR', decimalen: 2, bekendeKostenMinor: 1000, onbekend: [], voorstelMinor: 5000, ruimteNaBekendeKostenMinor: 4000 } };
  const invoer = { bronVersie: 'v1', prijsMinor: 5000, uurtariefMinor: 2000, overigeKostenMinor: 100, minuten: 60, inkoopWijzigingBp: 0, milieu: b };
  const voor = JSON.stringify({ p, invoer }), r = scenario(p, invoer);
  assert.equal(r.uitkomst.ruimteMinor, 1900); assert.equal(r.milieu.kgCO2e, 37.5);
  assert.equal(JSON.stringify({ p, invoer }), voor);
  assert.deepEqual(scenario(p, invoer), r);
});
