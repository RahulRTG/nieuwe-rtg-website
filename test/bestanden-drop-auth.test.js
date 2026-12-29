/* Real member middleware and Drop route/core; only session/collection I/O is controlled. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const authFactory = require('../server/opzet/lid-auth');
const maakDrop = require('../server/kern/bestanden-drop');
const { FIXTURE } = require('../server/kern/bestanden-drop-contract');
const { versie } = require('../server/kern/document-contracten');
const mount = require('../server/routes/bestanden-drop-routes');
function deferred() { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; }
for (const stage of ['recipient', 'collection']) {
  for (const change of ['key', 'account-id', 'account-removed', 'codename', 'tier', 'boardroom']) {
    test('member authority rejects in-place ' + change + ' change during ' + stage + ' wait', async () => {
      const sess = { key: 'alice', tier: 'rtg', account: { id: 'alice-id', codename: 'ALICE' } };
      let blocked = false;
      const auth = authFactory({ DEMO: false, PERSONAS: { rtg: { codename: 'DEMO' } },
        resolveSession: () => sess, lidBoardUit: (_, fn) => blocked && fn === 'files',
        lidPadFunctie: p => p.startsWith('/api/bestanden/') ? 'files' : 'other',
        contractStandVoor: () => null, bezitsbewijs: { zwaarPad: () => false }, dirTouch() {} });
      const entered = deferred(), resume = deferred();
      async function wait(at) { if (stage === at) { entered.resolve(); await resume.promise; } }
      const item = { id: 'synthetic', ref: 'blob', mime: 'text/plain', bytes: Buffer.byteLength(FIXTURE),
        documentRevision: 7, versies: [{ ref: 'old' }], gedeeldMet: ['existing'], weg: false };
      const all = { 'lid:alice': { items: [item], documentOperations: { existing: { receipt: 'kept' } } } };
      const before = structuredClone(all);
      const drop = maakDrop({ store: 'sqlite', env: { NODE_ENV: 'test', RTG_DROP_PILOT: '1' },
        leesBytes: () => Buffer.from(FIXTURE), keyVanCodenaam: async () => { await wait('recipient'); return { key: 'bob' }; },
        bewerkCollectie: async (_, fn) => { await wait('collection'); return fn(all, () => true); } });
      const routes = new Map();
      mount({ app: { post: (path, a, handler) => routes.set(path, { a, handler }) }, auth, bestanden: { drop } });
      const path = '/api/bestanden/drop/prepare', route = routes.get(path);
      const req = { path, method: 'POST', get: h => h === 'authorization' ? 'Bearer session-token' : null,
        body: { id: item.id, expectedVersion: versie(item), operationId: randomUUID(), recipient: 'BOB' } };
      let status = 200; const done = deferred();
      const res = { set() {}, append() {}, type() {}, status(n) { status = n; return this; }, json(body) { done.resolve({ status, body }); } };
      route.a(req, res, () => route.handler(req, res));
      await entered.promise;
      if (change === 'key') sess.key = 'someone-else';
      if (change === 'account-id') sess.account.id = 'someone-else';
      if (change === 'account-removed') delete sess.account;
      if (change === 'codename') sess.account.codename = 'CHANGED';
      if (change === 'tier') sess.tier = 'business';
      if (change === 'boardroom') { blocked = true; req.path = '/api/other'; }
      resume.resolve();
      assert.equal((await done.promise).status, 401);
      assert.deepEqual(all, before, 'no intent or document write after authority changed');
    });
  }
}
