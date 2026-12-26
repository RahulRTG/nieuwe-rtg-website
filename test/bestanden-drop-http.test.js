'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { startServer, stop } = require('./helper');
const { FIXTURE } = require('../server/kern/bestanden-drop-contract');
let srv, owner, recipient, outsider, code;
async function api(route, body = {}, token = owner, transportKey = randomUUID()) {
  const res = await fetch(srv.base + route, { method: 'POST', headers: {
    'Content-Type': 'application/json', Authorization: 'Bearer ' + token, 'Idempotency-Key': transportKey
  }, body: JSON.stringify(body) });
  return { status: res.status, data: await res.json(), cache: res.headers.get('cache-control') };
}
const drop = (action, body, token, idem) => api('/api/bestanden/drop/' + action, body, token, idem);
test.before(async () => {
  srv = await startServer({ env: { RTG_STORE: 'sqlite', RTG_DROP_PILOT: '1', SMTP_URL: '' } });
  const tokens = [];
  for (const n of [1, 2, 3]) {
    const r = await api('/api/auth/register', { name: 'Drop Pilot ' + n, email: 'drop' + n + '@example.test',
      phone: '061245000' + n, password: 'drop-local-123', geboortedatum: '1990-01-01', tier: 'rtg' });
    assert.equal(r.status, 200); tokens.push(r.data.token);
  }
  [owner, recipient, outsider] = tokens;
  code = (await api('/api/state', {}, recipient)).data.state.user.codename;
  assert.ok(code);
});
test.after(() => stop(srv && srv.child));
test('real authenticated route chain confirms both people, isolates old file routes and denies cached access after revoke', async () => {
  const uploaded = await api('/api/bestanden/upload', { naam: 'synthetic.txt', dataUrl: 'data:text/plain;base64,' + Buffer.from(FIXTURE).toString('base64') });
  assert.equal(uploaded.status, 200);
  const file = (await api('/api/bestanden/mijn')).data.items.find(x => x.id === uploaded.data.id);
  const input = { id: file.id, operationId: randomUUID(), expectedVersion: file.documentVersion, recipient: code };
  assert.equal((await drop('prepare', { ...input, actorId: 'owner' })).status, 400);
  const prepared = await drop('prepare', input);
  assert.equal(prepared.status, 200, JSON.stringify(prepared));
  assert.equal(prepared.data.intent.status, 'DRAFT');
  const id = { intentId: prepared.data.intent.intentId };
  assert.equal((await drop('inspect', id, recipient)).status, 404);
  const offer = { ...id, expectedVersion: 1, confirmationDigest: prepared.data.intent.confirmationDigest };
  assert.equal((await drop('offer', offer)).status, 200);
  assert.equal((await drop('inspect', id, outsider)).status, 404);
  assert.equal((await drop('read', id, recipient)).status, 404);
  const accept = { ...offer, expectedVersion: 2 };
  const accepted = await drop('accept', accept, recipient);
  assert.equal(accepted.status, 200, JSON.stringify(accepted));
  const retry = await drop('accept', accept, recipient);
  assert.deepEqual(retry.data.intent.receipt, accepted.data.intent.receipt);
  const transportKey = randomUUID();
  const read = await drop('read', id, recipient, transportKey);
  assert.equal(read.status, 200); assert.equal(read.data.text, FIXTURE); assert.equal(read.cache, 'no-store');
  assert.equal((await api('/api/bestanden/haal', { id: file.id }, recipient)).status, 404);
  assert.equal((await drop('revoke', id)).status, 200);
  assert.equal((await drop('read', id, recipient, transportKey)).status, 410);
  assert.equal((await drop('accept', accept, recipient)).status, 410);
  assert.equal((await drop('list', {}, 'invalid-token')).status, 401);
});
