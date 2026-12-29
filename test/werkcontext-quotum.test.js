'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const maakContract = require('../server/kern/tenant/contract');
test('ordinary PostgreSQL requests mark each quota change; a typed owner keeps its own commit', () => {
  const context = require('../server/db/verzoekcontext');
  const tenant = { org: 'T', contract: { pakket: 'proef', apiPerUur: 100 } };
  const contract = maakContract({ db: { data: { tenants: { T: tenant } } }, save: () => context.noteerSave() });
  for (let n = 1; n <= 3; n++) {
    const ctx = context.nieuw();
    try { context.voer(ctx, () => {
      assert.equal(contract.tel('T').gebruikt, n);
      assert.equal(ctx.opslaan, true, 'each isolated request marks its change');
    }); } finally { context.sluit(ctx); }
  }
  const ctx = context.nieuw();
  try { context.voer(ctx, () => {
    assert.equal(contract.telInWerkkopie(tenant).gebruikt, 4);
    assert.equal(ctx.opslaan, false, 'typed collection owner already commits the quota');
  }); } finally { context.sluit(ctx); }
});
function omgeving() {
  const data = { tenants: { T: { org: 'T', werkruimtes: ['W1'], contract: { pakket: 'proef', apiPerUur: 1 } } },
    werkruimtes: { W1: { code: 'W1', leden: { L: { id: 'L', naam: 'Pia', rtgKey: 'user-42',
      status: 'actief', rollen: [{ id: 'projectleider' }] } }, handelplannen: {} } } };
  const niet = () => { throw Error('geen cache of write-behind in werkkopie'); };
  const contract = maakContract({ db: { get data() { return niet(); } }, save: niet });
  const kern = { tenant: { contract, register: { vanWerkruimte: niet } } };
  const vorige = process.env.NODE_ENV; process.env.NODE_ENV = 'production';
  let deuren, rollen;
  try {
    deuren = require('../server/bedrijf/deuren')({ kern, W: niet });
    rollen = require('../server/bedrijf/rollen')({ app: { post() {} }, ...deuren,
      dag: () => '2026-12-08', save: niet });
  } finally {
    if (vorige === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = vorige;
  }
  const identiteit = require('../server/bedrijf/productie-identiteit')({ productie: true });
  const req = { body: { werkruimte: 'W1' }, session: { key: 'user-42', account: { actief: 1 } } };
  const res = { code: 200, set() {}, status(n) { this.code = n; return this; }, json(b) { this.body = b; return this; } };
  const poort = () => identiteit.metCollectieContext(req, res, data, gebonden => rollen.werkPoort(gebonden, res));
  return { data, kern, deuren, req, res, poort, contract };
}
test('identiteit, rollen en quotum lezen dezelfde werkkopie zonder cache of save', () => {
  const s = omgeving(), g = s.poort();
  assert.equal(g.w, s.data.werkruimtes.W1);
  assert.equal(g.l, s.data.werkruimtes.W1.leden.L);
  assert.ok(g.rechten.includes('project'));
  assert.equal(s.data.tenants.T.contract.teller.n, 1);
  assert.equal(s.poort(), null); assert.equal(s.res.code, 429);
  assert.equal(s.data.tenants.T.contract.teller.n, 1);
  assert.equal(s.data.tenants.T.contract.teller.geweigerd, 1);
});
test('quotumpoort staat voor de gedeelde domeinafronding', () => {
  const s = omgeving(), w = s.data.werkruimtes.W1;
  const plan = w.handelplannen.P = { id: 'P', handeling: 'taak.maak', werkruimte: 'W1',
    lidId: 'L', door: 'Pia', velden: { titel: 'Controle' } };
  let id = 0;
  const deps = { rid: () => 'id-' + ++id, nu: () => '2026-12-08', zetWie() {}, log() {} };
  const rond = require('../server/bedrijf/handeling-afronding')({ ...deps,
    voerUit: require('../server/bedrijf/handeling-uitvoering')(deps) });
  const g = s.poort(); assert.equal(rond(g, plan).uit.ok, true);
  const tweede = w.handelplannen.Q = { ...plan, id: 'Q' };
  const geblokkeerd = s.poort(); assert.equal(geblokkeerd, null);
  assert.equal(rond(geblokkeerd, tweede).bon, null);
  assert.equal(Object.keys(w.taken).length, 1);
  assert.equal(w.actiebonnen.length, 1); assert.equal(w.handelplannen.Q, tweede);
});
test('verlopen en alleen-lezenrollen worden in de werkkopie opnieuw gerekend', () => {
  for (const rollen of [[{ id: 'projectleider', tot: '2026-12-07' }],
    [{ id: 'projectleider' }, { id: 'auditor' }]]) {
    const s = omgeving(); s.data.werkruimtes.W1.leden.L.rollen = rollen;
    const g = s.poort(); assert.ok(g);
    if (rollen.length === 1) assert.equal(g.rechten.includes('project'), false);
    else assert.equal(g.alleenLezen, true);
  }
});
test('ontbrekende quota-engine valt dicht, tenantloze werkruimte behoudt expliciete betekenis', () => {
  const s = omgeving(); delete s.kern.tenant.contract.telInWerkkopie;
  assert.equal(s.poort(), null); assert.equal(s.res.code, 503);
  assert.equal(s.data.tenants.T.contract.teller, undefined);
  const zonder = omgeving(); zonder.data.tenants = {};
  assert.ok(zonder.poort()); assert.equal(zonder.res.code, 200);
});
test('werkkopieteller gebruikt dezelfde grenzen, uurwisseling en weigering als gewone teller', () => {
  const s = omgeving(), t = s.data.tenants.T, kopie = structuredClone(t);
  t.contract.teller = { uur: -1, n: 99, geweigerd: 99 };
  kopie.contract.teller = { ...t.contract.teller };
  let saves = 0;
  const gewoon = maakContract({ db: { data: { tenants: { T: kopie } } }, save: () => { saves++; } });
  assert.deepEqual(s.contract.telInWerkkopie(t), gewoon.tel('T'));
  assert.deepEqual(s.contract.telInWerkkopie(t), gewoon.tel('T'));
  assert.deepEqual(t, kopie); assert.equal(saves, 2);
  for (const ongeldig of [undefined, [], false, 'T'])
    assert.throws(() => s.contract.telInWerkkopie(ongeldig), /tenantwerkkopie/);
  assert.deepEqual(s.contract.telInWerkkopie(null), { ok: true, buitenContract: true });
});
