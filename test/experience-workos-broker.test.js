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
/* `confirmed` telt alleen als eigen veld van de invoer (kern/experience/
   broker.js): een die ERBIJ hangt aan Object.prototype, als gewoon veld of
   als getter, is geen menselijke bevestiging; er komt geen taak. */
test('een confirmed die ERBIJ hangt aan Object.prototype voert niets uit', () => {
  for (const d of [{ value: true, writable: true }, { get: () => true }]) {
    const s = stand(), p = s.preview();
    Object.defineProperty(Object.prototype, 'confirmed', { configurable: true, ...d });
    let r;
    try { r = s.execute({ previewId: p.preview.id, idempotencyKey: 'werk-erbij-001' }); } finally { delete Object.prototype.confirmed; }
    assert.equal(r.code, 'CONFIRMATION_REQUIRED');
    assert.equal(s.g.w.taken, undefined, 'geen taak');
    assert.equal(s.execute({ previewId: p.preview.id, idempotencyKey: 'werk-erbij-001', confirmed: true }).ok, true, 'een eigen bevestiging voert wel uit');
  }
});

/* De execute-route (routes/experience.js) geeft alleen een eigen body
   door. Een body die als gewoon veld ERBIJ hangt aan Object.prototype, bij
   een verzoek zonder eigen body, komt niet als invoer bij
   experience.execute: dat krijgt {} en de zakelijke runtime wordt niet
   geroepen, met en zonder `werkruimte` in die body. Een eigen body komt
   wel door, en een eigen werkruimte gaat naar de zakelijke runtime. Een
   werkruimte die als gewoon veld ERBIJ hangt, bij een eigen body zonder
   werkruimte, stuurt het verzoek niet naar de zakelijke runtime:
   experience.execute krijgt de eigen body. Zonder server: de echte
   routemodule met haar hele keten (auth, werkOfLid, de route) en een
   nagebootste experience. */
test('de execute-route geeft een body die ERBIJ hangt niet door en kiest er geen werkruimte mee', async () => {
  const routes = {}, gezien = [];
  const experience = { execute: async (key, body) => { gezien.push(['execute', Object.keys(body)]); return { status: 400, error: 'x' }; },
    executeWerkruimte: async req => { gezien.push(['werkruimte', Object.keys(req.body)]); return { status: 200, body: {} }; } };
  require('../server/routes/experience')({ post: (pad, ...h) => { routes[pad] = h; } }, (q, r, n) => n(), experience, () => null);
  const roep = async req => {
    const res = { status() { return this; }, json() { return this; }, set() { return this; } };
    const keten = routes['/api/experience/intent/execute'];
    for (let i = 0, door = true; i < keten.length && door; i++) { door = false; await keten[i](req, res, () => { door = true; }); }
  };
  const verzoek = body => ({ session: { key: 'user-42', tier: 'rtg', account: { actief: 1 } }, documentAuthority: () => true, ...(body ? { body } : {}) });
  for (const erbij of [{ previewId: 'P1', confirmed: true, idempotencyKey: 'erbij-000001' },
    { werkruimte: 'W1', previewId: 'P1', confirmed: true, idempotencyKey: 'erbij-000002' }]) {
    Object.prototype.body = erbij;
    try { await roep(verzoek()); } finally { delete Object.prototype.body; }
  }
  await roep(verzoek({ previewId: 'P1', confirmed: true }));
  await roep(verzoek({ werkruimte: 'W1', previewId: 'P1' }));
  Object.prototype.werkruimte = 'W1';   // een werkruimte ERBIJ als gewoon veld, bij een eigen body zonder werkruimte
  try { await roep(verzoek({ previewId: 'P2' })); } finally { delete Object.prototype.werkruimte; }
  assert.deepEqual(gezien, [['execute', []], ['execute', []], ['execute', ['previewId', 'confirmed']], ['werkruimte', ['werkruimte', 'previewId']],
    ['execute', ['previewId']]]);
});
