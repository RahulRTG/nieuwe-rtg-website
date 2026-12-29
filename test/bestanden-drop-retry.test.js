/* Owner-kernel proof with a transactional store/byte fixture; the HTTP and PG
   suites separately qualify the real adapters. No transport response cache. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const C = require('../server/kern/bestanden-drop-contract');
function fixture() {
  const item = { id: 'synthetic', ref: 'source', mime: 'text/plain', bytes: C.FIXTURE.length,
    versies: [], gedeeldMet: [], weg: false };
  let all = { 'lid:alice': { items: [item] }, 'lid:bob': { items: [] } }, writes = 0, lose = false;
  const env = { NODE_ENV: 'test', RTG_DROP_PILOT: '1', RTG_DROP_COPY_PILOT: '1', RTG_DROP_REQUEST_PILOT: '1' };
  const api = require('../server/kern/bestanden-drop')({ store: 'sqlite', env, QUOTUM: 1000, MAX_ITEMS: 10,
    now: Date.now, leesBytes: () => Buffer.from(C.FIXTURE), schrijfBytes: () => 'copy-' + (++writes),
    keyVanCodenaam: async key => ({ key }),
    bewerkCollectie: async (_name, work) => { const next = structuredClone(all); const value = work(next, () => true);
      all = next; if (lose) { lose = false; throw Error('committed response lost'); } return value; } });
  const input = verb => ({ operationId: randomUUID(), recipient: 'bob', verb,
    ...(verb === 'REQUEST' ? { responseVerb: 'COPY' } : { id: 'synthetic', expectedVersion: require('../server/kern/document-contracten').versie(item) }) });
  const run = (action, body, actor = 'alice', key = body.operationId || body.intentId) =>
    api.execute(actor, action, body, () => true, actor + '-session', key);
  const confirm = r => ({ intentId: r.intent.intentId, expectedVersion: r.intent.version, confirmationDigest: r.intent.confirmationDigest });
  return { run, input, confirm, env, all: () => all, writes: () => writes, lose: () => { lose = true; } };
}
test('one header binds the full request; actor and route namespaces remain distinct', async () => {
  const f = fixture(), key = randomUUID(), body = f.input('COPY');
  const p = await f.run('prepare', body, 'alice', key);
  assert.deepEqual(await f.run('prepare', Object.fromEntries(Object.entries(body).reverse()), 'alice', key), p);
  assert.equal((await f.run('prepare', { ...body, operationId: randomUUID() }, 'alice', key)).status, 409);
  assert.equal(Object.keys(f.all()['lid:alice'].dropIntents).length, 1);
  const o = await f.run('offer', f.confirm(p), 'alice', key);
  const a = await f.run('accept', f.confirm(o), 'bob', key);
  assert.equal(a.intent.status, 'COMPLETED');
  assert.equal((await f.run('accept', { ...f.confirm(o), expectedVersion: 999 }, 'bob', key)).status, 409);
  assert.equal(f.writes(), 1); assert.equal(f.all()['lid:bob'].items.length, 1);
  assert.equal(JSON.stringify(a).includes('requests'), false);
  assert.equal(JSON.stringify(f.all()['lid:alice'].dropIntents[p.intent.intentId].requests).includes(key), false);
});
test('capacity is checked before COPY bytes; revocation retains reserved capacity with the flag off', async () => {
  const f = fixture(), p = await f.run('prepare', f.input('COPY')), ref = f.confirm(p), key = randomUUID();
  const o = await f.run('offer', ref, 'alice', key);
  const limit = require('../server/kern/bestanden-drop-retry').LIMIT;
  for (let n = 2; n < limit; n++) assert.equal((await f.run('offer', ref, 'alice', randomUUID())).ok, true);
  assert.equal((await f.run('accept', f.confirm(o), 'bob')).code, 'drop_retry_capacity');
  assert.equal(f.writes(), 0); assert.equal(f.all()['lid:bob'].items.length, 0);
  assert.deepEqual(await f.run('offer', ref, 'alice', key), o);
  f.env.RTG_DROP_PILOT = '0';
  assert.equal((await f.run('revoke', { intentId: o.intent.intentId })).intent.status, 'REVOKED');
});
test('a lost completed response resolves one copy and one binding; changed content cannot replay it', async () => {
  const f = fixture(), p = await f.run('prepare', f.input('COPY')), o = await f.run('offer', f.confirm(p));
  const key = randomUUID(), ref = f.confirm(o); f.lose();
  assert.equal((await f.run('accept', ref, 'bob', key)).status, 503);
  const result = await f.run('accept', ref, 'bob', key);
  assert.equal(result.intent.status, 'COMPLETED'); assert.equal(f.writes(), 1);
  const entries = f.all()['lid:alice'].dropIntents[o.intent.intentId].requests;
  assert.equal(entries.filter(x => x.action === 'accept').length, 1);
  assert.equal((await f.run('accept', { ...ref, confirmationDigest: 'a'.repeat(64) }, 'bob', key)).status, 409);
  assert.equal(f.writes(), 1);
});
test('SHARE and REQUEST retries re-read revocation instead of returning the prior receipt', async () => {
  for (const verb of ['SHARE', 'REQUEST']) {
    const f = fixture(), p = await f.run('prepare', f.input(verb)), o = await f.run('offer', f.confirm(p));
    const key = randomUUID(), ref = f.confirm(o), accepted = await f.run('accept', ref, 'bob', key);
    assert.equal(accepted.intent.status, 'COMPLETED'); assert.equal(f.writes(), 0);
    await f.run('revoke', { intentId: o.intent.intentId });
    assert.equal((await f.run('accept', ref, 'bob', key)).code, 'drop_revoked');
    const current = await f.run('inspect', { intentId: o.intent.intentId });
    assert.deepEqual(current.intent.receipt, accepted.intent.receipt);
  }
});
