/* REQUEST acceptance acknowledges a request, never content; replies are separate
   owner contracts and a closed request cannot authorize a pending response. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const root = '../';
const make = require(root + 'server/kern/bestanden-drop');
const C = require(root + 'server/kern/bestanden-drop-contract');
const { versie } = require(root + 'server/kern/document-contracten');
function fixture() {
  let onWrite = () => {};
  const file = { id: 'source', ref: 'blob', mime: 'text/plain', bytes: Buffer.byteLength(C.FIXTURE), versies: [], gedeeldMet: [] };
  let all = { 'lid:bob': { items: [file], mappen: [] } }, time = Date.now(), writes = 0;
  const env = { NODE_ENV: 'test', RTG_DROP_PILOT: '1', RTG_DROP_COPY_PILOT: '1', RTG_DROP_REQUEST_PILOT: '1' };
  const drop = make({ env, store: 'sqlite', now: () => time, QUOTUM: 100, MAX_ITEMS: 5,
    leesBytes: () => Buffer.from(C.FIXTURE), schrijfBytes: () => { const ref = 'copy-' + (++writes); onWrite(); return ref; },
    keyVanCodenaam: async code => ['alice', 'bob'].includes(code) ? { key: code } : null,
    bewerkCollectie: async (_, fn) => { const next = structuredClone(all); const r = fn(next, () => true); all = next; return r; } });
  const run = (action, body = {}, actor = 'alice') => drop.execute(actor, action, body, () => true, actor + '-session');
  const confirm = r => ({ intentId: r.intent.intentId, expectedVersion: r.intent.version, confirmationDigest: r.intent.confirmationDigest });
  const request = async (responseVerb = 'COPY') => {
    const draft = await run('prepare', { verb: 'REQUEST', responseVerb, recipient: 'bob', operationId: randomUUID() });
    assert.equal(draft.ok, true, JSON.stringify(draft));
    return run('offer', confirm(draft));
  };
  const reply = (id, verb = 'COPY') => run('prepare', { verb, inReplyTo: id, operationId: randomUUID(), id: file.id,
    expectedVersion: versie(file), recipient: 'alice' }, 'bob');
  return { drop, run, confirm, request, reply, env, all: () => all, writes: () => writes, beforeWrite: fn => { onWrite = fn; }, tick: ms => { time += ms; } };
}
test('REQUEST can be offered without owning a file; accepting it grants or copies nothing', async () => {
  const f = fixture(), offered = await f.request();
  assert.equal(offered.intent.verb, 'REQUEST');
  const accepted = await f.run('accept', f.confirm(offered), 'bob');
  assert.equal(accepted.intent.status, 'COMPLETED'); assert.equal(accepted.intent.grantEpoch, 0);
  assert.equal(accepted.intent.receipt.capability, 'documents.drop.request');
  const consent = await f.run('consent');
  assert.equal(consent.items[0].tot, accepted.intent.responseExpiresAt);
  assert.equal(f.writes(), 0); assert.equal(f.all()['lid:alice'].items.length, 0);
  assert.equal((await f.run('read', { intentId: offered.intent.intentId }, 'bob')).status, 409);
});
test('a reply is a separate intent and requires confirmation by both original actors', async () => {
  const f = fixture(), requested = await f.request(), id = requested.intent.intentId;
  assert.equal((await f.reply(id)).status, 409, 'an unaccepted request cannot be answered');
  await f.run('accept', f.confirm(requested), 'bob');
  const reply = await f.reply(id); assert.equal(reply.ok, true, JSON.stringify(reply));
  assert.notEqual(reply.intent.intentId, id); assert.equal(reply.intent.inReplyTo, id); assert.equal(f.writes(), 0);
  assert.equal((await f.run('accept', f.confirm(reply), 'alice')).status, 404);
  const offered = await f.run('offer', f.confirm(reply), 'bob'); assert.equal(f.writes(), 0);
  const copied = await f.run('accept', f.confirm(offered), 'alice');
  assert.equal(copied.intent.status, 'COMPLETED'); assert.equal(f.writes(), 1);
  assert.equal(f.all()['lid:alice'].items.length, 1);
});
test('closing an accepted request prevents a prepared response from executing', async () => {
  const f = fixture(), requested = await f.request(), id = requested.intent.intentId;
  await f.run('accept', f.confirm(requested), 'bob');
  const reply = await f.reply(id); assert.equal(reply.ok, true, JSON.stringify(reply));
  await f.run('revoke', { intentId: id });
  const denied = await f.run('offer', f.confirm(reply), 'bob');
  assert.equal(denied.status, 410); assert.equal(f.writes(), 0);
});
test('a completed SHARE answer has its own access lifetime and explicit revocation', async () => {
  const f = fixture(), requested = await f.request('SHARE');
  await f.run('accept', f.confirm(requested), 'bob');
  const reply = await f.reply(requested.intent.intentId, 'SHARE');
  const offered = await f.run('offer', f.confirm(reply), 'bob');
  const accepted = await f.run('accept', f.confirm(offered));
  assert.equal(accepted.intent.receipt.capability, 'documents.drop.view');
  assert.equal(accepted.intent.receipt.inReplyTo, requested.intent.intentId);
  assert.equal(f.writes(), 0);
  await f.run('revoke', { intentId: requested.intent.intentId });
  f.env.RTG_DROP_REQUEST_PILOT = '0';
  assert.equal((await f.run('read', { intentId: reply.intent.intentId })).text, C.FIXTURE);
  await f.run('revoke', { intentId: reply.intent.intentId }, 'bob');
  assert.equal((await f.run('read', { intentId: reply.intent.intentId })).status, 410);
});

test('REQUEST flag is closed by default and closing it blocks pending replies but not revocation', async () => {
  const f = fixture(); delete f.env.RTG_DROP_REQUEST_PILOT;
  const body = { verb: 'REQUEST', responseVerb: 'COPY', recipient: 'bob', operationId: randomUUID() };
  assert.equal((await f.run('prepare', body)).code, 'drop_request_disabled');
  f.env.RTG_DROP_REQUEST_PILOT = '1'; const requested = await f.request();
  await f.run('accept', f.confirm(requested), 'bob'); const reply = await f.reply(requested.intent.intentId);
  f.env.RTG_DROP_REQUEST_PILOT = '0';
  assert.equal((await f.run('inspect', { intentId: reply.intent.intentId }, 'bob')).enabled, false);
  assert.equal((await f.run('offer', f.confirm(reply), 'bob')).code, 'drop_request_disabled');
  assert.equal((await f.run('revoke', { intentId: requested.intent.intentId })).intent.status, 'REVOKED');
});
test('response profile and request authority cannot be widened or supplied by the client', async () => {
  const f = fixture(), body = { verb: 'REQUEST', responseVerb: 'COPY', recipient: 'bob', operationId: randomUUID() };
  const draft = await f.run('prepare', body); assert.equal(draft.ok, true);
  assert.equal((await f.run('prepare', { ...body, responseVerb: 'SHARE' })).status, 409);
  for (const extra of [{ id: 'foreign' }, { expectedVersion: 'a'.repeat(64) }, { inReplyTo: 'a'.repeat(64) }, { actorId: 'bob' }])
    assert.equal((await f.run('prepare', { ...body, ...extra })).status, 400);
  const offered = await f.run('offer', f.confirm(draft)); await f.run('accept', f.confirm(offered), 'bob');
  const file = f.all()['lid:bob'].items[0];
  const reply = { verb: 'SHARE', inReplyTo: offered.intent.intentId, id: file.id,
    expectedVersion: versie(file), recipient: 'alice', operationId: randomUUID() };
  assert.equal((await f.run('prepare', reply, 'bob')).code, 'drop_request_profile');
  assert.equal((await f.run('prepare', { ...reply, verb: 'COPY', recipient: 'bob' })).status, 404);
});
test('request expiry or flag loss during COPY byte persistence prevents recipient publication', async () => {
  for (const change of [f => f.tick(61 * 60000), f => { f.env.RTG_DROP_REQUEST_PILOT = '0'; }]) {
    const f = fixture(), requested = await f.request(); await f.run('accept', f.confirm(requested), 'bob');
    const reply = await f.reply(requested.intent.intentId), offered = await f.run('offer', f.confirm(reply), 'bob');
    f.beforeWrite(() => change(f));
    const result = await f.run('accept', f.confirm(offered));
    assert.ok([410, 503].includes(result.status), JSON.stringify(result));
    assert.equal(f.all()['lid:alice'].items.length, 0);
    assert.equal(f.all()['lid:bob'].dropIntents[reply.intent.intentId].receipt, undefined);
  }
});

test('Link describes REQUEST as an acknowledgement without transfer, never as read access', async () => {
  const f = fixture(), offered = await f.request();
  const inspect = require('../server/kern/bestanden-drop-link-inspect')({ drop: f.drop });
  const result = await inspect(f.confirm(offered), { key: 'bob', sessionBinding: 'bob-session', authority: () => true });
  assert.equal(result.ok, true, JSON.stringify(result)); assert.equal(result.card.verb, 'REQUEST');
  assert.equal(result.card.scope, 'request'); assert.equal(result.card.transport, 'NONE');
  assert.match(result.card.consequence, /geen bestand of leesrecht/); assert.equal(f.writes(), 0);
});
