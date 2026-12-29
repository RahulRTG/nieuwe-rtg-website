'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const maak = require('../server/kern/bestanden-drop');
const { FIXTURE } = require('../server/kern/bestanden-drop-contract');
const { versie } = require('../server/kern/document-contracten');
function fixture(extra = {}) {
  let time = Date.parse('2026-12-26T12:00:00Z');
  const item = { id: 'synthetic', ref: 'blob', mime: 'text/plain', bytes: Buffer.byteLength(FIXTURE), versies: [], gedeeldMet: [], weg: false };
  let all = { 'lid:alice': { items: [item] }, 'lid:bob': { items: [] } };
  const env = { NODE_ENV: 'test', RTG_DROP_PILOT: '1' };
  const api = maak({ store: 'sqlite', env, now: () => time, leesBytes: () => Buffer.from(FIXTURE),
    keyVanCodenaam: async code => ['alice', 'bob', 'eve'].includes(code) ? { key: code } : null,
    bewerkCollectie: async (name, fn) => { assert.equal(name, 'bestanden'); const next = structuredClone(all); const r = fn(next, () => true); all = next; return r; }, ...extra });
  const run = (action, b = {}, key = 'alice', authority = () => true, session = key + '-session') => api.execute(key, action, b, authority, session);
  const prepare = () => run('prepare', { operationId: randomUUID(), id: item.id, expectedVersion: versie(all['lid:alice'].items[0]), recipient: 'bob' });
  const confirm = r => ({ intentId: r.intent.intentId, expectedVersion: r.intent.version, confirmationDigest: r.intent.confirmationDigest });
  const offer = async () => { const r = await prepare(); assert.equal(r.ok, true, JSON.stringify(r)); return run('offer', confirm(r)); };
  return { run, prepare, offer, confirm, env, all: () => all, time: x => { time += x; } };
}
test('prepare, offer, recipient confirmation and read have separate effects; legacy permissions stay untouched', async () => {
  const f = fixture(), draft = await f.prepare(), id = { intentId: draft.intent.intentId };
  assert.equal((await f.run('list', {}, 'bob')).items.length, 0);
  assert.equal((await f.run('inspect', id, 'bob')).status, 404);
  assert.equal((await f.run('accept', f.confirm(draft), 'bob')).status, 404);
  const offered = await f.run('offer', f.confirm(draft));
  assert.equal(offered.intent.status, 'OFFERED');
  assert.equal((await f.run('read', id, 'bob')).status, 404);
  assert.equal((await f.run('accept', f.confirm(offered), 'eve')).status, 404);
  assert.equal((await f.run('accept', { ...f.confirm(offered), confirmationDigest: 'a'.repeat(64) }, 'bob')).status, 409);
  const accepted = await f.run('accept', f.confirm(offered), 'bob');
  assert.equal(accepted.intent.status, 'COMPLETED');
  assert.ok(accepted.intent.receipt.commitId);
  assert.equal((await f.run('read', id, 'bob')).text, FIXTURE);
  assert.deepEqual(f.all()['lid:alice'].items[0].gedeeldMet, []);
  assert.equal((await f.run('read', id, 'eve')).status, 404);
  assert.equal((await f.run('read', id, 'alice')).status, 404);
});
test('same operation replays; changed intent, session or forged authority fails', async () => {
  const f = fixture(), b = { operationId: randomUUID(), id: 'synthetic', expectedVersion: versie(f.all()['lid:alice'].items[0]), recipient: 'bob' };
  const r = await f.run('prepare', b);
  assert.deepEqual(await f.run('prepare', b), r);
  assert.equal((await f.run('prepare', { ...b, recipient: 'eve' })).code, 'drop_conflict');
  assert.equal((await f.run('prepare', { ...b, actorId: 'alice' })).status, 400);
  assert.equal((await f.run('offer', f.confirm(r), 'alice', () => true, 'another-session')).status, 409);
  assert.equal((await f.run('offer', f.confirm(r), 'alice', () => false)).status, 401);
  const offer = await f.run('offer', f.confirm(r));
  const a = await f.run('accept', f.confirm(offer), 'bob');
  const retry = await f.run('accept', f.confirm(offer), 'bob');
  assert.deepEqual(a.intent.receipt, retry.intent.receipt);
  assert.equal(retry.intent.grantEpoch, 1);
  assert.equal((await f.run('accept', { ...f.confirm(offer), expectedVersion: 999 }, 'bob')).status, 409);
});
test('revocation survives retries and kill switch; completed effect remains historical', async () => {
  const f = fixture(), offer = await f.offer(), id = { intentId: offer.intent.intentId };
  await f.run('accept', f.confirm(offer), 'bob');
  f.env.RTG_DROP_PILOT = '0';
  assert.equal((await f.run('read', id, 'bob')).code, 'drop_disabled');
  const revoked = await f.run('revoke', id);
  assert.equal(revoked.intent.status, 'REVOKED');
  assert.equal(revoked.intent.effectStatus, 'COMPLETED');
  assert.ok(revoked.intent.receipt);
  assert.equal((await f.run('revoke', id)).intent.grantEpoch, 2);
  f.env.RTG_DROP_PILOT = '1';
  assert.equal((await f.run('accept', f.confirm(offer), 'bob')).code, 'drop_revoked');
  assert.equal((await f.run('read', id, 'bob')).code, 'drop_revoked');
});
test('source changes, expiry and rejection never disclose newer bytes or grant access', async () => {
  const f = fixture(), offer = await f.offer(), id = { intentId: offer.intent.intentId };
  await f.run('accept', f.confirm(offer), 'bob');
  f.all()['lid:alice'].items[0].ref = 'new-version';
  assert.equal((await f.run('read', id, 'bob')).code, 'drop_source_changed');
  const g = fixture(), o = await g.offer();
  g.time(11 * 60000);
  assert.equal((await g.run('accept', g.confirm(o), 'bob')).code, 'drop_expired');
  const h = fixture(), r = await h.offer();
  await h.run('reject', { intentId: r.intent.intentId, expectedVersion: r.intent.version }, 'bob');
  assert.equal((await h.run('accept', h.confirm(r), 'bob')).status, 409);
  assert.equal((await h.run('read', { intentId: r.intent.intentId }, 'bob')).status, 404);
});
test('only the fixed synthetic object is admitted and production cannot enable the pilot', async () => {
  const f = fixture({ leesBytes: () => Buffer.from('real document') });
  assert.equal((await f.prepare()).code, 'drop_synthetic_only');
  const g = fixture(); g.env.NODE_ENV = 'production';
  assert.equal((await g.prepare()).code, 'drop_disabled');
  delete g.env.NODE_ENV; assert.equal((await g.prepare()).code, 'drop_disabled');
  const h = fixture({ store: 'json' });
  assert.equal((await h.prepare()).code, 'drop_storage');
});
test('authority and flag are rechecked after waiting for the storage lock', async () => {
  let valid = true;
  const f = fixture({ bewerkCollectie: async (name, fn) => { valid = false; return fn({}); } });
  assert.equal((await f.run('list', {}, 'alice', () => valid)).status, 401);
  const g = fixture({ bewerkCollectie: async (name, fn) => { g.env.RTG_DROP_PILOT = '0'; return fn({}); } });
  assert.equal((await g.prepare()).code, 'drop_disabled');
});
test('an uncertain commit reports unknown; same operation recovers its durable state', async () => {
  let all = { 'lid:alice': { items: [{ id: 'synthetic', ref: 'blob', mime: 'text/plain' }] } }, fail = false;
  const f = fixture({ bewerkCollectie: async (name, fn) => { const r = fn(all, () => true); if (fail) { fail = false; throw Error('after commit'); } return r; } });
  const b = { operationId: randomUUID(), id: 'synthetic', expectedVersion: versie(all['lid:alice'].items[0]), recipient: 'bob' };
  fail = true;
  assert.equal((await f.run('prepare', b)).code, 'drop_outcome_unknown');
  const recovered = await f.run('prepare', b);
  assert.equal(recovered.intent.status, 'DRAFT');
  assert.equal(Object.keys(all['lid:alice'].dropIntents).length, 1);
});

