'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const maak = require('../server/bedrijf/productie-identiteit');
function stand() { return { tenants: { T: { actief: true, werkruimtes: ['W1'] } },
  werkruimtes: { W1: { code: 'W1', leden: { L1: { id: 'L1', rtgKey: 'user-42',
    status: 'actief', rollen: [{ id: 'projectleider' }] } } } } }; }
function verzoek() { return { body: { werkruimte: 'w1' }, session: { key: 'user-42', account: { actief: 1 } },
  werkosContext: { oud: true } }; }
function antwoord() { return { code: 200, set() {}, status(n) { this.code = n; return this; },
  json(body) { this.body = body; return this; } }; }
const identiteit = () => maak({ productie: true, db: { get data() { throw Error('geen cache'); },
  verversVerzoekCollectie() { throw Error('geen tweede lezing binnen commit'); } } });
test('collectiecontext bindt uitsluitend aan de meegegeven werkkopie, niet aan de requestcache', () => {
  const data = stand(), req = verzoek(), res = antwoord(), voor = JSON.stringify(req);
  let context;
  const uit = identiteit().metCollectieContext(req, res, data, gebonden => {
    context = gebonden.werkosContext;
    assert.notEqual(gebonden, req); assert.notEqual(gebonden.body, req.body);
    assert.equal(context.werkruimte, data.werkruimtes.W1);
    assert.equal(context.lid, data.werkruimtes.W1.leden.L1);
    assert.equal(context.tenant, data.tenants.T);
    return 'uitkomst';
  });
  assert.equal(uit, 'uitkomst'); assert.equal(context.autoritatief, true);
  assert.equal(JSON.stringify(req), voor, 'oude requestcontext wordt niet omgebogen');
});
test('intrekking of dubbelzinnigheid in de werkkopie weigert ook met een oude geldige context', () => {
  for (const verander of [
    d => { d.tenants.T.actief = false; },
    d => { d.tenants.T.levensloop = { stand: 'gesloten' }; },
    d => { d.tenants.T2 = structuredClone(d.tenants.T); },
    d => { d.werkruimtes.W1.leden.L1.status = 'uitdienst'; },
    d => { d.werkruimtes.W1.leden.L2 = { ...d.werkruimtes.W1.leden.L1, id: 'L2' }; },
    d => { d.werkruimtes = {}; }
  ]) {
    const data = stand(), res = antwoord(); verander(data); let aangeroepen = false;
    identiteit().metCollectieContext(verzoek(), res, data, () => { aangeroepen = true; });
    assert.equal(res.code, 403); assert.equal(aangeroepen, false);
  }
});
test('onvolledige commitcontext, vreemde actor en legacy tokens vallen dicht', () => {
  for (const data of [null, {}, { tenants: {}, werkruimtes: [] }, { tenants: null, werkruimtes: {} }]) {
    const res = antwoord();
    identiteit().metCollectieContext(verzoek(), res, data, () => assert.fail('geen uitvoering'));
    assert.equal(res.code, 503);
  }
  for (const [verander, status] of [
    [r => { r.session.key = 'user-99'; }, 403],
    [r => { r.session.account.actief = 0; }, 401],
    [r => { r.body.lidToken = 'legacy'; }, 400],
    [r => { r.body.werkruimte = ''; }, 400]
  ]) {
    const req = verzoek(), res = antwoord(); verander(req);
    identiteit().metCollectieContext(req, res, stand(), () => assert.fail('geen uitvoering'));
    assert.equal(res.code, status);
  }
});
