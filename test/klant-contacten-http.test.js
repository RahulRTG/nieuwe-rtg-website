'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
let f, klantId, body, antwoord;
const LEES = '/api/bedrijf/klant/contacten/beeld', ZET = '/api/bedrijf/klant/contacten/zet';
const api = (pad, b = {}, c = f.eigenaar.context) => f.api(pad, { ...c, klantId, ...b });
test.before(async () => { f = await require('./lib/ondernemen')(); await f.maakWerk(); klantId = (await f.api('/api/bedrijf/klant', f.eigenaar.context)).body.klanten[0].id; });
test.after(async () => { if (f) await f.sluit(); });
test('contacten krijgen een versie en één duurzame actorbon; een nieuwe bewerking kan een eerder adres terugzetten', async () => {
  const d = await api(LEES); assert.equal(d.status, 200); assert.deepEqual(d.body.contacten, []);
  body = { versie: d.body.versie, contacten: [{ naam: 'Administratie', email: 'klant@rtmail' }], idem: crypto.randomUUID() };
  const r = await Promise.all([api(ZET, body), api(ZET, body)]); r.forEach(x => assert.equal(x.status, 200, JSON.stringify(x.body)));
  assert.deepEqual(r[0].body, r[1].body); antwoord = r[0].body; assert.equal(antwoord.contacten.length, 1);
  for (let n = 0; n < 2; n++) { await f.herstart(); assert.deepEqual((await api(ZET, body)).body, antwoord); assert.equal((await api(LEES)).body.contacten[0].email, 'klant@rtmail'); }
  for (const email of ['extern@example.test', 'klant@rtmail']) {
    const p = await api(LEES), w = await api(ZET, { versie: p.body.versie, contacten: [{ naam: 'Administratie', email }], idem: crypto.randomUUID() });
    assert.equal(w.status, 200); assert.equal(w.body.contacten[0].email, email); assert.equal((await api(LEES)).body.contacten[0].email, email);
  }
});
test('verouderde versies, andere inhoud, vreemde werkruimte en ongeldige invoer wijzigen de relatiebron niet', async () => {
  assert.equal((await api(ZET, { ...body, contacten: [], idem: crypto.randomUUID() })).status, 409);
  assert.equal((await api(ZET, { ...body, contacten: [] })).status, 409);
  const p = (await api(LEES)).body;
  for (const contacten of [[{ naam: '', email: 'klant@rtmail' }], [{ naam: 'A', email: 'geen adres' }], Array.from({ length: 21 }, () => ({ naam: 'A' }))])
    assert.equal((await api(ZET, { versie: p.versie, contacten, idem: crypto.randomUUID() })).status, 400);
  assert.deepEqual((await api(LEES)).body, p);
  const w = await f.maakRuimte('Ander bedrijf');
  assert.equal((await api(LEES, {}, { werkruimte: w.werkruimte, beheerToken: w.beheerToken })).status, 404);
  const oud = (await api(LEES)).body.versie;
  assert.equal((await f.api('/api/bedrijf/klant/zet', { ...f.eigenaar.context, klantId, naam: 'Klant Een', contacten: [{ naam: 'Nieuwe collega', email: 'nieuw@rtmail' }], idem: crypto.randomUUID() })).status, 200);
  assert.equal((await api(ZET, { versie: oud, contacten: [], idem: crypto.randomUUID() })).status, 409);
});
test('ingetrokken klantrechten blokkeren ook een al bestaande contactbon', async () => {
  assert.equal((await f.api('/api/bedrijf/lid/rollen', { ...f.beheer, lidId: f.eigenaar.id, rollen: ['projectleider'] })).status, 200);
  assert.equal((await api(LEES)).status, 403); assert.equal((await api(ZET, body)).status, 403);
});
/* Een body die ERBIJ hangt aan Object.prototype, als gewoon veld of als
   getter, met de inhoud (klantId, versie, contacten: [] en idem) als eigen
   veld erin, bij een verzoek zonder eigen body: de route klant/contacten/zet
   (bedrijf/klant-contacten.js) antwoordt 400 en de contactpersonen blijven
   staan. Dezelfde body als eigen veld vervangt ze wel. De poort vindt de
   klant nog via zo'n body (400 en geen 404). Zonder server: de echte route
   en de echte praktijk.wijzig, met een nagebootste app en poort. */
test('een body die ERBIJ hangt aan Object.prototype vervangt via klant/contacten/zet de contactpersonen niet', async () => {
  for (const vorm of [v => ({ value: v, writable: true, enumerable: true }), v => ({ get: () => v })]) {
    const echt = { naam: 'Echte Contact', rol: null, email: 'echt@rtmail', telefoon: null }, klant = { id: 'k', naam: 'Klant', contacten: [echt] };
    const g = { w: { code: 'W', klanten: { k: klant } }, l: { id: 'a', naam: 'Lid' }, rechten: ['klant', 'project', 'werkruimte'] }, paden = new Map();
    const basis = { app: { post: (pad, ...fn) => paden.set(pad, fn.at(-1)) }, kern: { auth() {}, bijeen: async fn => fn() }, werkPoort: () => g, crypto,
      db: { data: { werkruimtes: {} } }, save() {}, log() {}, schoon: (s, n) => (typeof s === 'string' ? s.slice(0, n) : ''), rechtenVan: () => g.rechten,
      W: () => ({}), regelStand: () => ({ mag: false, ontbreekt: [] }), rid: () => 'r', nu: () => '2026-12-12T12:00:00Z', dag: () => '2026-12-12' };
    require('../server/bedrijf/klant-contacten')({ ...basis, praktijk: require('../server/bedrijf/praktijk')(basis).praktijk });
    const roep = async req => { let status = 200; const res = { set() {}, status(n) { status = n; return this; }, json() { return this; } };
      await paden.get(ZET)(req, res); return status; };
    const zet = { klantId: 'k', versie: crypto.createHash('sha256').update(JSON.stringify(klant.contacten)).digest('hex'), contacten: [], idem: crypto.randomUUID() };
    Object.defineProperty(Object.prototype, 'body', { configurable: true, ...vorm(zet) });
    let status;
    try { status = await roep({}); } finally { delete Object.prototype.body; }
    assert.deepEqual([status, klant.contacten], [400, [echt]], 'de contactpersonen staan er nog');
    assert.deepEqual([await roep({ body: zet }), klant.contacten], [200, []]);
  }
});
