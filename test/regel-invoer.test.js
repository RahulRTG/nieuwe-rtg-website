'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { drempelCenten } = require('../server/bedrijf/regel-invoer');
const { versieVan } = require('../server/bedrijf/regelsimulatie');

test('regeldrempel weigert onleesbare, negatieve en coercerende invoer', () => {
  for (const waarde of [undefined, null, '', ' ', false, true, [], [5], {}, NaN, Infinity, -Infinity,
    'onbekend', 'Infinity', -0.001, -1, 100000000]) {
    assert.equal(drempelCenten(waarde), null, String(waarde));
  }
  for (const [waarde, centen] of [[0, 0], ['0', 0], [500, 50000], ['500.01', 50001], [5000.01, 500001]])
    assert.equal(drempelCenten(waarde), centen);
});

test('regelversie bindt werkruimte en valuta maar niet invoervolgorde of persoonsgegevens', () => {
  const a = { id: 'a', soort: 'contract', bovenCenten: 50000, eist: ['recht', 'geld.goedkeuren'] };
  const b = { id: 'b', soort: 'uitgave', bovenCenten: 500000, eist: ['recht'] };
  const w = { code: 'ruimte-a', valuta: 'EUR', regels: { a, b } };
  const voor = JSON.stringify(w);
  const versie = versieVan(w);
  assert.equal(versieVan({ ...w, regels: { b, a: { ...a, eist: [...a.eist].reverse(), door: 'andere naam' } } }), versie);
  for (const wijziging of [{ code: 'ruimte-b' }, { valuta: 'USD' }, { org: 'ander' },
    { regels: { a: { ...a, bovenCenten: 50100 }, b } }, { regels: { a: { ...a, land: 'BE' }, b } }])
    assert.notEqual(versieVan({ ...w, ...wijziging }), versie);
  assert.equal(JSON.stringify(w), voor);
});
