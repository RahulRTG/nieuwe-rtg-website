'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const make = require('../server/kern/bestanden-drop-link-inspect');
const { POLICY } = require('../server/kern/bestanden-drop-contract');
const reference = () => ({ intentId: 'a'.repeat(64), expectedVersion: 2, confirmationDigest: 'b'.repeat(64) });
const context = () => ({ key: 'synthetic-recipient', sessionBinding: 'bound-session', authority: () => true });
const source = () => ({ status: 200, ok: true, intent: { ...reference(), version: 2,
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