test('an old policy cannot continue access; inspection and revocation remain available', async () => {
  const f = fixture(), o = await f.offer(), id = { intentId: o.intent.intentId };
  await f.run('accept', f.confirm(o), 'bob');
  f.all()['lid:alice'].dropIntents[id.intentId].policy = 'old-policy';
  assert.equal((await f.run('read', id, 'bob')).code, 'drop_policy_changed');
  assert.equal((await f.run('revoke', id)).intent.status, 'REVOKED');
});

test('consent projection includes every outgoing offer beyond the UI limit and remains available with the flag off', async () => {
  const f = fixture();
  for (let i = 0; i < 105; i++) await f.prepare();
  assert.equal((await f.run('list')).items.length, 100);
  assert.equal((await f.run('consent')).items.length, 105);
  assert.equal((await f.run('consent', {}, 'bob')).items.length, 0);
  f.env.RTG_DROP_PILOT = '0';
  const rows = (await f.run('consent')).items;
  assert.equal(rows.length, 105);
  await f.run('revoke', { intentId: rows[0].id });
  assert.equal((await f.run('consent')).items.length, 104);
});

test('all Drop transitions preserve existing document fields, versions and operation receipts', async () => {
  const f = fixture(), board = f.all()['lid:alice'];
  Object.assign(board.items[0], { documentRevision: 8, versies: [{ ref: 'old', bytes: 42 }],
    gedeeldMet: ['legacy-member'], titel: 'preserved title', map: 'existing-folder' });
  board.documentOperations = { previous: { receipt: 'preserved' } };
  board.customMetadata = { value: 'preserved' };
  const before = structuredClone(board);
  const o = await f.offer(), id = { intentId: o.intent.intentId };
  await f.run('accept', f.confirm(o), 'bob');
  await f.run('read', id, 'bob');
  await f.run('revoke', id);
  const after = structuredClone(f.all()['lid:alice']);
  delete after.dropIntents;
  assert.deepEqual(after, before);
});

