'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { maakGegevenspoort } = require('../server/kern/gegevenspoort');
const { maakDoelpoort } = require('../server/kern/identiteit/doelpoort');
const sessie = { key: 'user-7', account: { id: 7, verified: 'verified' } };
function keten(doelpoort) {
  let lezingen = 0;
  const poort = maakGegevenspoort({ doelpoort,
    accounts: { phoneOf() { lezingen++; return '0600000000'; } },
    getMemberState() { lezingen++; return { adres: 'PRIVE-ADRES' }; } });
  return { poort, lezingen: () => lezingen };
}
for (const [naam, voorziening] of [
  ['ontbrekende aansluiting', undefined],
  ['onbereikbare autorisatie', { vereis() { throw new Error('PRIVE-DIAGNOSE'); } }],
  ['niet-positieve autorisatie', { vereis: () => false }],
  ['onbekend doel', { vereis(key, doel, gegevens) { return maakDoelpoort({}).vereis(key, 'onbekend', gegevens); } }],
  ['verkeerd gegevensdoel', { vereis(key, doel, gegevens) { return maakDoelpoort({}).vereis(key, 'inloggen', gegevens); } }]
]) test(naam + ' stopt operationele gegevenslezing en routevoortzetting', () => {
  const k = keten(voorziening);
  let antwoord;
  const res = { status(n) { this.code = n; return this; }, json(body) { antwoord = body; } };
  assert.equal(k.poort.stop({ session: sessie }, res, 'bezorging'), true);
  assert.equal(res.code, 403);
  assert.equal(k.lezingen(), 0);
  assert.doesNotMatch(JSON.stringify(antwoord), /PRIVE/);
});
test('onbekende handeling is geen lege eisenlijst', () => {
  const k = keten(maakDoelpoort({}));
  for (const soort of ['', 'onbekend', '__proto__', 'constructor']) {
    assert.equal(k.poort.poort(sessie, soort).status, 403);
  }
  assert.equal(k.lezingen(), 0);
});
test('leveringsdoel wordt echt gemeten en leest pas daarna het noodzakelijke dossier', () => {
  const doelpoort = maakDoelpoort({});
  const k = keten(doelpoort);
  assert.equal(k.poort.poort(sessie, 'bezorging'), null);
  assert.equal(doelpoort.meter().tellers.toegestaan, 2);
  assert.equal(k.lezingen(), 2);
  assert.equal(k.poort.poort(null, 'bezorging').status, 403);
});
test('een positief doel vervangt geen ontbrekende gegevens', () => {
  const poort = maakGegevenspoort({ doelpoort: maakDoelpoort({}),
    accounts: { phoneOf: () => null }, getMemberState: () => ({}) });
  const r = poort.poort(sessie, 'bezorging');
  assert.equal(r.status, 428);
  assert.deepEqual(r.ontbreekt.map(v => v.veld), ['telefoon', 'adres']);
});
