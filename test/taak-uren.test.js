'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
function fixture() {
  const w = { taken: { a: { id: 'a', projectId: 'p' }, b: { id: 'b', projectId: 'p' } } };
  const g = { w, l: { id: 'mens', naam: 'Schrijver' }, rechten: ['project', 'geld.goedkeuren'] };
  const ander = { ...g, l: { id: 'controleur', naam: 'Controleur' } };
  const u = require('../server/bedrijf/taak-uren')({ crypto, nu: () => '2026-12-12T12:00:00Z', dag: () => '2026-12-12', log() {}, save() {} });
  const b = { taakId: 'a', minuten: 120, datum: '2026-12-12', factureerbaar: true, omschrijving: 'Advies' };
  return { w, g, ander, u, b };
}
test('persoon, daglimiet en expliciete factureerbaarheid worden getoetst over alle taken', () => {
  const { g, u, b } = fixture();
  for (const delta of [{ minuten: 1.5 }, { minuten: 0 }, { datum: '2026-02-31' }, { datum: '2026-12-13' }, { factureerbaar: null }]) assert.ok(u.schrijf(g, { ...b, ...delta }).error);
  assert.equal(u.schrijf(g, { ...b, minuten: 1400 }).ok, true);
  assert.equal(u.schrijf(g, { ...b, taakId: 'b', minuten: 41 }).status, 409);
  assert.equal(u.schrijf({ ...g, directie: true }, b).status, 403);
});
test('tweede persoon beoordeelt; correctie bewaart historie en vraagt nieuwe goedkeuring', () => {
  const { g, ander, u, b, w } = fixture(), r = u.schrijf(g, b).regel;
  const wijzig = { taakId: 'a', regelId: r.id, versie: 1, handeling: 'goedkeuren', reden: 'Werk gecontroleerd' };
  assert.equal(u.wijzig(g, wijzig).status, 403);
  assert.equal(u.wijzig(ander, wijzig).ok, true); assert.equal(r.status, 'goedgekeurd');
  assert.equal(u.wijzig(g, { ...b, ...wijzig, versie: 2, handeling: 'correctie', minuten: 90, reden: 'Pauze verwijderd' }).ok, true);
  assert.equal(r.status, 'ingediend'); assert.equal(r.historie.length, 2);
  assert.equal(r.historie[1].minuten, 120); assert.equal(w.taken.a.uren, 1.5);
  assert.equal(u.wijzig(ander, { ...wijzig, versie: 2 }).status, 409);
  assert.equal(u.wijzig(ander, { ...wijzig, versie: 3 }).ok, true);
  const link = require('../server/bedrijf/taak-uren-factuur');
  const gekozen = link.kies(w, 'p', [r.id]); assert.equal(gekozen.ok, true);
  assert.equal(link.kies(w, 'ander-project', [r.id]).status, 409);
  assert.equal(link.kies(w, 'p', [r.id, r.id]).status, 400);
  link.verbind(w, gekozen.regels, 'FACTUUR');
  assert.equal(link.kies(w, 'p', [r.id]).status, 409);
  assert.equal(u.wijzig(g, { ...b, ...wijzig, versie: r.versie, handeling: 'correctie' }).status, 409);
});
test('enkele minuten blijven precies genoeg voor de bestaande projectkostensom', () => {
  const { g, u, b, w } = fixture(); u.schrijf(g, { ...b, minuten: 5 });
  const model = require('../server/bedrijf/projectbeeld')({ dag: () => '2026-12-12', KOLOMMEN: [], WERKVORMEN: [] });
  const beeld = model.voortgang(w, { id: 'p', uurtariefCenten: 6000 });
  assert.equal(beeld.kostenCenten, 500);
});
