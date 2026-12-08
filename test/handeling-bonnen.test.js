'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const maak = require('../server/bedrijf/handeling-bonnen');
function lees(g, body = {}) {
  const res = { code: 200, status(n) { this.code = n; return this; }, json(b) { this.body = b; return this; } };
  maak({ werkPoort: () => g })({ body }, res);
  return res;
}
const bon = (id, lidId, handeling = 'taak.maak') => ({ id, planId: id, lidId, handeling, gelukt: true });
test('boncontrole schrijft niets, ook als er nooit een bonnenla bestond', () => {
  const g = { w: {}, l: { id: 'a' }, rechten: ['project'] };
  const r = lees(g, { planId: 'bestaat-niet' });
  assert.equal(r.body.uitkomst, 'onbekend'); assert.equal(r.body.aantal, 0);
  assert.deepEqual(g.w, {});
  for (const planId of [null, {}, [], '', '../anders', 'a'.repeat(121)]) {
    assert.equal(lees(g, { planId }).code, 400);
    assert.deepEqual(g.w, {});
  }
});
test('bonnen en aantallen volgen eigendom en actuele rechten, niet het bewaarde recht', () => {
  const g = { w: { actiebonnen: [bon('een', 'a'), bon('twee', 'b'),
    { ...bon('drie', 'a', 'regel.zet'), recht: 'project' }, bon('vier', 'a', 'toString')] },
    l: { id: 'a' }, rechten: ['project'] };
  assert.deepEqual(lees(g).body.bonnen.map(b => b.id), ['een']);
  assert.equal(lees(g, { planId: 'twee' }).body.uitkomst, 'onbekend');
  g.rechten = [];
  assert.equal(lees(g, { planId: 'een' }).body.uitkomst, 'onbekend');
  assert.deepEqual(lees(g).body.kan, []);
  g.rechten = ['project', 'werkruimte'];
  assert.equal(lees(g).body.aantal, 3);
  assert.equal(lees(g, { planId: 'twee' }).body.uitkomst, 'onbekend');
  g.alleenLezen = true;
  assert.deepEqual(lees(g).body.kan, []);
  assert.equal(lees(g).body.aantal, 3, 'alleen-lezen verhindert geen bevoegde boninzage');
});
test('oude bonnen blijven leesbaar maar zijn geen bewijs voor een nieuw plan', () => {
  const oud = bon('oud', 'a'); delete oud.planId;
  const g = { w: { actiebonnen: [oud] }, l: { id: 'a' }, rechten: ['project'] };
  assert.equal(lees(g).body.aantal, 1);
  assert.equal(lees(g, { planId: 'oud' }).body.uitkomst, 'onbekend');
});
