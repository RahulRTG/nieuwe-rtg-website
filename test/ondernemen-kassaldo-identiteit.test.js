'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const context = require('../server/db/verzoekcontext');
const antwoord = () => ({ code: 200, set() {}, status(n) { this.code = n; return this; },
  json(b) { this.body = b; return this; } });
function fixture(werkelijkePoort = false) {
  const opslag = { writable: true, data: {
    tenants: { T: { org: 'T', actief: true, werkruimtes: ['W'] } },
    werkruimtes: { W: { code: 'W', entiteitId: 'E', leden: {
      L: { id: 'L', rtgKey: 'user-42', status: 'actief', rollen: [{ id: 'directie' }] } } } },
    concern: { entiteiten: { E: { id: 'E', eigenaar: 'user-42', onderneming: 'O' } } },
    ondernemingen: [{ id: 'O', eigenaar: 'user-42', supplierCode: 'S', rechtsvorm: 'bv' }],
    suppliers: [{ code: 'S', name: 'Eigen zaak', land: 'NL' }], facturen: []
  } };
  const cache = structuredClone(opslag.data), routes = new Map(), verversingen = [];
  let binnen = false, wachten = async () => {}, bronwacht = async () => {}, sessieOpen = true, opslagFout = false, beheerder = true;
  const save = () => assert.equal(context.noteerSave(), true, 'geen losse save buiten de eigen collectiecommit');
  const db = { get data() { assert.equal(binnen, false, 'geen cachelezing in collectiecommit'); return cache; },
    async verversVerzoekCollectie(k) {
      verversingen.push(k); await bronwacht(k); cache[k] = structuredClone(opslag.data[k]);
    } };
  const concern = require('../server/kern/concern/opslag')({ db });
  const kas = require('../server/kern/onderneming/kas')({ save });
  const zaakVan = o => db.data.suppliers.find(s => s.code === o.supplierCode) || null;
  const deb = require('../server/kern/onderneming/debiteuren')({ db, zaakVan });
  const cred = require('../server/kern/onderneming/crediteuren')({ db, zaakVan });
  const bel = require('../server/kern/onderneming/belasting')({ db, zaakVan });
  const kern = { accounts: { isActief: a => a?.actief === 1, getUserById: () => ({ actief: 1 }), staffByMember: (code, id) => (beheerder && code === 'S' && id === 42 ? { role: 'manager' } : null) },
    concernWerk: { metBetaalBeleid: concern.onder, entiteitVind: id => concern.leesTak('entiteiten')[id] },
    ondernemingVind: id => db.data.ondernemingen.find(o => o.id === id),
    findSupplier: code => db.data.suppliers.find(s => s.code === code),
    ondernemingKasSaldo: kas.kasSaldoZet, ondernemingDebiteuren: deb.debiteuren,
    ondernemingCrediteuren: cred.crediteuren,
    ondernemingKas13Weken: (o, t) => kas.kas13Weken(o, deb.debiteuren(o, t), cred.crediteuren(o, t), bel.belasting(o, t), t) };
  const identiteit = require('../server/bedrijf/productie-identiteit')({ db, productie: true });
  const bewerk = require('../server/db/collectie-bewerken')({ store: 'json', db: opslag,
    save() { assert.fail('duurzame commit vereist'); }, saveDuurzaam() {
      if (opslagFout) throw Error('bewaren geweigerd');
      return { duurzaam: true };
    } });
  const sctx = { app: { post(p, ...fns) { routes.set(p, fns.at(-1)); } }, db, kern, crypto, save,
    nu: () => new Date().toISOString(), dag: () => new Date().toISOString().slice(0, 10),
    rid: n => crypto.randomBytes(n).toString('hex'), schoon: (v, n) => String(v || '').trim().slice(0, n),
    // De productie-identiteit levert de echte werkkopie; rollen/rechten komen
    // uit de gewone WerkOS-poort. De standaardfixture isoleert de lidpoort;
    // twee aparte gevallen monteren ook de echte quotumdeur. HTTP blijft open.
    lidVan: req => ({ w: req.werkosContext.werkruimte, l: req.werkosContext.lid }),
    productieIdentiteit: identiteit,
    async bewerkCollectie(vorm, werk, opties) {
      await wachten(); binnen = true;
      try { return bewerk(vorm, werk, opties); } finally { binnen = false; }
    } };
  if (werkelijkePoort) {
    kern.tenant = { register: { vanWerkruimte() { assert.fail('geen quotum buiten de werkkopie'); } },
      contract: require('../server/kern/tenant/contract')({ db, save }) };
    const oud = process.env.NODE_ENV;
    try {
      process.env.NODE_ENV = 'production';
      Object.assign(sctx, require('../server/bedrijf/deuren')({ kern,
        W() { assert.fail('geen legacy werkruimte'); } }));
      Object.assign(sctx, require('../server/bedrijf/rollen')(sctx));
    } finally {
      if (oud === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = oud;
    }
  } else Object.assign(sctx, require('../server/bedrijf/rollen')(sctx));
  Object.assign(sctx, require('../server/bedrijf/praktijk')(sctx));
  require('../server/bedrijf/ondernemen-financien')(sctx);
  function verzoek(b = {}) {
    let req;
    identiteit.metCollectieContext({ body: { werkruimte: 'W', bedragMinor: 12550, akkoord: true,
      idem: 'kassaldo-actueel-001', ...b }, session: { key: 'user-42', account: { actief: 1 } },
      documentAuthority: () => sessieOpen }, antwoord(), cache, r => { req = r; });
    return req;
  }
  return { opslag, cache, sctx, verzoek, verversingen,
    async roep(req, pad = 'kassaldo') {
      const res = antwoord(); await routes.get('/api/bedrijf/ondernemen/' + pad)(req, res); return res;
    }, wacht(fn) { wachten = fn; }, bronwacht(fn) { bronwacht = fn; },
    sluitSessie() { sessieOpen = false; }, geenBeheerder() { beheerder = false; }, foutBijBewaren() { opslagFout = true; } };
}
function grendel() {
  let vrij, wachtend;
  const aangekomen = new Promise(r => { wachtend = r; }), blokkade = new Promise(r => { vrij = r; });
  return { aangekomen, vrij, wacht: () => { wachtend(); return blokkade; } };
}
for (const [naam, verander, status] of [
  ['lid ingetrokken', h => { h.opslag.data.werkruimtes.W.leden.L.status = 'uitdienst'; }, 403],
  ['goedkeuringsrecht ingetrokken', h => { h.opslag.data.werkruimtes.W.leden.L.rollen = [{ id: 'financieel' }]; }, 403],
  ['tenant gesloten', h => { h.opslag.data.tenants.T.actief = false; }, 403],
  ['andere actieve tenant', h => { h.opslag.data.tenants.T.werkruimtes = [];
    h.opslag.data.tenants.V = { org: 'V', actief: true, werkruimtes: ['W'] }; }, 409],
  ['entiteit vervangen', h => { h.opslag.data.werkruimtes.W.entiteitId = 'ANDER'; }, 409],
  ['eigendom overgedragen', h => { h.opslag.data.concern.entiteiten.E.eigenaar = 'user-99';
    h.opslag.data.ondernemingen[0].eigenaar = 'user-99'; }, 403],
  ['onderneming verwijderd', h => { h.opslag.data.ondernemingen = []; }, 409],
  ['zaak verwijderd', h => { h.opslag.data.suppliers = []; }, 403],
  ['geen beheerder van de zaak meer', h => h.geenBeheerder(), 403],
  ['dubbele ondernemingsbron', h => { h.opslag.data.ondernemingen.push({ ...h.opslag.data.ondernemingen[0] }); }, 409],
  ['sessie ingetrokken', h => h.sluitSessie(), 401],
  ['account gedeactiveerd', (_h, req) => { req.session.account.actief = 0; }, 401],
  ['sessie vervangen', (_h, req) => { req.session = { key: 'user-99', account: { actief: 1 } }; }, 403]
]) test('kassaldo weigert na wachten: ' + naam, async () => {
  const h = fixture(), req = h.verzoek(), slot = grendel(); h.wacht(slot.wacht);
  const klaar = h.roep(req); await slot.aangekomen;
  verander(h, req); const voor = structuredClone(h.opslag.data); slot.vrij();
  const res = await klaar;
  assert.equal(res.code, status, JSON.stringify(res.body)); assert.equal(res.body.ok, undefined);
  assert.deepEqual(h.opslag.data, voor, 'geen saldo of ontvangst op de ingetrokken context');
  assert.equal(h.cache.ondernemingen[0].kasSaldo, undefined, 'oude requestbron blijft ongewijzigd');
});
test('kassaldo gebruikt de verse bron, bevestigt saldo en bon samen en herhaalt dezelfde ontvangst', async () => {
  const h = fixture();
  h.opslag.data.ondernemingen[0].kasSaldo = { bedrag: 7, at: '2026-01-01T00:00:00Z' };
  const res = await h.roep(h.verzoek());
  assert.equal(res.code, 200); assert.equal(res.body.saldo.bedrag, 125.5);
  assert.deepEqual(h.opslag.data.ondernemingen[0].kasSaldo, res.body.saldo);
  assert.equal(Object.keys(h.opslag.data.werkruimtes.W.praktijkBonnen).length, 1);
  const voor = structuredClone(h.opslag.data);
  assert.deepEqual((await h.roep(h.verzoek())).body, res.body);
  assert.deepEqual(h.opslag.data, voor);
  assert.equal((await h.roep(h.verzoek({ bedragMinor: 1 }))).code, 409);
  assert.deepEqual(h.opslag.data, voor);
});
test('opslagweigering publiceert geen kassaldo of ontvangst', async () => {
  const h = fixture(), voor = structuredClone(h.opslag.data); h.foutBijBewaren();
  await assert.rejects(h.roep(h.verzoek()), /bewaren geweigerd/);
  assert.deepEqual(h.opslag.data, voor);
});
test('extra collecties kunnen geen vaste zakelijke commitvorm vervangen', async () => {
  const h = fixture();
  for (const k of ['tenants', 'werkruimtes', 'concern', 'experiencePlatform']) {
    const commit = require('../server/bedrijf/experience-commit')(h.sctx, h.sctx.productieIdentiteit,
      () => assert.fail('geen opslag bij ongeldige montage'), null, null, { [k]: 'lijst' });
    await assert.rejects(commit(h.verzoek(), () => assert.fail('geen uitvoering')), /vaste zakelijke commitvorm/);
  }
});
test('werkelijke productiepoort telt vóór de grendel niets en bewaart daarna één quotum met het saldo', async () => {
  const h = fixture(true), req = h.verzoek(), slot = grendel(); h.wacht(slot.wacht);
  const voor = structuredClone(h.opslag.data), cacheVoor = structuredClone(h.cache);
  const klaar = h.roep(req); await slot.aangekomen;
  assert.deepEqual(h.opslag.data, voor, 'voorcontrole schrijft geen tenantteller, saldo of bon');
  assert.deepEqual(h.cache, cacheVoor, 'voorcontrole verandert ook de requestbron niet');
  assert.equal(Object.hasOwn(req, 'geenQuotum'), false, 'originele uitvoering behoudt haar quotum');
  slot.vrij(); const res = await klaar;
  assert.equal(res.code, 200, JSON.stringify(res.body));
  assert.equal(h.opslag.data.ondernemingen[0].kasSaldo.bedrag, 125.5);
  assert.equal(Object.keys(h.opslag.data.werkruimtes.W.praktijkBonnen).length, 1);
  assert.equal(h.opslag.data.tenants.T.contract.teller.n, 1,
    'de bevestigde aanvraag telt precies eenmaal binnen dezelfde commit');
});
test('een tijdens de grendel bereikt tenantquotum weigert kassaldo en ontvangst', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-20T12:15:00Z') });
  const h = fixture(true), req = h.verzoek(), slot = grendel(); h.wacht(slot.wacht);
  const klaar = h.roep(req); await slot.aangekomen;
  h.opslag.data.tenants.T.contract = { pakket: 'proef', apiPerUur: 1 };
  assert.equal(h.sctx.kern.tenant.contract.telInWerkkopie(h.opslag.data.tenants.T).ok, true);
  slot.vrij(); const res = await klaar;
  assert.equal(res.code, 429, JSON.stringify(res.body));
  assert.equal(h.opslag.data.ondernemingen[0].kasSaldo, undefined);
  assert.equal(h.opslag.data.werkruimtes.W.praktijkBonnen, undefined);
});
test('financiën leest verse facturen en saldo vóór het antwoord, zonder domeinmutatie', async () => {
  const h = fixture(), req = h.verzoek();
  h.opslag.data.ondernemingen[0].kasSaldo = { bedrag: 100, at: new Date().toISOString() };
  h.opslag.data.facturen = [{ id: 'F', nummer: '1', datum: new Date().toISOString().slice(0, 10),
    vervaldatum: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    verkoper: { code: 'S' }, koper: { naam: 'Klant' }, totaal: 50, betaald: false, btwBedrag: 0 }];
  const voor = structuredClone(h.opslag.data), res = await h.roep(req, 'financien');
  assert.equal(res.code, 200, JSON.stringify(res.body)); assert.equal(res.body.debiteuren.bedrag, 50);
  assert.equal(res.body.kas.stand.start, 100);
  assert.deepEqual(h.verversingen, ['concern', 'ondernemingen', 'suppliers', 'facturen', 'tenants', 'werkruimtes']);
  assert.deepEqual(h.opslag.data, voor);
});
test('financiën toont geen oud beeld na intrekking of een mislukte bronlezing', async () => {
  for (const geval of ['lid', 'sessie', 'opslag', 'controle', 'accountwisseling']) {
    const h = fixture(), req = h.verzoek();
    h.bronwacht(async k => {
      if (k !== 'facturen') return;
      if (geval === 'lid') h.opslag.data.werkruimtes.W.leden.L.status = 'uitdienst';
      if (geval === 'sessie') h.sluitSessie();
      if (geval === 'opslag') throw Error('bron onbereikbaar');
      if (geval === 'controle') req.documentAuthority = () => true;
      if (geval === 'accountwisseling') req.session = structuredClone(req.session);
    });
    const res = await h.roep(req, 'financien');
    assert.equal(res.code, { lid: 403, sessie: 401, opslag: 503, controle: 401, accountwisseling: 401 }[geval]);
    assert.equal(res.body.debiteuren, undefined); assert.equal(res.body.kas, undefined);
  }
});

for (const pad of ['kassaldo', 'financien'])
test(pad + ': ontbrekend, truthy of defect gezag geeft geen financiële uitkomst', async () => {
  for (const authority of [undefined, () => ({}), () => { throw Error('bron weg'); }]) {
    const h = fixture(), req = h.verzoek(), voor = structuredClone(h.opslag.data);
    req.documentAuthority = authority;
    const res = await h.roep(req, pad);
    assert.equal(res.code, 401); assert.equal(res.body.kas, undefined);
    assert.deepEqual(h.opslag.data, voor);
    if (pad === 'financien') assert.deepEqual(h.verversingen, [], 'weiger vóór bronlezing');
  }
});
