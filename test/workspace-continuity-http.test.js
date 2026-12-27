/* Real server, account login, session registry and SQLite owner. No fake member
   authority; these tests do not qualify PostgreSQL or the browser experience. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const h = require('./helper');
const prefix = '/api/ik/workspace/continuity/';
let srv, serial = 0;
test.before(async () => { srv = await h.startServer({ env: {
  SMTP_URL: '', RTG_STORE: 'sqlite', RTG_DROP_CONTINUITY_PILOT: '1'
} }); });
test.after(() => h.stopNet(srv?.child, 10000));
async function api(path, body, token, retryKey = randomUUID()) {
  const response = await fetch(srv.base + path, { method: 'POST', headers: {
    'Content-Type': 'application/json', Authorization: 'Bearer ' + (token || ''),
    'Idempotency-Key': retryKey
  }, body: JSON.stringify(body || {}) });
  return { status: response.status, body: await response.json(), headers: response.headers };
}
async function ok(path, body, token) {
  const r = await api(path, body, token); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body;
}
const confirm = r => ({ intentId: r.intentId, expectedVersion: r.version, confirmationDigest: r.confirmationDigest });
async function fixture() {
  const email = 'continuity-http-' + (++serial) + '@voorbeeld.test', password = 'continuity-test-123';
  const sender = (await ok('/api/auth/register', { name: 'Synthetische overdracht', email, password,
    phone: '0612456789', geboortedatum: '1990-01-01', tier: 'rtg' })).token;
  const recipient = (await ok('/api/auth/login', { email, password })).token;
  const targetSession = (await ok('/api/mijn/sessies', {}, recipient)).huidige;
  const workspace = (await ok('/api/ik/workspace/zet', { expectedRevision: 0,
    workspace: { order: ['work', 'travel'], active: 'work', density: 'comfortable' } }, sender)).workspace;
  const input = { operationId: randomUUID(), targetSession, expectedRevision: workspace.revision };
  const draft = await ok(prefix + 'prepare', input, sender);
  return { sender, recipient, draft, input, email, password };
}

test('beide echte sessies bevestigen; inspectie verleent niets en de bon claimt geen device-effect', async () => {
  const f = await fixture(), ref = { intentId: f.draft.intentId };
  assert.equal((await api(prefix + 'inspect', ref, f.recipient)).status, 404);
  assert.equal((await api(prefix + 'accept', confirm(f.draft), f.recipient)).status, 404);
  const offered = await ok(prefix + 'offer', confirm(f.draft), f.sender);
  const inspected = await api(prefix + 'inspect', ref, f.recipient);
  assert.equal(inspected.status, 200); assert.equal(inspected.body.checkpoint, undefined);
  assert.equal(inspected.headers.get('cache-control'), 'no-store');
  assert.equal((await api(prefix + 'read', ref, f.recipient)).status, 409);
  assert.equal((await api(prefix + 'accept', confirm(offered), f.sender)).status, 403);
  const accepted = await ok(prefix + 'accept', confirm(offered), f.recipient);
  assert.equal(accepted.receipt.effect, 'CHECKPOINT_AVAILABLE');
  assert.equal(accepted.receipt.appliedOnDevice, false);
  const read = await ok(prefix + 'read', ref, f.recipient);
  assert.deepEqual(read.checkpoint, f.draft.checkpoint);
  assert.equal((await api(prefix + 'read', ref, f.sender)).status, 409);
  assert.equal(JSON.stringify([f.draft, offered, accepted, read]).includes(f.sender), false);
  assert.equal(JSON.stringify([f.draft, offered, accepted, read]).includes('revocationHash'), false);
});

test('een derde sessie, andere eigenaar, onbekend doel en clientgezag krijgen geen overdrachtsrecht', async () => {
  const f = await fixture(), foreign = await fixture();
  const third = (await ok('/api/auth/login', { email: f.email, password: f.password })).token;
  const offered = await ok(prefix + 'offer', confirm(f.draft), f.sender);
  for (const token of [third, foreign.sender])
    for (const action of ['inspect', 'accept', 'revoke'])
      assert.equal((await api(prefix + action, action === 'accept' ? confirm(offered) :
        { intentId: offered.intentId }, token)).status, 404);
  assert.equal((await api(prefix + 'prepare', { ...f.input, operationId: randomUUID(),
    targetSession: 'XXXXXXXXXXXX' }, f.sender)).status, 403);
  assert.equal((await api(prefix + 'prepare', { ...f.input, actorId: 1 }, f.sender)).status, 400);
  assert.equal((await api(prefix + 'accept', { ...confirm(offered), sourceReference: {} }, f.recipient)).status, 400);
  assert.equal((await api(prefix + 'status', { intentId: offered.intentId })).status, 401);
});

test('logout van de bron blokkeert acceptatie; de ontvanger kan status lezen en intrekken', async () => {
  const f = await fixture(), offered = await ok(prefix + 'offer', confirm(f.draft), f.sender);
  await ok('/api/logout', {}, f.sender);
  const denied = await api(prefix + 'accept', confirm(offered), f.recipient);
  assert.equal(denied.status, 403); assert.equal(denied.body.code, 'continuity_source_session_closed');
  const status = await ok(prefix + 'status', { intentId: offered.intentId }, f.recipient);
  assert.equal(status.status, 'OFFERED'); assert.equal(status.receipt, null);
  assert.equal((await ok(prefix + 'revoke', { intentId: offered.intentId }, f.recipient)).status, 'REVOKED');
});

test('een gewijzigde bronrevisie wordt niet alsnog bevestigd', async () => {
  const f = await fixture(), offered = await ok(prefix + 'offer', confirm(f.draft), f.sender);
  await ok('/api/ik/workspace/zet', { expectedRevision: f.input.expectedRevision,
    workspace: { order: ['travel'], active: 'travel' } }, f.sender);
  const denied = await api(prefix + 'accept', confirm(offered), f.recipient);
  assert.equal(denied.status, 409); assert.equal(denied.body.code, 'continuity_source_changed');
});

test('gelijktijdige acceptatieretries bewaren een bon; intrekken blokkeert lezen en de oude retry', async () => {
  const f = await fixture(), offered = await ok(prefix + 'offer', confirm(f.draft), f.sender);
  const replies = await Promise.all([1, 2].map(() => ok(prefix + 'accept', confirm(offered), f.recipient)));
  assert.deepEqual(replies[0], replies[1]);
  const ref = { intentId: offered.intentId };
  const events = (await ok('/api/ik/workspace/audit', {}, f.sender)).audit;
  assert.equal(events.filter(r => r.workspaceId === offered.intentId && r.action === 'workspace.continuity.accept').length, 1);
  const revoked = await ok(prefix + 'revoke', ref, f.sender);
  assert.equal(revoked.epoch, 1); assert.deepEqual(revoked.receipt, replies[0].receipt);
  assert.equal((await api(prefix + 'read', ref, f.recipient)).status, 410);
  assert.equal((await api(prefix + 'accept', confirm(offered), f.recipient)).status, 410);
  assert.deepEqual((await ok(prefix + 'status', ref, f.recipient)).receipt, replies[0].receipt);
});

test('een oude transportretry krijgt na intrekking geen gecachet checkpoint of acceptatie terug', async () => {
  const f = await fixture(), offered = await ok(prefix + 'offer', confirm(f.draft), f.sender);
  const acceptKey = randomUUID(), readKey = randomUUID(), ref = { intentId: offered.intentId };
  assert.equal((await api(prefix + 'accept', confirm(offered), f.recipient, acceptKey)).status, 200);
  assert.equal((await api(prefix + 'read', ref, f.recipient, readKey)).status, 200);
  await ok(prefix + 'revoke', ref, f.sender);
  const read = await api(prefix + 'read', ref, f.recipient, readKey);
  assert.equal(read.status, 410); assert.equal(read.body.checkpoint, undefined);
  assert.equal((await api(prefix + 'accept', confirm(offered), f.recipient, acceptKey)).status, 410);
});
