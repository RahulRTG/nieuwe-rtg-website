'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const maak = require('../server/bedrijf/handeling-afronding');
function omgeving() {
  let ids = 0;
  const plan = { id: 'plan', handeling: 'taak.maak', werkruimte: 'EEN', lidId: 'lid',
    door: 'Pia', bedoeling: 'maak taak Controle', samenvatting: 'Controle', at: '2026-12-08', velden: { titel: 'Controle' } };
  const g = { w: { code: 'EEN', handelplannen: { plan } }, l: { id: 'lid' }, rechten: ['project'] };
  const deps = { rid: () => 'id-' + ++ids, nu: () => '2026-12-08T12:00:00Z',
    log: (w, l, soort, id) => { (w.journaal ||= []).push({ lid: l.id, soort, id }); } };
  deps.voerUit = require('../server/bedrijf/handeling-uitvoering')({ ...deps, zetWie: () => {} });
  return { g, plan, deps, rond: maak(deps) };
}
test('bestaande domeinuitvoering, planverbruik, bon en journaal vormen één afronding', () => {
  const s = omgeving(), { uit, bon } = s.rond(s.g, s.plan);
  assert.equal(uit.ok, true);
  assert.equal(s.g.w.taken[uit.resultaat.id], uit.resultaat);
  assert.equal(s.g.w.actiebonnen[0], bon);
  assert.equal(bon.resultaat.id, uit.resultaat.id);
  assert.equal(bon.recht, 'project');
  assert.deepEqual(s.g.w.handelplannen, {});
  assert.deepEqual(s.g.w.journaal, [{ lid: 'lid', soort: 'handeling:taak.maak', id: uit.resultaat.id }]);
  const na = structuredClone(s.g.w);
  assert.equal(s.rond(s.g, s.plan).bon, null);
  assert.deepEqual(s.g.w, na);
});
test('vreemde context, vervangen plan en ingetrokken rechten veranderen niets', () => {
  for (const verander of [s => { s.g.w.code = 'TWEE'; }, s => { s.g.l.id = 'ander'; },
    s => { s.g.rechten = []; }, s => { s.g.alleenLezen = true; },
    s => { s.g.w.handelplannen.plan = { ...s.plan }; },
    s => { s.plan.handeling = 'constructor'; }]) {
    const s = omgeving(); verander(s); const voor = structuredClone(s.g.w);
    assert.equal(s.rond(s.g, s.plan).bon, null);
    assert.deepEqual(s.g.w, voor);
  }
});
test('afgewezen domeininvoer krijgt een eerlijke mislukte bon zonder taak', () => {
  const s = omgeving(); s.plan.velden.titel = '';
  const { uit, bon } = s.rond(s.g, s.plan);
  assert.equal(uit.status, 400); assert.equal(bon.gelukt, false);
  assert.equal(s.g.w.taken, undefined); assert.equal(bon.resultaat, null);
  assert.equal(s.g.w.handelplannen.plan, undefined);
});
test('bonnen blijven begrensd en niet-bevestigde andere plannen blijven staan', () => {
  const s = omgeving(); s.g.w.actiebonnen = Array.from({ length: 5000 }, (_, id) => ({ id }));
  const ander = s.g.w.handelplannen.ander = { id: 'ander' };
  const { bon } = s.rond(s.g, s.plan);
  assert.equal(s.g.w.actiebonnen.length, 5000); assert.equal(s.g.w.actiebonnen[0], bon);
  assert.equal(s.g.w.handelplannen.ander, ander);
});
test('een domeinconflict zonder verwijzing blijft volledig JSON-opslagbaar', () => {
  const s = omgeving();
  s.deps.voerUit = () => ({ ok: false, status: 409, reden: 'De regels zijn gewijzigd.' });
  const { uit, bon } = maak(s.deps)(s.g, s.plan);
  assert.equal(uit.status, 409);
  assert.equal(bon.gelukt, false);
  assert.equal(bon.resultaat, null);
  assert.equal(s.g.w.journaal[0].id, null);
  assert.deepEqual(JSON.parse(JSON.stringify(s.g.w)), s.g.w);
  assert.deepEqual(s.g.w.handelplannen, {});
});
test('ontbrekende of asynchrone uitslag levert geen actiebon op', () => {
  for (const uitslag of [undefined, Promise.resolve({ ok: true })]) {
    const s = omgeving(); s.deps.voerUit = () => uitslag;
    assert.throws(() => maak(s.deps)(s.g, s.plan), /synchroon/);
    assert.equal(s.g.w.handelplannen.plan, s.plan);
    assert.equal(s.g.w.actiebonnen, undefined);
  }
});
