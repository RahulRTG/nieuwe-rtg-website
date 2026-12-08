'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const maakIdentiteit = require('../server/bedrijf/productie-identiteit');

/* Echte productiepoort, deuren, rollen en startassembler. Alleen de
   opslagadapter is een gecontroleerde fixture: dit is geen PostgreSQL-proef. */
function omgeving() {
  let stand = { tenants: { T: { actief: true, werkruimtes: ['W1'], levensloop: { stand: 'actief' } } },
    werkruimtes: { W1: { code: 'W1', naam: 'Werk', leden: {
      L1: { id: 'L1', naam: 'Lid', status: 'actief', rtgKey: 'user-42', rollen: [{ id: 'projectleider' }] }
    } } } };
  const geladen = [], routes = {}, db = { data: {}, async verversVerzoekCollectie(naam) {
    geladen.push(naam);
    db.data[naam] = structuredClone(stand[naam]);
  } };
  const poort = maakIdentiteit({ productie: true, db });
  const kern = { accounts: { isActief: u => u && u.actief === 1 } }, vorig = process.env.NODE_ENV;
  let sctx;
  try {
    process.env.NODE_ENV = 'production';
    const deuren = require('../server/bedrijf/deuren')({ kern, W: () => db.data.werkruimtes,
      eigenVeld: (o, k) => Object.hasOwn(o || {}, k) ? o[k] : null, sleutels: {} });
    sctx = { ...deuren, kern, crypto, app: { post: (pad, fn) => { routes[pad] = fn; } },
      dag: () => '2026-12-08', save() {}, schoon: x => String(x || '') };
    Object.assign(sctx, require('../server/bedrijf/rollen')(sctx));
    kern.bedrijf = sctx;
    require('../server/bedrijf/start')(sctx);
  } finally {
    if (vorig === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = vorig;
  }
  sctx.startBron('taken', 'project', g => ({ lid: g.l.id, aantal: 1 }), 'werkruimte');
  const leesExperience = require('../server/bedrijf/experience')(sctx, poort);
  async function vraag(body = {}, key = 'user-42', experience = false) {
    const req = { path: '/api/bedrijf/start', body: { werkruimte: 'W1', ...body },
      session: { key, account: { actief: 1 } } };
    const uit = { status: 200, body: null, headers: {} };
    const res = { set(k, v) { uit.headers[k] = v; return this; },
      status(n) { uit.status = n; return this; }, json(b) { uit.body = b; return this; } };
    if (experience) await leesExperience(req, res, view => res.json(view));
    else await poort.laadContext(req, res, () => routes['/api/bedrijf/start'](req, res));
    return uit;
  }
  return { vraag, db, geladen, get stand() { return stand; }, set stand(s) { stand = s; } };
}

test('zakelijke start gebruikt verse productiecontext en actuele rollen, niet clientvelden of oude objecten', async () => {
  const o = omgeving();
  const a = await o.vraag({ beeld: 'werkruimte', key: 'user-999', lidId: 'verzonnen', contextId: 'verzonnen' });
  assert.equal(a.status, 200);
  assert.equal(a.body.context.bindings.membership.id, 'L1');
  assert.equal(a.body.context.brokerEnabled, false);
  assert.equal(a.body.blokken.taken.lid, 'L1');
  assert.ok(a.body.commandHandelingen.some(h => h.id === 'taak.maak'));
  assert.deepEqual(o.geladen, ['tenants', 'werkruimtes']);
  assert.doesNotMatch(JSON.stringify(a.body), /verzonnen|user-999/);
  o.stand.werkruimtes.W1.leden.L1.rollen = [{ id: 'projectleider', tot: '2026-12-07' }];
  const b = await o.vraag({ beeld: 'werkruimte' });
  assert.equal(b.status, 200);
  assert.equal(b.body.context.id, a.body.context.id);
  assert.notEqual(b.body.context.authorityRevision, a.body.context.authorityRevision);
  assert.equal(b.body.blokken.taken, undefined);
  assert.deepEqual(b.body.snelleActies, []);
  assert.deepEqual(b.body.commandHandelingen, [], 'verlopen rol verdwijnt ook uit de commando-inventaris');
  assert.deepEqual(o.geladen, ['tenants', 'werkruimtes', 'tenants', 'werkruimtes']);
});

test('Experience-adapter gebruikt dezelfde verse productiepoort en valt dicht na tenantintrekking', async () => {
  const o = omgeving();
  const a = await o.vraag({}, 'user-42', true);
  assert.equal(a.status, 200);
  assert.equal(a.body.beeld, 'werkruimte');
  assert.equal(a.body.context.bindings.membership.id, 'L1');
  assert.ok(a.body.commandHandelingen.some(h => h.id === 'taak.maak'));
  assert.deepEqual(o.geladen, ['tenants', 'werkruimtes']);
  o.stand.tenants.T.actief = false;
  const b = await o.vraag({}, 'user-42', true);
  assert.equal(b.status, 403);
  assert.equal(b.body.blokken, undefined);
  assert.equal(b.body.commandHandelingen, undefined);
  assert.deepEqual(o.geladen, ['tenants', 'werkruimtes', 'tenants', 'werkruimtes']);
});

test('intrekking, vreemde actor en tenantafsluiting geven geen context of werkgegevens', async () => {
  for (const verander of [
    o => { o.stand.werkruimtes.W1.leden.L1.status = 'uitdienst'; },
    o => { o.stand.tenants.T.actief = false; },
    o => { o.stand.tenants.T.levensloop.stand = 'gesloten'; },
    o => { o.stand.tenants.T2 = structuredClone(o.stand.tenants.T); }
  ]) {
    const o = omgeving();
    assert.equal((await o.vraag()).status, 200);
    verander(o);
    const r = await o.vraag();
    assert.equal(r.status, 403);
    assert.equal(r.body.context, undefined);
    assert.equal(r.body.blokken, undefined);
  }
  assert.equal((await omgeving().vraag({}, 'user-99')).status, 403);
  assert.equal((await omgeving().vraag({ lidToken: 'oude-sleutel' })).status, 400);
});

test('dubbel lidmaatschap voor dezelfde actor wordt geweigerd ongeacht volgorde of status', async () => {
  for (const status of ['actief', 'uitdienst']) for (const omgekeerd of [false, true]) {
    const o = omgeving(), leden = o.stand.werkruimtes.W1.leden;
    const dubbel = { ...structuredClone(leden.L1), id: 'L2', status, rollen: [{ id: 'directie' }] };
    o.stand.werkruimtes.W1.leden = omgekeerd ? { L2: dubbel, ...leden } : { ...leden, L2: dubbel };
    const r = await o.vraag();
    assert.equal(r.status, 403);
    assert.equal(r.body.context, undefined);
  }
});

test('opslaguitval na een geldig verzoek valt niet terug op de oude context', async () => {
  const o = omgeving();
  assert.equal((await o.vraag()).status, 200);
  o.db.verversVerzoekCollectie = async () => { throw new Error('interne opslagdetails'); };
  const r = await o.vraag();
  assert.equal(r.status, 503);
  assert.equal(r.body.context, undefined);
  assert.doesNotMatch(JSON.stringify(r), /interne opslagdetails/);
});
