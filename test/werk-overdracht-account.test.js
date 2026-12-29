/* Route-boundary tests: the real WorkOS HTTP chain is qualified separately. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
async function scenario({ authority, during = () => {}, memberKey = 'user-42' } = {}) {
  const routes = new Map(), session = { key: 'user-42', account: { id: 42, actief: 1 } };
  const g = { w: { taken: { t: { id: 't' } } }, l: { id: 'a', rtgKey: memberKey },
    rechten: ['mens', 'project', 'kennis'], directie: false };
  let effects = 0, status = 200, result;
  const req = { path: '/api/bedrijf/overdracht/wijzig', session,
    body: { taakId: 't', handeling: 'voorstellen' }, lidAuthority: authority };
  require('../server/bedrijf/overdracht-routes')({ app: { post: (p, fn) => routes.set(p, fn) },
    kern: { bijeen: async fn => { during(req); return fn(); } }, werkPoort: () => g,
    praktijk: { wijzig() { effects++; return { ok: true }; } }, dag: () => '2026-12-27' });
  const res = { set() {}, status(n) { status = n; return this; }, json(v) { result = v; return this; } };
  await routes.get(req.path)(req, res); return { effects, status, result };
}
test('real-account handoff requires the existing current authority callback', async () => {
  for (const authority of [undefined, () => false, () => { throw Error('unavailable'); }]) {
    const r = await scenario({ authority }); assert.equal(r.status, 403); assert.equal(r.effects, 0);
  }
});
test('revoked or replaced account authority while waiting cannot enter the owner mutation', async () => {
  let current = true;
  const r = await scenario({ authority: () => current, during() { current = false; } });
  assert.equal(r.status, 403); assert.equal(r.effects, 0);
  const changed = await scenario({ authority: () => true, during(req) { req.session = { ...req.session, key: 'user-99' }; } });
  assert.equal(changed.status, 403); assert.equal(changed.effects, 0);
  const route = await scenario({ authority: () => true, during(req) { req.path = '/api/bedrijf/start'; } });
  assert.equal(route.status, 403); assert.equal(route.effects, 0);
});
test('an active account must still match the server-derived work member', async () => {
  const r = await scenario({ authority: () => true, memberKey: 'user-99' });
  assert.equal(r.status, 403); assert.equal(r.effects, 0);
  const valid = await scenario({ authority: pad => pad === '/api/bedrijf/overdracht/wijzig' });
  assert.equal(valid.status, 200); assert.equal(valid.effects, 1);
});
