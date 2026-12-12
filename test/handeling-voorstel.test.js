'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
function stand() {
  let id = 0;
  const deps = { schoon: (v, n) => String(v || '').trim().slice(0, n), rid: () => 'id-' + ++id,
    crypto, nu: () => new Date().toISOString(), zetWie() {}, log() {} };
  const g = { w: { code: 'W' }, l: { id: 'L', naam: 'Pia' }, rechten: ['project', 'service'] };
  const voorstel = require('../server/bedrijf/handeling-voorstel')(deps);
  const rondAf = require('../server/bedrijf/handeling-afronding')({ ...deps,
    voerUit: require('../server/bedrijf/handeling-uitvoering')(deps) });
  const opdracht = require('../server/bedrijf/handeling-opdracht')({ rondAf });
  return { g, voorstel, opdracht };
}
test('taak en ticket krijgen één bestaand plan, geen effect vóór menselijke bevestiging', () => {
  for (const [bedoeling, handeling, bak] of [['maak taak Controle', 'taak.maak', 'taken'],
    ['open ticket Controle', 'ticket.maak', 'tickets']]) {
    const s = stand(), uit = s.voorstel(s.g, { bedoeling, lidId: 'vreemd', door: 'vreemd' });
    assert.equal(uit.status, 200); const plan = uit.body.plan;
    assert.equal(plan.handeling, handeling); assert.equal(plan.geldigMinuten, 10);
    assert.equal(s.g.w[bak], undefined); assert.equal(s.g.w.actiebonnen, undefined);
    assert.equal(Object.keys(s.g.w.handelplannen).length, 1);
    assert.equal(s.g.w.handelplannen[plan.id].lidId, 'L');
    assert.equal(s.g.w.handelplannen[plan.id].door, 'Pia');
    assert.equal(s.opdracht(s.g, { planId: plan.id }).status, 400);
    assert.equal(s.g.w[bak], undefined);
    const klaar = s.opdracht(s.g, { planId: plan.id, bevestiging: plan.bevestiging });
    assert.equal(klaar.status, 200); assert.equal(Object.keys(s.g.w[bak]).length, 1);
    assert.equal(klaar.body.actiebon.planId, plan.id);
  }
});
test('onbekende bedoeling en ontbrekend recht maken geen opslag of uitvoerrecht', () => {
  for (const bedoeling of ['', 'bedenk iets moois', 'boek een reis naar Parijs']) {
    const s = stand(); const uit = s.voorstel(s.g, { bedoeling });
    assert.ok(!uit.body.plan); assert.deepEqual(s.g.w, { code: 'W' });
  }
  for (const wijzig of [s => { s.g.rechten = []; }, s => { s.g.alleenLezen = true; },
    s => { s.g.l = null; }]) {
    const s = stand(); wijzig(s);
    assert.equal(s.voorstel(s.g, { bedoeling: 'maak taak Controle' }).status, 403);
    assert.deepEqual(s.g.w, { code: 'W' });
  }
});
test('rechten worden opnieuw beoordeeld tussen voorstel en bevestiging', () => {
  const s = stand(), p = s.voorstel(s.g, { bedoeling: 'maak taak Controle' }).body.plan;
  s.g.rechten = [];
  assert.equal(s.opdracht(s.g, { planId: p.id, bevestiging: p.bevestiging }).status, 403);
  assert.equal(s.g.w.taken, undefined); assert.equal(s.g.w.handelplannen[p.id], undefined);
});
