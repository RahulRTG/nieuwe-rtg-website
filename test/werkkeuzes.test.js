/* RTG Werk OS: de KEUZELIJST achter de formulieren (server/bedrijf/keuzes.js), tegen een
   echte server. Vijf beweringen:
   1. een lid krijgt namen bij de ids van zijn eigen werkruimte, nieuwste eerst;
   2. zonder het recht van een module bestaat die soort niet, ook niet als lege lijst;
   3. IT ziet wie uit dienst is en verder geen mensen;
   4. er reist niets mee dan id, titel en sub: geen sleutel en geen RTG-account.
   5. de route leest alleen: de hele stand is na het vragen gelijk en er wordt niets bewaard.
   Draai los: node --test test/werkkeuzes.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stop } = require('./helper');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-werkkeuzes-'));
let srv, A, B;
const api = (pad, body) => fetch(srv.base + '/api/bedrijf' + pad, { method: 'POST',
  headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(async r => ({ status: r.status, body: await r.json() }));
async function ruimte(naam) {
  const w = (await api('/werkruimte/maak', { naam, land: 'NL' })).body;
  return { code: w.werkruimte, beheer: { werkruimte: w.werkruimte, beheerToken: w.beheerToken } };
}
async function lid(r, naam, rollen) {
  const l = (await api('/lid/aanmeld', { werkruimte: r.code, naam })).body;
  await api('/lid/besluit', { ...r.beheer, lidId: l.lidId, akkoord: true });
  await api('/lid/rollen', { ...r.beheer, lidId: l.lidId, rollen });
  return { id: l.lidId, werkruimte: r.code, lidToken: l.lidToken };
}
const als = ({ werkruimte, lidToken }) => ({ werkruimte, lidToken });
test.before(async () => {
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  A = await ruimte('Alfa'); B = await ruimte('Bravo');
});
test.after(() => { stop(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('een projectleider kiest uit zijn eigen taken, en krijgt geen soort waar hij het recht niet voor heeft', async () => {
  const pl = await lid(A, 'Pia', ['projectleider']), vreemd = await lid(B, 'Bo', ['projectleider']);
  const t = (await api('/taak/maak', { ...als(pl), titel: 'Vergunning', wie: 'Pia' })).body.taak;
  await api('/taak/maak', { ...als(vreemd), titel: 'Van Bravo' });
  const r = await api('/keuzes', { ...als(pl), type: 'taak' });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.keuzes, [{ id: t.id, titel: 'Vergunning', sub: 'te doen · Pia' }], 'alleen de eigen werkruimte, met de naam erbij');
  assert.equal(r.body.meer, 0);
  for (const type of ['ticket', 'contract', 'lid', 'vertrokken', 'bestaatniet'])
    assert.equal((await api('/keuzes', { ...als(pl), type })).status, 404, type + ' staat niet in het register van een projectleider');
  assert.equal((await api('/keuzes', { werkruimte: A.code, lidToken: 'raden', type: 'taak' })).status, 403);
});

test('wie uit dienst gaat is meteen buiten, staat bij IT in de lijst en niet meer bij de medewerkers', async () => {
  const weg = await lid(A, 'Wim', ['medewerker']), it = await lid(A, 'Ira', ['it']), hr = await lid(A, 'Hanna', ['hr']);
  const mensen = async () => (await api('/keuzes', { ...als(hr), type: 'lid' })).body.keuzes;
  const voor = (await mensen()).find(x => x.id === weg.id);
  assert.deepEqual(Object.keys(voor).sort(), ['id', 'sub', 'titel'], 'geen sleutel en geen RTG-account in het antwoord');
  assert.equal((await api('/lid/uit-dienst', { ...A.beheer, lidId: weg.id })).status, 400, 'zonder reden niet');
  assert.equal((await api('/lid/uit-dienst', { ...A.beheer, lidId: weg.id, reden: 'contract liep af', laatsteDag: '2026-12-31' })).status, 200);
  assert.equal((await api('/start', als(weg))).status, 403, 'de toegang stopt meteen');
  assert.equal((await mensen()).some(x => x.id === weg.id), false);
  assert.deepEqual((await api('/keuzes', { ...als(it), type: 'vertrokken' })).body.keuzes, [{ id: weg.id, titel: 'Wim', sub: 'laatste dag 2026-12-31' }]);
  assert.equal((await api('/keuzes', { ...als(it), type: 'lid' })).status, 404, 'IT krijgt daarmee geen lijst van alle mensen');
});

test('een beheerder zet zichzelf niet uit dienst', () => {
  const routes = {}, l = { id: 'l1', naam: 'Baas', status: 'actief' }, w = { leden: { l1: l } };
  require('../server/bedrijf/leden')({ app: { post: (p, f) => { routes[p] = f; } }, save() {}, schoon: String, nu: () => 'nu', rid: () => 'x',
    dag: () => '2026-12-30', ruimteVan: () => w, beheerVan: () => w, lidVan: () => null, eigenVeld: (o, k) => o[k], sleutels: {} });
  const uit = {}, res = { status(c) { uit.status = c; return this; }, json(b) { uit.body = b; } };
  routes['/api/bedrijf/lid/uit-dienst']({ body: { lidId: 'l1', reden: 'weg' }, werkosContext: { lid: l } }, res);
  assert.equal(uit.status, 409);
  assert.equal(l.status, 'actief');
});

test('de keuzelijst leest alleen: de stand blijft gelijk en een herhaling geeft hetzelfde', () => {
  let route, bewaard = 0;
  const w = { code: 'W1', leden: { a: { id: 'a', naam: 'Ada', status: 'actief' }, b: { id: 'b', naam: 'Bas', status: 'uit dienst', laatsteDag: '2026-12-01' } } };
  const db = { data: { bedrijven: { W1: w } } }, voor = JSON.stringify(db.data);
  require('../server/bedrijf/keuzes')({ app: { post: (p, f) => { route = f; } }, db, save() { bewaard++; }, schoon: String,
    werkPoort: () => ({ w, rechten: ['it', 'mensen', 'projecten', 'taken'] }) });
  const vraag = type => { let uit; const res = { status() { return this; }, json(b) { uit = b; } }; route({ body: { type } }, res); return uit; };
  assert.deepEqual(vraag('vertrokken').keuzes, [{ id: 'b', titel: 'Bas', sub: 'laatste dag 2026-12-01' }]);
  for (const type of ['vertrokken', 'lid', 'taak', 'bestaatniet']) assert.deepEqual(vraag(type), vraag(type));
  assert.equal(JSON.stringify(db.data), voor);
  assert.equal(bewaard, 0);
});
