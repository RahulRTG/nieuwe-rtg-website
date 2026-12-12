'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
function stand() {
  let g = { w: { code: 'W' }, l: { id: 'L', naam: 'Pia', rtgKey: 'user-42' }, rechten: ['project', 'service'] };
  const runtime = require('../server/bedrijf/handeling')({ app: { post() {} }, kern: { bijeen() {} },
    crypto, rid: n => crypto.randomBytes(n).toString('hex'), nu: () => new Date().toISOString(),
    schoon: (v, n) => String(v || '').trim().slice(0, n), save() { assert.fail('adapter slaat niet los op'); },
    zetWie(w, t, k, v) { t[k] = v; }, log(w) { (w.journaal ||= []).push({ wat: 'handeling' }); } });
  const context = { world: 'work', authorityScope: ['workos.command.execute'],
    bindings: { workspace: { id: 'W' }, membership: { id: 'L' } } };
  const adapter = require('../server/kern/experience/action-workos')({ crypto,
    bedrijfVoor: () => ({ werkCommand: runtime }), werkContext: () => g });
  const prepare = bedoeling => adapter.prepare({ key: 'user-42', world: 'work', context, parameters: { bedoeling } });
  return { adapter, prepare, context, g, sluit: () => { g = null; } };
}
test('zakelijke adapter gebruikt het bestaande domeinplan en dezelfde uitvoering', () => {
  for (const [tekst, soort] of [['maak taak Controle', 'taak'], ['open ticket Controle', 'ticket']]) {
    const s = stand(), p = s.prepare(tekst);
    assert.equal(p.ok, true); assert.equal(p.confirmation.required, true);
    assert.equal(s.g.w.taken, undefined); assert.equal(s.g.w.tickets, undefined);
    assert.equal(Object.keys(s.g.w.handelplannen).length, 1);
    const uit = s.adapter.execute({ key: 'user-42', context: s.context, preview: p });
    assert.equal(uit.ok, true); assert.equal(uit.objectRef.domain, 'work'); assert.equal(uit.objectRef.type, soort);
    assert.equal(uit.result.actiebon.planId, p.parameters.planId);
    assert.equal(s.g.w.actiebonnen.length, 1); assert.equal(s.g.w.journaal.length, 1);
    assert.equal(s.adapter.execute({ key: 'user-42', context: s.context, preview: p }).code, 'WORK_PLAN_CHANGED');
  }
});
test('privécontext, vreemde actor en andere zakelijke binding krijgen geen voorstel', () => {
  for (const wijzig of [s => { s.context.authorityScope = []; },
    s => { s.context.bindings.workspace.id = 'ANDER'; }, s => { s.context.bindings.membership.id = 'ANDER'; },
    s => { s.g.l.rtgKey = 'user-99'; }, s => { s.g.directie = true; }, s => { s.sluit(); }]) {
    const s = stand(); wijzig(s);
    assert.equal(s.prepare('maak taak Controle').status, 403);
    assert.equal(s.g.w.handelplannen, undefined);
  }
});
test('veranderd opgeslagen plan kan niet stil worden uitgevoerd met een oude preview', () => {
  for (const wijzig of [p => { p.velden.titel = 'Anders'; }, p => { p.handeling = 'ticket.maak'; },
    p => { p.door = 'ander'; }, p => { p.samenvatting = 'iets anders'; }, p => { p.lidId = 'ander'; }]) {
    const s = stand(), p = s.prepare('maak taak Controle'); wijzig(s.g.w.handelplannen[p.parameters.planId]);
    const uit = s.adapter.execute({ key: 'user-42', context: s.context, preview: p });
    assert.equal(uit.code, 'WORK_PLAN_CHANGED'); assert.equal(s.g.w.taken, undefined);
    assert.equal(s.g.w.actiebonnen, undefined);
  }
});
test('huidige rechten en domeinbevestiging worden niet door de adapter omzeild', () => {
  for (const wijzig of [s => { s.g.rechten = []; }, s => { s.g.alleenLezen = true; },
    (s, p) => { p.parameters.confirmationToken = 'vervalst'; }]) {
    const s = stand(), p = s.prepare('maak taak Controle'); wijzig(s, p);
    const uit = s.adapter.execute({ key: 'user-42', context: s.context, preview: p });
    assert.equal(uit.code, 'WORK_EXECUTION_DENIED'); assert.equal(s.g.w.taken, undefined);
  }
});
test('geen algemene invoerdoorgifte of willekeurige actie via de zakelijke adapter', () => {
  const s = stand();
  for (const parameters of [{ bedoeling: 'maak taak Controle', lidId: 'ander' },
    { bedoeling: 'maak taak Controle', regelVoorstel: {} }, { bedoeling: 5 }])
    assert.equal(s.adapter.prepare({ key: 'user-42', world: 'work', context: s.context, parameters }).code, 'INVALID_INPUT');
  assert.equal(s.prepare('betaal een factuur').code, 'WORK_NO_COMMAND');
  assert.equal(s.g.w.handelplannen, undefined);
});
