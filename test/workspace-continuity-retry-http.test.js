/* Real HTTP/account owner, including a process restart. Synthetic local pilot;
   this does not qualify shared PostgreSQL authorization or deployed browsers. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { randomUUID } = require('node:crypto'), h = require('./helper');
test('HTTP retrybinding blijft na herstart gebonden, zonder gecachte toestemming', { timeout: 60000 }, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-continuity-retry-'));
  const env = { SMTP_URL: '', RTG_STORE: 'sqlite', RTG_DATA_DIR: dir, RTG_DROP_CONTINUITY_PILOT: '1' };
  let srv = await h.startServer({ env });
  t.after(async () => { await h.stopNet(srv?.child, 10000); fs.rmSync(dir, { recursive: true, force: true }); });
  async function post(route, body, token, key = randomUUID(), status = 200) {
    const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (token || '') };
    if (key !== null) headers['Idempotency-Key'] = key;
    const r = await fetch(srv.base + route, { method: 'POST', headers, body: JSON.stringify(body) });
    const data = await r.json(); assert.equal(r.status, status, JSON.stringify(data)); return data;
  }
  const route = action => '/api/ik/workspace/continuity/' + action;
  const email = 'retry-binding@example.test', password = 'continuity-test-123';
  const sender = (await post('/api/auth/register', { name: 'Retry proef', email, password,
    phone: '0612456789', geboortedatum: '1990-01-01', tier: 'rtg' })).token;
  const target = (await post('/api/auth/login', { email, password })).token;
  const targetSession = (await post('/api/mijn/sessies', {}, target)).huidige;
  await post('/api/ik/workspace/zet', { expectedRevision: 0,
    workspace: { order: ['work', 'travel'], active: 'work' } }, sender);
  const input = { operationId: randomUUID(), targetSession, expectedRevision: 1 }, key = randomUUID();
  assert.equal((await post(route('prepare'), input, sender, null, 400)).code, 'continuity_idempotency_key_required');
  const draft = await post(route('prepare'), input, sender, key);
  assert.deepEqual(await post(route('prepare'), Object.fromEntries(Object.entries(input).reverse()), sender, key), draft);
  assert.equal((await post(route('prepare'), { ...input, operationId: randomUUID() }, sender, key, 409)).code,
    'continuity_idempotency_conflict');
  const confirm = r => ({ intentId: r.intentId, expectedVersion: r.version, confirmationDigest: r.confirmationDigest });
  const offered = await post(route('offer'), confirm(draft), sender, key);
  const accepted = await post(route('accept'), confirm(offered), target, key);
  assert.equal(accepted.receipt.effect, 'CHECKPOINT_AVAILABLE');
  assert.equal((await post(route('accept'), { ...confirm(offered), confirmationDigest: 'a'.repeat(64) }, target, key, 409)).code,
    'continuity_idempotency_conflict');
  const other = await post(route('prepare'), { ...input, operationId: randomUUID() }, sender);
  await post(route('revoke'), { intentId: other.intentId }, target, key, 404);
  await post(route('offer'), confirm(other), sender);
  const ref = { intentId: draft.intentId };
  const revoked = await post(route('revoke'), ref, target, key);
  await post(route('accept'), confirm(offered), target, key, 410);
  await h.stopNet(srv.child, 10000); srv = await h.startServer({ env });
  assert.deepEqual(await post(route('revoke'), ref, target, key), revoked);
  assert.equal((await post(route('revoke'), { intentId: other.intentId }, target, key, 409)).code,
    'continuity_idempotency_conflict');
  const status = await post(route('status'), ref, target, null);
  assert.equal(status.status, 'REVOKED'); assert.deepEqual(status.receipt, accepted.receipt);
  assert.doesNotMatch(JSON.stringify(status), /requests|revocationHash|sourceReference/);
  await post('/api/logout', {}, target);
  await post(route('revoke'), ref, target, key, 401);
});
