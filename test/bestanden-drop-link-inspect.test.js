/* Link-inspectie projecteert alleen een actueel, geadresseerd aanbod uit Bestanden.
   Controleert gesloten beleid, minimale kaart en sessiewijziging tijdens wachten.
   Geen gemonteerde scannerroute of productievrijgave. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const make = require('../server/kern/bestanden-drop-link-inspect');
const { POLICY } = require('../server/kern/bestanden-drop-contract');
const reference = () => ({ intentId: 'a'.repeat(64), expectedVersion: 2, confirmationDigest: 'b'.repeat(64) });
const context = () => ({ key: 'synthetic-recipient', sessionBinding: 'bound-session', authority: () => true });
const source = () => ({ status: 200, ok: true, enabled: true, intent: { ...reference(), version: 2,
  protocol: 'rxp/pilot-1', policy: POLICY, role: 'recipient', status: 'OFFERED',
  payload: 'must not escape', sender: 'private-label', receipt: { grant: 'must not escape' } } });

test('inspection calls only existing source inspect and returns a bounded card', async () => {
  const calls = [], ctx = context();
  const inspect = make({ drop: { execute: async (...args) => { calls.push(args); return source(); } } });
  for (let i = 0; i < 2; i++) {
    const result = await inspect(reference(), ctx);
    assert.equal(result.status, 200);
    assert.deepEqual(Object.keys(result.card).sort(), ['title','verb','scope','purpose','transport','intentId',
      'expectedVersion','confirmationDigest','consequence'].sort());
    assert.equal(result.card.confirmationDigest, reference().confirmationDigest);
  }
  assert.equal(calls.length, 2, 'every inspection must re-read source');
  for (const [key, action, body, valid, binding] of calls) {
    assert.equal(key, ctx.key); assert.equal(action, 'inspect', 'inspection must never create domain effect');
    assert.deepEqual(body, { intentId: reference().intentId });
    assert.equal(valid(), true); assert.equal(binding, ctx.sessionBinding);
  }
});

test('invalid reference or missing authority never reaches source', async () => {
  let calls = 0;
  const inspect = make({ drop: { execute: () => { calls++; return source(); } } });
  for (const ref of [null, [], {}, {...reference(), actorId:'other'}, {...reference(), expectedVersion:0}])
    assert.equal((await inspect(ref, context())).status, 400);
  for (const ctx of [null, {}, {...context(), authority:()=>false}, {...context(), authority:()=>Promise.resolve(true)}])
    assert.equal((await inspect(reference(), ctx)).status, 401);
  assert.equal(calls, 0);
});

test('unknown, stale, revoked, wrong recipient and wrong policy give the same unavailable result', async () => {
  const patches = [{intentId:'c'.repeat(64)}, {version:3}, {confirmationDigest:'c'.repeat(64)},
    {role:'sender'}, {status:'DRAFT'}, {status:'REVOKED'}, {status:'EXPIRED'}, {status:'SOURCE_CHANGED'},
    {status:'COMPLETED'}, {policy:'other'}, {protocol:'other'}];
  let response = { status:404 };
  const inspect = make({ drop: { execute: async () => response } });
  const unavailable = await inspect(reference(), context());
  for (const patch of patches) {
    response = source(); Object.assign(response.intent, patch);
    assert.deepEqual(await inspect(reference(), context()), unavailable);
  }
});

test('session and reference changes during source wait cannot authorize a different card', async () => {
  for (const change of ['authority','key','sessionBinding','reference']) {
    let release, entered, active = true;
    const waiting = new Promise(r => { entered = r; });
    const pending = new Promise(r => { release = r; });
    const ctx = {...context(), authority: () => active}, ref = reference();
    const inspect = make({ drop: { execute: async () => { entered(); await pending; return source(); } } });
    const result = inspect(ref, ctx); await waiting;
    if (change === 'authority') active = false;
    else if (change === 'reference') ref.intentId = 'c'.repeat(64);
    else ctx[change] = 'changed';
    release();
    const out = await result;
    assert.equal(out.status, change === 'reference' ? 200 : 401, 'session change must deny after source wait');
    if (change === 'reference') assert.equal(out.card.intentId, 'a'.repeat(64), 'reference is captured before await');
  }
});

test('source outage never produces a usable card', async () => {
  assert.equal((await make({})(reference(), context())).status, 503);
  for (const execute of [async () => { throw Error('private storage detail'); }, async () => null,
    async () => ({status:503, error:'private storage detail'})]) {
    const out = await make({drop:{execute}})(reference(), context());
    assert.equal(out.status, 503); assert.equal(out.card, undefined);
    assert.ok(!JSON.stringify(out).includes('private storage detail'));
  }
});

test('only explicit source availability and success allow a Link card', async () => {
  for (const field of ['enabled', 'ok']) for (const value of [undefined, null, false, 1, 'true', {}]) {
    const response = source(); response[field] = value;
    const out = await make({ drop: { execute: async () => response } })(reference(), context());
    assert.equal(out.status, 404);
    assert.equal(out.card, undefined);
  }
});

async function domainFixture() {
  const { randomUUID } = require('node:crypto');
  const { FIXTURE } = require('../server/kern/bestanden-drop-contract');
  const { versie } = require('../server/kern/document-contracten');
  const item = { id: 'synthetic', ref: 'synthetic-blob', mime: 'text/plain', weg: false };
  let all = { 'lid:sender': { items: [item] }, 'lid:recipient': { items: [] } };
  let time = Date.parse('2026-12-27T12:00:00Z'), beforeTransaction = async () => {};
  const env = { NODE_ENV: 'test', RTG_DROP_PILOT: '1' };
  const drop = require('../server/kern/bestanden-drop')({ store: 'sqlite', env, now: () => time,
    leesBytes: () => Buffer.from(FIXTURE), keyVanCodenaam: async () => ({ key: 'recipient' }),
    bewerkCollectie: async (name, fn) => {
      assert.equal(name, 'bestanden'); await beforeTransaction();
      const next = structuredClone(all), result = fn(next, () => true); all = next; return result;
    } });
  const run = (action, body, who = 'sender') => drop.execute(who, action, body, () => true, who + '-session');
  const prepared = await run('prepare', { operationId: randomUUID(), id: item.id,
    expectedVersion: versie(item), recipient: 'recipient' });
  assert.equal(prepared.ok, true);
  const ref = { intentId: prepared.intent.intentId, expectedVersion: 1,
    confirmationDigest: prepared.intent.confirmationDigest };
  const offered = await run('offer', ref); assert.equal(offered.intent.status, 'OFFERED');
  ref.expectedVersion = offered.intent.version;
  return { env, run, ref, all: () => all, time: delta => { time += delta; },
    pause: fn => { beforeTransaction = fn; }, inspect: make({ drop }),
    context: { key: 'recipient', sessionBinding: 'recipient-session', authority: () => true } };
}

test('real Drop owner supplies a card without changing its offer or granting read access', async () => {
  const f = await domainFixture(), before = structuredClone(f.all());
  assert.equal((await f.inspect(f.ref, f.context)).status, 200);
  assert.equal((await f.inspect(f.ref, f.context)).status, 200);
  assert.deepEqual(f.all(), before, 'inspection must preserve the complete domain state');
  assert.equal((await f.run('read', { intentId: f.ref.intentId }, 'recipient')).status, 404);
  assert.equal((await f.inspect(f.ref, { ...f.context, key: 'outsider' })).status, 404);
  assert.equal((await f.inspect(f.ref, { ...f.context, key: 'sender' })).status, 404);
});

test('real Drop policy closes Link inspection while management and revocation remain reachable', async () => {
  for (const mode of ['off', 'production', 'unknown']) {
    const f = await domainFixture();
    if (mode === 'off') f.env.RTG_DROP_PILOT = '0';
    else f.env.NODE_ENV = mode;
    const managed = await f.run('inspect', { intentId: f.ref.intentId });
    assert.equal(managed.ok, true); assert.equal(managed.enabled, false);
    assert.equal((await f.inspect(f.ref, f.context)).status, 404);
    assert.equal((await f.run('revoke', { intentId: f.ref.intentId })).intent.status, 'REVOKED');
  }
});

test('real source changes, expiry and revocation close an existing Link reference', async () => {
  for (const change of ['source', 'expiry', 'revoke', 'policy', 'version']) {
    const f = await domainFixture();
    assert.equal((await f.inspect(f.ref, f.context)).status, 200);
    const intent = f.all()['lid:sender'].dropIntents[f.ref.intentId];
    if (change === 'source') f.all()['lid:sender'].items[0].ref = 'revised-blob';
    if (change === 'expiry') f.time(11 * 60000);
    if (change === 'revoke') await f.run('revoke', { intentId: f.ref.intentId });
    if (change === 'policy') intent.policy = 'obsolete';
    if (change === 'version') intent.version++;
    const before = structuredClone(f.all());
    assert.equal((await f.inspect(f.ref, f.context)).status, 404);
    assert.deepEqual(f.all(), before);
  }
});

test('source policy and session are checked after waiting at the domain transaction boundary', async () => {
  for (const change of ['flag', 'session']) {
    const f = await domainFixture(); let enter, release, active = true;
    const entered = new Promise(resolve => { enter = resolve; });
    const wait = new Promise(resolve => { release = resolve; });
    f.context.authority = () => active;
    f.pause(async () => { enter(); await wait; });
    const result = f.inspect(f.ref, f.context); await entered;
    const before = structuredClone(f.all());
    if (change === 'flag') f.env.RTG_DROP_PILOT = '0'; else active = false;
    release();
    assert.equal((await result).status, change === 'flag' ? 404 : 401);
    assert.deepEqual(f.all(), before);
  }
});

test('COPY inspection keeps its distinct meaning and rejects a mixed policy and verb', async () => {
  const response = source();
  response.intent.policy = require('../server/kern/bestanden-drop-contract').COPY_POLICY;
  response.intent.verb = 'COPY';
  const inspect = make({ drop: { execute: async () => response } });
  const r = await inspect(reference(), context());
  assert.equal(r.card.verb, 'COPY'); assert.equal(r.card.scope, 'copy'); assert.equal(r.card.transport, 'MANAGED_COPY');
  assert.equal(r.card.payload, undefined);
  response.intent.verb = 'SHARE'; assert.equal((await inspect(reference(), context())).status, 404);
  response.intent.policy = POLICY; response.intent.verb = 'COPY'; assert.equal((await inspect(reference(), context())).status, 404);
});