test('durable close resumes only original selection after authority loss; receipt survives TTL and flag shutdown', async () => {
  const f = fixture();
  const a = await f.prepare(), b = await f.prepare();
  const command = { operationId: randomUUID(), recipient: 'bob' };
  let calls = 0;
  // Initial auth, reservation auth, effect auth, first row auth; then revoke.
  const partial = await f.run('close', command, 'alice', () => ++calls <= 4);
  assert.equal(partial.status, 401); assert.equal(partial.gesloten, 1); assert.equal(partial.resterend, 1);
  const c = await f.prepare();
  f.time(48 * 3600000); f.env.RTG_DROP_PILOT = '0';
  const resumed = await f.run('close', command);
  assert.equal(resumed.ok, true); assert.equal(resumed.gesloten, 2);
  assert.deepEqual(new Set(resumed.gedaan.map(r => r.id)), new Set([a.intent.intentId, b.intent.intentId]));
  assert.equal(f.all()['lid:alice'].dropIntents[c.intent.intentId].revokedAt, undefined);
  const replay = await f.run('close', command);
  assert.equal(replay.herhaald, true); assert.deepEqual(replay.gedaan, resumed.gedaan);
  assert.equal((await f.run('close', command, 'alice', () => false)).status, 401);
});
test('durable close rejects unavailable storage, bad input and full receipt capacity before effects', async () => {
  const command = { operationId: randomUUID(), recipient: 'bob' };
  assert.equal((await fixture({ store: 'memory' }).run('close', command)).status, 503);
  const f = fixture(), a = await f.prepare();
  assert.equal((await f.run('close', { ...command, actor: 'eve' })).status, 400);
  f.all()['lid:alice'].documentOperations = Object.fromEntries(Array.from({ length: 10000 }, (_, i) => [i, { receipt: 'kept' }]));
  assert.equal((await f.run('close', command)).status, 503);
  assert.equal(f.all()['lid:alice'].dropIntents[a.intent.intentId].revokedAt, undefined);
  assert.equal(Object.keys(f.all()['lid:alice'].documentOperations).length, 10000);
});
test('reserved close records a revision conflict permanently and keeps existing document receipts', async () => {
  const f = fixture(), a = await f.prepare();
  f.all()['lid:alice'].documentOperations = { existing: { receipt: { commitId: 'original' } } };
  const command = { operationId: randomUUID(), recipient: 'bob' };
  let calls = 0;
  assert.equal((await f.run('close', command, 'alice', () => ++calls <= 2)).status, 401);
  f.all()['lid:alice'].dropIntents[a.intent.intentId].version++;
  const done = await f.run('close', command);
  assert.equal(done.mislukt, 1); assert.equal(done.gedaan[0].code, 'REVISION_CHANGED');
  assert.equal(f.all()['lid:alice'].dropIntents[a.intent.intentId].revokedAt, undefined);
  assert.deepEqual(f.all()['lid:alice'].documentOperations.existing, { receipt: { commitId: 'original' } });
  assert.deepEqual((await f.run('close', command)).gedaan, done.gedaan);
});
