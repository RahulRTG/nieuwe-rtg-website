/* New Drop effects require current social admission; contact alone never grants object access.
   Isolated policy/transaction-port tests; real HTTP coverage lives in the COPY fixtures. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { FIXTURE } = require('../server/kern/bestanden-drop-contract');
const { versie } = require('../server/kern/document-contracten');
function fixture(admission) {
  const item = { id: 'synthetic', ref: 'blob', mime: 'text/plain', bytes: Buffer.byteLength(FIXTURE) };
  const all = { 'lid:alice': { items: [item] } };
  const api = require('../server/kern/bestanden-drop')({ store: 'sqlite',
    env: { NODE_ENV: 'test', RTG_DROP_PILOT: '1' }, leesBytes: () => Buffer.from(FIXTURE),
    keyVanCodenaam: async () => ({ key: 'bob' }),
    bewerkCollectie: async (_, fn) => fn(all, admission) });
  const run = (action, b = {}, key = 'alice') => api.execute(key, action, b, () => true, key + '-session');
  const prepare = () => run('prepare', { operationId: randomUUID(), id: item.id, expectedVersion: versie(item), recipient: 'bob' });
  const confirm = r => ({ intentId: r.intent.intentId, expectedVersion: r.intent.version, confirmationDigest: r.intent.confirmationDigest });
  return { run, prepare, confirm, all };
}
test('missing or non-true admission cannot prepare an unsolicited Drop', async () => {
  for (const admit of [undefined, () => false, () => 'true', () => null]) {
    const f = fixture(admit), r = await f.prepare();
    assert.equal(r.status, 404); assert.equal(f.all['lid:alice'].dropIntents, undefined);
  }
});
test('new offers and acceptance recheck current admission; no permission comes from contact alone', async () => {
  let allowed = true;
  const f = fixture((sender, recipient) => { assert.equal(sender, 'alice'); assert.equal(recipient, 'bob'); return allowed; });
  const draft = await f.prepare(); assert.equal(draft.ok, true);
  assert.equal((await f.run('list', {}, 'bob')).items.length, 0);
  allowed = false;
  assert.equal((await f.run('offer', f.confirm(draft))).status, 404);
  allowed = true;
  const offered = await f.run('offer', f.confirm(draft)); assert.equal(offered.intent.status, 'OFFERED');
  const id = { intentId: offered.intent.intentId };
  assert.equal((await f.run('read', id, 'bob')).status, 404);
  allowed = false;
  assert.equal((await f.run('list', {}, 'bob')).items.length, 0);
  assert.equal((await f.run('inspect', id, 'bob')).status, 404);
  assert.equal((await f.run('accept', f.confirm(offered), 'bob')).status, 404);
  assert.equal((await f.run('inspect', id)).enabled, false);
  assert.equal((await f.run('revoke', id)).intent.status, 'REVOKED');
});

test('social owner admits accepted connections only, with both block sources and guardian approval', () => {
  const { overdracht } = require('../server/kern/sociaal/toelating');
  const connected = () => ({ connections: [{ a: 'alice', b: 'bob', status: 'accepted' }], blocks: [], connectionBlocks: {} });
  const ok = connected(); assert.equal(overdracht(ok, 'alice', 'bob'), true); assert.equal(overdracht(ok, 'bob', 'alice'), true);
  assert.equal(overdracht(ok, 'alice', 'eve'), false); assert.equal(overdracht({}, 'alice', 'bob'), false);
  for (const change of [d => d.connections[0].status = 'pending', d => d.connections[0].voogdWacht = ['guardian'],
    d => d.blocks.push({ door: 'bob', doel: 'alice' }), d => d.blocks.push({ door: 'alice', doel: 'bob' }),
    d => d.connectionBlocks.bob = { alice: {} }, d => d.connectionBlocks.alice = { bob: {} }]) {
    const data = connected(); change(data); assert.equal(overdracht(data, 'alice', 'bob'), false);
  }
});
test('admission transaction reads fresh owner collections and never edits the relationship graph', async () => {
  let stored = { bestanden: {}, connections: [], blocks: [], connectionBlocks: {} }, entered = false;
  const tx = require('../server/kern/bestanden-drop-opslag')(async (types, fn, options) => {
    assert.deepEqual(types, { bestanden: 'kaart', connections: 'lijst', blocks: 'lijst', connectionBlocks: 'kaart' });
    assert.equal(options.duurzaam, true); entered = true;
    const copy = structuredClone(stored), result = fn(copy); assert.deepEqual(copy, stored); return result;
  });
  const read = () => tx('bestanden', (_, admit) => admit('alice', 'bob'), { duurzaam: true });
  assert.equal(await read(), false); assert.equal(entered, true);
  stored.connections.push({ a: 'alice', b: 'bob', status: 'accepted' }); assert.equal(await read(), true);
  stored.blocks.push({ door: 'bob', doel: 'alice' }); assert.equal(await read(), false);
});
