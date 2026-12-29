'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const maak = require('../server/kern/consent-drop');
const base = { ok: true, toestemmingen: [{ laag: 'existing' }], storingen: [], nietGedekt: [{ id: 'drop-sync' }, { id: 'other' }] };
const context = { authority: () => true, sessionBinding: 'session' };
function make(execute) {
  return maak({ kern: { bestanden: { drop: { execute } } }, leesBestaand: () => structuredClone(base),
    LAGEN: [{ id: 'rtg-drop', termijn: 'venster', doel: 'synthetic-pilot' }] });
}
test('current consent awaits source and forwards server authority; synchronous readers disclose omission', async () => {
  const c = make(async (key, action, b, authority, session) => {
    assert.equal(key, 'owner'); assert.equal(action, 'consent'); assert.deepEqual(b, {});
    assert.equal(authority, context.authority); assert.equal(session, context.sessionBinding);
    return { ok: true, items: [{ laag: 'rtg-drop', id: '1', tot: '2099-01-01' }] };
  });
  assert.ok(c.consentVan('owner').nietGedekt.some(x => x.id === 'drop-sync'));
  const r = await c.consentVan('owner', context);
  assert.equal(r.toestemmingen.length, 2);
  assert.equal(r.toestemmingen[1].doel, 'synthetic-pilot');
  assert.deepEqual(r.nietGedekt, [{ id: 'other' }]);
});
test('storage outage is an explicit incomplete view; expired authority returns no old projection', async () => {
  const c = make(async () => { throw Error('SQL unavailable'); });
  const r = await c.consentVan('owner', context);
  assert.equal(r.storingen.length, 1); assert.ok(r.nietGedekt.some(x => x.id === 'drop-sync'));
  const expired = make(async () => ({ status: 401, error: 'session revoked' }));
  const denied = await expired.consentVan('owner', context);
  assert.equal(denied.status, 401); assert.equal(denied.toestemmingen, undefined);
});
test('revocation returns the awaited source outcome, including uncertain commit; context cannot be omitted', async () => {
  const c = make(async (key, action, b, authority) => {
    assert.equal(action, 'revoke'); assert.deepEqual(b, { intentId: 'id' }); assert.equal(authority, context.authority);
    return { status: 503, error: 'outcome unknown' };
  });
  assert.equal(c.intrekDrop('owner', 'id').status, 503);
  assert.equal((await c.intrekDrop('owner', 'id', context)).status, 503);
});
