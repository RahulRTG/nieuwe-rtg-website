/* The actual Link route borrows the member gate and preserves its live authority.
   Controlled source wait; no private data and no independent identity resolver. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const authFactory = require('../server/opzet/lid-auth');
const mount = require('../server/routes/link');
const makeInspect = require('../server/kern/bestanden-drop-link-inspect');
const { POLICY } = require('../server/kern/bestanden-drop-contract');
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
for (const change of ['session', 'key', 'account', 'tier', 'boardroom']) {
  test('Link rechecks member ' + change + ' after the source wait', async () => {
    let live = true, blocked = false;
    const sess = { key: 'recipient', tier: 'rtg', account: { id: 'account', codename: 'RECIPIENT' } };
    const resolveSession = () => live ? sess : null;
    const auth = authFactory({ DEMO: false, PERSONAS: { rtg: {} }, resolveSession,
      lidBoardUit: (_, feature) => blocked && feature === 'files',
      lidPadFunctie: p => p.startsWith('/api/bestanden/') ? 'files' : 'link',
      contractStandVoor: () => null, bezitsbewijs: { zwaarPad: () => false }, dirTouch() {} });
    const entered = deferred(), resume = deferred(), done = deferred(), routes = new Map();
    const ref = { intentId: 'a'.repeat(64), expectedVersion: 2, confirmationDigest: 'b'.repeat(64) };
    const inspect = makeInspect({ drop: { execute: async (_, action, body, valid, binding) => {
      assert.equal(action, 'inspect'); assert.match(binding, /^[a-f0-9]{64}$/); assert.equal(valid(), true);
      entered.resolve(); await resume.promise;
      return { ok: true, enabled: true, intent: { ...ref, version: 2, role: 'recipient', status: 'OFFERED', policy: POLICY, protocol: 'rxp/pilot-1' } };
    } } });
    mount({ app: { post: (path, ...handlers) => routes.set(path, handlers) }, express: { json: () => (_, __, next) => next() },
      auth, resolveSession, sessionFor: () => null,
      linkLos: async scanner => inspect(ref, scanner.documentContext) });
    const req = { path: '/api/link/los', method: 'POST', get: () => 'Bearer opaque-session', body: { tekst: 'opaque-code' } };
    let status = 200;
    const res = { set() {}, append() {}, status(s) { status = s; return this; }, json(body) { done.resolve({ status, body }); } };
    const handler = routes.get('/api/link/los').at(-1);
    handler(req, res);
    await entered.promise;
    if (change === 'session') live = false;
    if (change === 'key') sess.key = 'other';
    if (change === 'account') sess.account.id = 'other';
    if (change === 'tier') sess.tier = 'business';
    if (change === 'boardroom') blocked = true;
    resume.resolve();
    assert.equal((await done.promise).status, 401);
  });
}
