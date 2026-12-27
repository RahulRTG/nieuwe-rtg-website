/* COPY is an independent Bestanden object, never a revocable SHARE grant. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const maak = require('../server/kern/bestanden-drop');
const { FIXTURE } = require('../server/kern/bestanden-drop-contract');
const { versie } = require('../server/kern/document-contracten');
function fixture(extra = {}) {
  const item = { id: 'synthetic', naam: 'source.txt', ref: 'source', mime: 'text/plain', bytes: Buffer.byteLength(FIXTURE), versies: [], gedeeldMet: [], weg: false };
  let all = { 'lid:alice': { items: [item], mappen: [] } }, time = Date.now(), writes = 0;
  const blobs = new Map([['source', Buffer.from(FIXTURE)]]);
  const env = { NODE_ENV: 'test', RTG_DROP_PILOT: '1', RTG_DROP_COPY_PILOT: '1' };
  let fail = false;
  const api = maak({ store: 'sqlite', env, now: () => time, QUOTUM: 100, MAX_ITEMS: 3,
    leesBytes: ref => blobs.get(ref), schrijfBytes: buf => { const ref = 'copy-' + (++writes); blobs.set(ref, Buffer.from(buf)); return ref; },
    keyVanCodenaam: async code => ['alice', 'bob', 'eve'].includes(code) ? { key: code } : null,
    bewerkCollectie: async (name, fn, options) => {
      assert.equal(name, 'bestanden'); assert.equal(options.duurzaam, true);
      const next = structuredClone(all); const r = fn(next, () => true); all = next;
      if (fail) { fail = false; throw Error('committed but response lost'); } return r;
    }, ...extra });
  const run = (action, b = {}, key = 'alice', authority = () => true, session = key + '-session') => api.execute(key, action, b, authority, session);
  const input = () => ({ operationId: randomUUID(), id: item.id, expectedVersion: versie(all['lid:alice'].items[0]), recipient: 'bob', verb: 'COPY' });
  const confirm = r => ({ intentId: r.intent.intentId, expectedVersion: r.intent.version, confirmationDigest: r.intent.confirmationDigest });
  const offer = async () => { const p = await run('prepare', input()); assert.equal(p.ok, true, JSON.stringify(p)); return run('offer', confirm(p)); };
  return { run, input, confirm, offer, env, all: () => all, blobs, writes: () => writes, lose: () => { fail = true; }, advance: () => { time += 864e5; } };
}
test('COPY creates exactly one independent owned object only after both confirmations', async () => {
  const f = fixture(), p = await f.run('prepare', f.input());
  assert.equal(p.ok, true, JSON.stringify(p)); assert.equal(p.intent.verb, 'COPY');
  assert.equal(p.intent.transport, 'MANAGED_COPY'); assert.equal(f.writes(), 0);
  assert.equal((await f.run('accept', f.confirm(p), 'bob')).status, 404);
  const o = await f.run('offer', f.confirm(p)); assert.equal(f.writes(), 0);
  assert.equal((await f.run('accept', f.confirm(o), 'eve')).status, 404);
  const a = await f.run('accept', f.confirm(o), 'bob'); assert.equal(a.ok, true, JSON.stringify(a));
  assert.equal(a.intent.status, 'COMPLETED'); assert.equal(a.intent.revocable, false); assert.equal(a.intent.grantEpoch, 0);
  const copied = f.all()['lid:bob'].items[0];
  assert.equal(copied.id, a.intent.receipt.object.id); assert.notEqual(copied.ref, 'source');
  assert.deepEqual(copied.gedeeldMet, []); assert.deepEqual(copied.versies, []);
  assert.equal(f.blobs.get(copied.ref).toString(), FIXTURE);
  assert.equal(f.writes(), 1); assert.equal((await f.run('accept', f.confirm(o), 'bob')).ok, true); assert.equal(f.writes(), 1);
  assert.equal((await f.run('read', { intentId: o.intent.intentId }, 'bob')).code, 'drop_copy_owner_read');
});
test('completed copies survive source removal, expiry and relationship revocation without fabricated recall', async () => {
  const f = fixture(), o = await f.offer(), id = { intentId: o.intent.intentId };
  const a = await f.run('accept', f.confirm(o), 'bob'), before = structuredClone(f.all()['lid:bob']);
  assert.equal((await f.run('revoke', id)).code, 'drop_copy_irreversible');
  assert.equal((await f.run('consent')).items.length, 0);
  f.all()['lid:alice'].items = []; f.blobs.delete('source'); f.advance();
  assert.equal((await f.run('inspect', id, 'bob')).intent.status, 'COMPLETED');
  const retry = await f.run('accept', f.confirm(o), 'bob'); assert.deepEqual(retry.intent.receipt, a.intent.receipt);
  assert.deepEqual((await f.run('offer', { ...f.confirm(o), expectedVersion: 1 })).intent.receipt, a.intent.receipt);
  assert.equal((await f.run('close', { operationId: randomUUID(), recipient: 'bob' })).gesloten, 0);
  assert.deepEqual(f.all()['lid:bob'], before); assert.equal(f.writes(), 1);
});
test('COPY policy, digest, session and idempotency cannot be substituted with SHARE', async () => {
  const f = fixture(), input = f.input(), p = await f.run('prepare', input);
  assert.equal(p.ok, true, JSON.stringify(p));
  assert.equal((await f.run('prepare', { ...input, verb: 'SHARE' })).code, 'drop_conflict');
  assert.equal((await f.run('prepare', { ...input, verb: 'DELEGATE' })).status, 400);
  assert.equal((await f.run('offer', { ...f.confirm(p), confirmationDigest: 'a'.repeat(64) })).code, 'drop_confirmation');
  const o = await f.run('offer', f.confirm(p));
  const a = await f.run('accept', f.confirm(o), 'bob'); assert.equal(a.ok, true);
  assert.equal((await f.run('accept', f.confirm(o), 'bob', () => true, 'new-session')).code, 'drop_session_changed');
  assert.equal((await f.run('accept', { ...f.confirm(o), expectedVersion: 999 }, 'bob')).code, 'drop_idempotency_conflict');
  assert.equal(f.writes(), 1); assert.equal(f.all()['lid:bob'].items.length, 1);
});
test('separate COPY flag fails closed while pending copy revocation remains available', async () => {
  const f = fixture(), o = await f.offer(); f.env.RTG_DROP_COPY_PILOT = '0';
  assert.equal((await f.run('accept', f.confirm(o), 'bob')).code, 'drop_copy_disabled');
  assert.equal((await f.run('inspect', { intentId: o.intent.intentId }, 'bob')).enabled, false);
  assert.equal((await f.run('revoke', { intentId: o.intent.intentId })).intent.status, 'REVOKED');
  f.env.RTG_DROP_COPY_PILOT = '1';
  assert.equal((await f.run('accept', f.confirm(o), 'bob')).code, 'drop_revoked'); assert.equal(f.writes(), 0);
  f.env.NODE_ENV = 'production'; assert.equal((await f.run('prepare', f.input())).code, 'drop_disabled');
});
test('current recipient quota and item count are checked before any byte copy', async () => {
  for (const items of [[{ bytes: 90, versies: [] }], [{}, {}, {}]]) {
    const f = fixture(), o = await f.offer(); f.all()['lid:bob'] = { items, mappen: [] };
    const before = structuredClone(f.all());
    assert.equal((await f.run('accept', f.confirm(o), 'bob')).code, 'drop_copy_quota');
    assert.deepEqual(f.all(), before); assert.equal(f.writes(), 0);
  }
});
test('lost commit result resolves the same copy; byte failure leaves no effect or receipt', async () => {
  const f = fixture(), o = await f.offer(); f.lose();
  assert.equal((await f.run('accept', f.confirm(o), 'bob')).code, 'drop_outcome_unknown');
  const retry = await f.run('accept', f.confirm(o), 'bob'); assert.equal(retry.ok, true); assert.equal(f.writes(), 1);
  assert.equal(f.all()['lid:bob'].items.length, 1);
  const g = fixture({ schrijfBytes: () => { throw Error('disk failure'); } }), offered = await g.offer();
  assert.equal((await g.run('accept', g.confirm(offered), 'bob')).status, 503);
  const inspected = await g.run('inspect', { intentId: offered.intent.intentId }, 'bob');
  assert.equal(inspected.intent.status, 'OFFERED'); assert.equal(inspected.intent.receipt, null);
  assert.equal(g.all()['lid:bob'], undefined);
});
test('relationship close cancels pending copies, retaining completed copies and excluding later offers on retry', async () => {
  const f = fixture(), first = await f.offer(); await f.run('accept', f.confirm(first), 'bob');
  const pending = await f.offer(), command = { operationId: randomUUID(), recipient: 'bob' };
  assert.equal((await f.run('consent')).items.length, 1);
  assert.equal((await f.run('close', command)).gesloten, 1);
  assert.equal((await f.run('accept', f.confirm(pending), 'bob')).code, 'drop_revoked');
  const later = await f.offer(); assert.equal((await f.run('close', command)).herhaald, true);
  assert.equal((await f.run('inspect', { intentId: later.intent.intentId }, 'bob')).intent.status, 'OFFERED');
  assert.equal(f.all()['lid:bob'].items.length, 1);
});

test('pending COPY stops on changed source, expiry, content or loss of feature authority', async () => {
  for (const reason of ['source', 'expiry', 'bytes']) {
    const f = fixture(), o = await f.offer();
    if (reason === 'source') f.all()['lid:alice'].items[0].naam = 'changed.txt';
    if (reason === 'expiry') f.advance();
    if (reason === 'bytes') f.blobs.set('source', Buffer.from('not the approved fixture'));
    assert.equal((await f.run('accept', f.confirm(o), 'bob')).status, 410);
    assert.equal(f.writes(), 0); assert.equal(f.all()['lid:bob'], undefined);
  }
  let f;
  f = fixture({ bewerkCollectie: async (name, fn) => { f.env.RTG_DROP_COPY_PILOT = '0'; return fn({}); } });
  assert.equal((await f.run('prepare', f.input())).code, 'drop_copy_disabled');
});

test('authority loss, flag loss or expiry during byte persistence cannot publish a copy or receipt', async () => {
  for (const reason of ['session', 'flag', 'expiry']) {
    let valid = true, f;
    f = fixture({ schrijfBytes: () => { if (reason === 'session') valid = false; else if (reason === 'flag') f.env.RTG_DROP_COPY_PILOT = '0'; else f.advance(); return 'prepared'; } });
    const o = await f.offer();
    const r = await f.run('accept', f.confirm(o), 'bob', () => valid);
    assert.equal(r.code, reason === 'session' ? 'drop_session' : reason === 'flag' ? 'drop_copy_disabled' : 'drop_expired');
    assert.equal(f.all()['lid:bob'], undefined);
    const stored = f.all()['lid:alice'].dropIntents[o.intent.intentId];
    assert.equal(stored.status, 'OFFERED'); assert.equal(stored.receipt, undefined);
  }
});
test('wie zijn gegevens laat wissen, staat ook niet meer in een overdracht op het bord van een ander', async () => {
  const f = fixture(); await f.offer();
  const alle = f.all(), intents = alle['lid:alice'].dropIntents;
  intents.anders = { ...Object.values(intents)[0], id: 'anders', recipient: 'eve', recipientLabel: 'eve' };
  const { bestandenVergeet } = require('../server/kern/bestanden-vergeten')({ borden: () => alle, bestandenMap: '', codenaamVan: k => k });
  bestandenVergeet('bob', new Set());
  assert.deepEqual(Object.keys(alle['lid:alice'].dropIntents), ['anders'], 'die van een ander blijft');
  assert.equal(JSON.stringify(alle).includes('bob'), false);
});
