'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { controleer, GELDIG_MS } = require('../server/bedrijf/handeling-bevestiging');
const { nu } = require('../server/lib/klok');
function stand() {
  const plan = { id: 'P', handeling: 'taak.maak', werkruimte: 'W', lidId: 'L', token: 'geheim',
    at: new Date(nu() - 1000).toISOString() };
  const g = { w: { code: 'W', handelplannen: { P: plan } }, l: { id: 'L' }, rechten: ['project'] };
  return { g, plan };
}
test('bestaande eigenaar kan een actueel plan bevestigen zonder mutatie door de controle', () => {
  const s = stand(), voor = structuredClone(s);
  assert.deepEqual(controleer(s.g, s.plan, 'geheim'), { ok: true });
  assert.deepEqual(s, voor);
});
test('verkeerde persoon, werkruimte en vervangen plan krijgen geen uitvoerrecht', () => {
  for (const wijzig of [s => { s.g.l.id = 'ander'; }, s => { s.g.w.code = 'ander'; },
    s => { s.g.w.handelplannen.P = { ...s.plan }; }, s => { s.g.l = null; },
    s => { s.g.alleenLezen = true; }]) {
    const s = stand(); wijzig(s); const voor = structuredClone(s);
    const r = controleer(s.g, s.plan, 'geheim');
    assert.equal(r.ok, false); assert.equal(r.verbruiken, false); assert.deepEqual(s, voor);
  }
});
test('bevestiging moet de echte tekenreeks zijn, geen coercie of lege code', () => {
  for (const code of ['', undefined, 'fout', ['geheim'], { toString: () => 'geheim' }, true]) {
    const s = stand(); assert.equal(controleer(s.g, s.plan, code).status, 400);
  }
  const s = stand(); s.plan.token = '';
  assert.equal(controleer(s.g, s.plan, '').status, 400);
});
test('verlopen, ongeldige en toekomstige tijdstippen geven geen permanent plan', () => {
  for (const at of ['onleesbaar', undefined, new Date(nu() - GELDIG_MS - 1000).toISOString(),
    new Date(nu() + GELDIG_MS).toISOString()]) {
    const s = stand(); s.plan.at = at;
    const r = controleer(s.g, s.plan, 'geheim');
    assert.equal(r.status, 409); assert.equal(r.verbruiken, true);
    assert.equal(s.g.w.handelplannen.P, s.plan, 'alleen de commitbezitter verbruikt');
  }
});
test('actuele rechten en uitsluitend eigen geregistreerde werkwoorden bepalen uitvoering', () => {
  const s = stand(); s.g.rechten = [];
  const r = controleer(s.g, s.plan, 'geheim');
  assert.equal(r.status, 403); assert.equal(r.body.recht, 'project'); assert.equal(r.verbruiken, true);
  for (const handeling of ['constructor', '__proto__', 'onbekend']) {
    const x = stand(); x.plan.handeling = handeling;
    assert.equal(controleer(x.g, x.plan, 'geheim').status, 409);
  }
  assert.equal(controleer(s.g, null, 'geheim').status, 404);
});
