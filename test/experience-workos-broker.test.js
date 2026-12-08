'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
function stand() {
  const kern = {}, root = {}, g = { w: { code: 'W' }, l: { id: 'L', naam: 'Pia', rtgKey: 'user-42', status: 'actief' }, rechten: ['project'] };
  const niet = () => { throw Error('geen losse opslag of tweede commit'); };
  const db = { data: {} };
  const opslag = require('../server/kern/experience/opslag')({ db, save: niet, crypto });
  Object.defineProperty(db, 'data', { get: niet });
  const contexten = require('../server/kern/experience/contexts')({ kern, crypto });
  kern.bedrijf = { werkCommand: require('../server/bedrijf/handeling')({ app: { post() {} }, kern: { bijeen: niet },
    crypto, rid: n => crypto.randomBytes(n).toString('hex'), nu: () => new Date().toISOString(),
    schoon: (v, n) => String(v || '').trim().slice(0, n), save: niet, zetWie() {}, log() {} }) };
  const broker = require('../server/kern/experience/broker')({ crypto, opslag, contexten, kern, commit: niet, projecteer: niet });
  const binnen = fn => contexten.metWerkruimte('user-42', g, context => opslag.metWortel(root, () => fn(context)));
  const preview = () => binnen(c => broker.previewBinnenWerkruimte('user-42', {
    intent: 'workos.command.execute', version: 1, world: 'work', contextId: c.id,
    parameters: { bedoeling: 'maak taak Controle' } }));
  const execute = b => binnen(() => broker.executeBinnenWerkruimte('user-42', b));
  return { g, root, opslag, broker, binnen, preview, execute };
}
test('één echte brokerpreview en bevestiging levert één taak, bon en herhaalbare ontvangst', () => {
  const s = stand(), p = s.preview(); assert.equal(p.ok, true);
  assert.equal(s.g.w.taken, undefined); assert.equal(Object.keys(s.g.w.handelplannen).length, 1);
  const body = { previewId: p.preview.id, idempotencyKey: 'werk-actie-001' };
  assert.equal(s.execute(body).code, 'CONFIRMATION_REQUIRED');
  assert.equal(s.g.w.taken, undefined);
  const uit = s.execute({ ...body, confirmed: true });
  assert.equal(uit.ok, true); assert.equal(uit.replay, false); assert.ok(uit.evidence.id);
  const opnieuw = s.execute(body);
  assert.equal(opnieuw.replay, true); assert.equal(opnieuw.evidence.id, uit.evidence.id);
  assert.equal(opnieuw.actiebon.id, uit.actiebon.id);
  assert.equal(Object.keys(s.g.w.taken).length, 1); assert.equal(s.g.w.actiebonnen.length, 1);
  s.binnen(() => { assert.equal(s.opslag.bewijsVoor('user-42').length, 1); assert.equal(s.opslag.bewijsIntegriteitVoor('user-42').valid, true); });
});
test('replay controleert actuele rechten en dezelfde zakelijke context vóór inzage', () => {
  for (const verander of [s => { s.g.rechten = []; }, s => { s.g.alleenLezen = true; },
    s => { s.g.w.code = 'ANDER'; }]) {
    const s = stand(), p = s.preview(), body = { previewId: p.preview.id, idempotencyKey: 'werk-actie-002', confirmed: true };
    assert.equal(s.execute(body).ok, true); verander(s);
    const r = s.execute(body); assert.equal(r.status, 403); assert.equal(r.evidence, undefined);
    assert.equal(s.g.w.actiebonnen.length, 1);
  }
});
test('zakelijke intent blijft verborgen en kan niet via privécontext of andere intent worden gebruikt', () => {
  const s = stand();
  assert.equal(s.broker.registry().some(x => x.id === 'workos.command.execute'), false);
  assert.equal(s.broker.previewBinnenWerkruimte('user-42', { intent: 'workos.command.execute' }).status, 403);
  assert.equal(s.binnen(c => s.broker.previewBinnenWerkruimte('user-42', {
    intent: 'schedule.item.create', contextId: c.id })).status, 403);
  assert.equal(s.g.w.handelplannen, undefined);
});
test('wijziging van plan of hergebruik van sleutel voor een andere preview voert niet opnieuw uit', () => {
  const s = stand(), p = s.preview(), b = { previewId: p.preview.id, idempotencyKey: 'werk-actie-003', confirmed: true };
  assert.equal(s.execute(b).ok, true);
  const ander = s.preview();
  assert.equal(s.execute({ ...b, previewId: ander.preview.id }).code, 'IDEMPOTENCY_CONFLICT');
  s.g.w.handelplannen[ander.preview.parameters.planId].velden.titel = 'Anders';
  assert.equal(s.execute({ ...b, previewId: ander.preview.id, idempotencyKey: 'werk-actie-004' }).code, 'WORK_PLAN_CHANGED');
  assert.equal(Object.keys(s.g.w.taken).length, 1);
});
test('ontbrekende ontvangst na domeinsucces laat de commitbezitter hard afbreken', () => {
  const s = stand(), p = s.preview(); s.opslag.actieAfronden = () => null;
  assert.throws(() => s.execute({ previewId: p.preview.id, idempotencyKey: 'werk-actie-005', confirmed: true }), /teruggedraaid/);
  // Deze fixture is geen opslagtransactie. De echte commitbezitter moet dit
  // effect terugdraaien; daarvoor bestaan de gezamenlijke opslagproeven.
});
test('een verlopen of beschadigde previewtermijn voert niets uit en maakt geen ontvangst', () => {
  for (const einde of ['2000-01-01T00:00:00.000Z', 'geen datum', null, undefined]) {
    const s = stand(), p = s.preview();
    s.root.previews[p.preview.id].expiresAt = einde;
    const r = s.execute({ previewId: p.preview.id, confirmed: true, idempotencyKey: 'werk-verlopen-001' });
    assert.equal(r.code, 'PREVIEW_EXPIRED'); assert.equal(r.status, 409);
    assert.equal(s.g.w.taken, undefined); assert.equal(s.g.w.actiebonnen, undefined);
    assert.equal(Object.keys(s.root.idempotency).length, 0); assert.equal(s.root.evidence.length, 0);
  }
});
test('een onleesbare brokerklok verleent geen tijdelijke uitvoeringsbevoegdheid', () => {
  const s = stand(), p = s.preview();
  s.opslag.tijd = () => 'geen betrouwbare tijd';
  const r = s.execute({ previewId: p.preview.id, confirmed: true, idempotencyKey: 'werk-klok-001' });
  assert.equal(r.code, 'PREVIEW_EXPIRED'); assert.equal(s.g.w.taken, undefined);
});
test('een bestaande ontvangst blijft na previewverval herstelbaar, uitsluitend met actuele rechten', () => {
  const s = stand(), p = s.preview();
  const b = { previewId: p.preview.id, confirmed: true, idempotencyKey: 'werk-verlopen-002' };
  const eerste = s.execute(b); assert.equal(eerste.ok, true);
  s.root.previews[p.preview.id].expiresAt = '2000-01-01T00:00:00.000Z';
  const herstel = s.execute(b);
  assert.equal(herstel.replay, true); assert.equal(herstel.evidence.id, eerste.evidence.id);
  delete s.root.previews[p.preview.id];
  assert.equal(s.execute(b).replay, true, 'opgeruimde preview maakt een ontvangst niet onbruikbaar');
  s.g.rechten = [];
  assert.equal(s.execute(b).status, 403);
  assert.equal(Object.keys(s.g.w.taken).length, 1); assert.equal(s.root.evidence.length, 1);
});
