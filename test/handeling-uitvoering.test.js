'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const maak = require('../server/bedrijf/handeling-uitvoering');
function omgeving() {
  let ids = 0, regels = 0;
  const g = { w: { code: 'EEN' }, l: { id: 'lid', naam: 'Pia' }, rechten: ['project', 'service', 'werkruimte'], directie: false };
  const voer = maak({ rid: () => 'id-' + ++ids, nu: () => '2026-12-08T00:00:00Z',
    zetWie: (w, t, veld, naam) => { t[veld] = naam; },
    regelUitvoeren: () => { ++regels; return { ok: true }; } });
  const plan = { handeling: 'taak.maak', werkruimte: 'EEN', lidId: 'lid', door: 'Pia', velden: { titel: 'Een taak' } };
  return { g, voer, plan, tellers: () => ({ ids, regels }) };
}
test('de bestaande domeinuitvoerder schrijft taak en ticket in hun eigen opslag', () => {
  const s = omgeving();
  const taak = s.voer(s.g, s.plan);
  assert.equal(taak.ok, true); assert.equal(taak.resultaat, s.g.w.taken['id-1']);
  assert.equal(taak.resultaat.wie, 'Pia'); assert.equal(taak.resultaat.kolom, 'te doen');
  const ticket = s.voer(s.g, { ...s.plan, handeling: 'ticket.maak' });
  assert.equal(ticket.resultaat, s.g.w.tickets['id-2']); assert.equal(ticket.resultaat.status, 'open');
  assert.deepEqual(Object.keys(s.g.w).sort(), ['code', 'taken', 'tickets']);
});
test('onbekende en geërfde werkwoorden voeren niets uit', () => {
  for (const handeling of ['toString', '__proto__', 'constructor', 'bank.betaal', null, {}]) {
    const s = omgeving();
    assert.equal(s.voer(s.g, { ...s.plan, handeling }).status, 409);
    assert.deepEqual(s.g.w, { code: 'EEN' }); assert.deepEqual(s.tellers(), { ids: 0, regels: 0 });
  }
});
test('verkeerde actor, ingetrokken recht en alleen-lezen bereiken geen uitvoerder', () => {
  for (const wijzig of [s => { s.plan.lidId = 'ander'; }, s => { s.g.rechten = []; },
    s => { s.g.alleenLezen = true; }, s => { s.g.l = null; }]) {
    const s = omgeving(); wijzig(s);
    const uit = s.voer(s.g, s.plan); assert.equal(uit.status, 403);
    assert.deepEqual(s.g.w, { code: 'EEN' }); assert.deepEqual(s.tellers(), { ids: 0, regels: 0 });
  }
});
test('invoer is begrensd; geen extra bedrijfsvelden of ongeldige titel', () => {
  for (const velden of [null, [], {}, { titel: 7 }, { titel: ' ' }, { titel: 'x'.repeat(121) },
    { titel: 'regel\nregel' }, { titel: 'Taak', wie: 'ander' }, { titel: 'Taak', projectId: 'vreemd' }]) {
    const s = omgeving();
    assert.equal(s.voer(s.g, { ...s.plan, velden }).status, 400);
    assert.deepEqual(s.g.w, { code: 'EEN' }); assert.deepEqual(s.tellers(), { ids: 0, regels: 0 });
  }
});
test('regels blijven bij de bestaande regeluitvoerder, na dezelfde grens', () => {
  const s = omgeving(), plan = { ...s.plan, handeling: 'regel.zet', velden: { regelsVersie: 'v1' } };
  s.g.alleenLezen = true;
  assert.equal(s.voer(s.g, plan).status, 403); assert.equal(s.tellers().regels, 0);
  s.g.alleenLezen = false;
  assert.equal(s.voer(s.g, plan).ok, true); assert.equal(s.tellers().regels, 1);
});
test('een plan uit een andere werkruimte of zonder binding muteert niets', () => {
  for (const werkruimte of ['TWEE', '', undefined]) {
    const s = omgeving();
    assert.equal(s.voer(s.g, { ...s.plan, werkruimte }).status, 409);
    assert.deepEqual(s.g.w, { code: 'EEN' }); assert.deepEqual(s.tellers(), { ids: 0, regels: 0 });
  }
});
