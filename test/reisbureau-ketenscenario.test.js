'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const S = require('../server/kern/reisbureau-ketenscenario');
const { berichtHash } = require('../server/lib/zegel');
const o = { hash: 'OFF-HASH', onderdelen: [{ id: 'a', centen: 10001, verschuldigdCenten: 8001 }, { id: 'b', centen: 500, verschuldigdCenten: 0 }] };
const v = { id: 'VRAAG', soort: 'annulering', onderdelen: ['a', 'b'] };
const invoer = () => ({ regels: [{ id: 'b', terugAanReizigerCenten: 500, verminderingLeverancierCenten: 0 },
  { id: 'a', terugAanReizigerCenten: 10001, verminderingLeverancierCenten: 8001 }] });
test('centvaste, gehashte scenario-opbouw en beperkte klantprojectie', () => {
  const b = invoer(); b.uitgevoerd = true; b.regels[0].geheim = 'niet bewaren';
  const r = S.controle(b, v, o, 'voorstel'); assert.equal(r.ok, true);
  const { hash, ...grond } = r.berekening; assert.equal(hash, berichtHash(grond));
  assert.equal(grond.terugAanReizigerCenten, 10501); assert.equal(grond.verminderingLeverancierCenten, 8001);
  assert.equal(grond.status, 'voorstel-niet-uitgevoerd'); assert.equal(grond.uitgevoerd, undefined);
  assert.deepEqual(grond.regels.map(p => p.id), ['a', 'b']);
  assert.equal(JSON.stringify(S.publiek(r.berekening)).includes('Leverancier'), false);
  assert.deepEqual(S.verkoper(r.berekening), r.berekening);
  assert.equal(r.berekening.regels[1].geheim, undefined);
});
for (const [naam, wijzig] of [
  ['ontbrekende regel', b => b.regels.pop()], ['dubbele regel', b => { b.regels[0] = b.regels[1]; }],
  ['vreemd onderdeel', b => { b.regels[0].id = 'vreemd'; }],
  ['refund groter dan verkoop', b => { b.regels[1].terugAanReizigerCenten = 10002; }],
  ['vermindering groter dan schuld', b => { b.regels[1].verminderingLeverancierCenten = 8002; }],
  ['negatief', b => { b.regels[0].terugAanReizigerCenten = -1; }],
  ['breuk', b => { b.regels[0].terugAanReizigerCenten = 1.5; }],
  ['string', b => { b.regels[0].terugAanReizigerCenten = '1'; }],
  ['onbekend bedrag', b => { delete b.regels[1].verminderingLeverancierCenten; }]
]) test('scenario weigert ' + naam, () => { const b = invoer(); wijzig(b); assert.equal(S.controle(b, v, o, 'voorstel').status, 400); });
test('geen scenario bij wijziging of toelichting; legacyantwoord blijft geldig', () => {
  assert.equal(S.controle(invoer(), { ...v, soort: 'wijziging' }, o, 'voorstel').status, 400);
  assert.equal(S.controle(invoer(), v, o, 'toelichting').status, 400);
  assert.equal(S.controle(undefined, v, o, 'voorstel').ok, true);
});
