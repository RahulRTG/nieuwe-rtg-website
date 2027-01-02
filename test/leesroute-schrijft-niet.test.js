/* Kijken is geen schrijven: de wensen- en personeelslijsten van een zaak lezen maakt geen
   lege vakken aan in de opslag. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');

function monteer(pad, extra = {}) {
  const routes = {}, db = { data: {} };
  const app = { post: (p, ...h) => { routes[p] = h.at(-1); }, get() {} };
  const kern = new Proxy({ app, db, crypto: require('node:crypto'), save() {}, schoon: (s, n) => String(s || '').slice(0, n), supplierAuth() {}, ...extra },
    { get: (o, k) => (k in o ? o[k] : () => {}) });
  require(pad)(kern);
  const roep = async p => { let uit; const res = { status: c => { uit = { status: c }; return res; }, json: b => { uit = { status: 200, ...uit, body: b }; return res; }, set: () => res };
    assert.ok(routes[p], p + ' bestaat niet: ' + Object.keys(routes).join(' '));
    await routes[p]({ body: {}, supplier: { code: 'Z', staff: [] }, actor: { name: 'M', role: 'manager', manager: true, staffId: 's1' } }, res); return uit; };
  return { roep, db };
}

test('de wensenlijst van een zaak lezen schrijft niets', async () => {
  const m = monteer('../server/routes/supplier/wensen');
  const r = await m.roep('/api/supplier/wensen');
  assert.deepEqual(r.body.wensen, []); assert.deepEqual(m.db.data, {});
  /* De lijst is niet altijd leeg: staat er een wens, dan komt die terug en blijft de opslag gelijk. */
  m.db.data.bedrijfsWensen = { Z: [{ tekst: 'Kassa', status: 'open' }] };
  const voor = JSON.stringify(m.db.data), gevuld = await m.roep('/api/supplier/wensen');
  assert.equal(gevuld.body.wensen.length, 1); assert.equal(JSON.stringify(m.db.data), voor);
});
test('het personeelsoverzicht lezen schrijft niets', async () => {
  const m = monteer('../server/routes/supplier/hrplus', { managerOnly: () => true, accounts: { listStaff: () => [] } });
  const r = await m.roep('/api/supplier/hr/overzicht');
  assert.equal(r.status, 200, JSON.stringify(r)); assert.deepEqual(m.db.data, {});
});
