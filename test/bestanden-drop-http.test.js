/* Echte HTTP-keten voor de synthetische Drop-pilot met sessies en SQLite.
   Controleert afzonderlijke bevestigingen, ontvangerisolatie, intrekking en
   replaybegrenzing. Een routejournaal bewijst aanroep, geen productievrijgave. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { startServer, stop } = require('./helper');
const { FIXTURE } = require('../server/kern/bestanden-drop-contract');
let srv, owner, recipient, outsider, code;
async function api(route, body = {}, token = owner, transportKey = randomUUID()) {
  const res = await fetch(srv.base + route, { method: 'POST', headers: {
    'Content-Type': 'application/json', Authorization: 'Bearer ' + token, ...(transportKey ? { 'Idempotency-Key': transportKey } : {})
  }, body: JSON.stringify(body) });
  return { status: res.status, data: await res.json(), cache: res.headers.get('cache-control') };
}
const dropRoutes = {
  prepare: '/api/bestanden/drop/prepare', offer: '/api/bestanden/drop/offer',
  accept: '/api/bestanden/drop/accept', reject: '/api/bestanden/drop/reject',
  revoke: '/api/bestanden/drop/revoke', inspect: '/api/bestanden/drop/inspect',
  read: '/api/bestanden/drop/read', list: '/api/bestanden/drop/list'
};
const drop = (action, body, token, idem) => api(dropRoutes[action], body, token, idem);
test.before(async () => {
  srv = await startServer({ env: { RTG_STORE: 'sqlite', RTG_DROP_PILOT: '1', SMTP_URL: '' } });
  const tokens = [];
  for (const n of [1, 2, 3]) {
    const r = await api('/api/auth/register', { name: 'Drop Pilot ' + n, email: 'drop' + n + '@example.test',
      phone: '061245000' + n, password: 'drop-local-123', geboortedatum: '1990-01-01', tier: 'rtg' });
    assert.equal(r.status, 200); tokens.push(r.data.token);
  }
  [owner, recipient, outsider] = tokens;
  await require('./lib/drop-connected-members')(srv.base, owner, recipient);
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
  const draftInbox = await drop('list', {}, recipient);
  assert.equal(draftInbox.status, 200);
  assert.equal(draftInbox.cache, 'no-store');
  assert.ok(!draftInbox.data.items.some(x => x.intentId === id.intentId));
  assert.equal((await drop('inspect', id, recipient)).status, 404);
  const offer = { ...id, expectedVersion: 1, confirmationDigest: prepared.data.intent.confirmationDigest };
  assert.equal((await drop('offer', offer)).status, 200);
  const inbox = await drop('list', {}, recipient);
  assert.equal(inbox.status, 200);
  assert.equal(inbox.data.items.find(x => x.intentId === id.intentId).status, 'OFFERED');
  const strangerInbox = await drop('list', {}, outsider);
  assert.equal(strangerInbox.status, 200);
  assert.ok(!strangerInbox.data.items.some(x => x.intentId === id.intentId));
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

test('Consent Center and relationship closure use the source grant and cannot replay a stale cached answer', async () => {
  const uploaded = await api('/api/bestanden/upload', { naam: 'consent.txt', dataUrl: 'data:text/plain;base64,' + Buffer.from(FIXTURE).toString('base64') });
  const file = (await api('/api/bestanden/mijn')).data.items.find(x => x.id === uploaded.data.id);
  const prepared = await drop('prepare', { id: file.id, operationId: randomUUID(), expectedVersion: file.documentVersion, recipient: code });
  assert.equal(prepared.status, 200);
  const id = { intentId: prepared.data.intent.intentId };
  const body = { ...id, expectedVersion: 1, confirmationDigest: prepared.data.intent.confirmationDigest };
  const cacheKey = randomUUID();
  const before = await api('/api/toestemming', {}, owner, cacheKey);
  assert.equal(before.cache, 'no-store');
  const row = before.data.toestemmingen.find(r => r.id === id.intentId);
  assert.equal(row.laag, 'rtg-drop'); assert.equal(row.status, 'DRAFT');
  assert.match(row.wat, /geen leesrecht/);
  assert.ok(row.termijn.tot);
  assert.ok(!before.data.nietGedekt.some(x => x.id === 'drop-sync'));
  assert.ok(!(await api('/api/toestemming', {}, recipient)).data.toestemmingen.some(r => r.id === id.intentId));
  assert.equal((await api('/api/toestemming/intrek', { laag: 'rtg-drop', id: id.intentId }, outsider)).status, 404);
  assert.equal((await drop('offer', body)).status, 200);
  assert.equal((await drop('accept', { ...body, expectedVersion: 2 }, recipient)).status, 200);
  const preview = await api('/api/toestemming/relatie/gevolgen', { partij: row.partij });
  assert.equal(preview.status, 200); assert.ok(preview.data.sluit.some(x => x.laag === 'rtg-drop'));
  assert.equal((await drop('read', id, recipient)).status, 200, 'preview has no effect');
  const closed = await api('/api/toestemming/relatie/sluit', { partij: row.partij });
  assert.equal(closed.status, 200, JSON.stringify(closed));
  assert.equal(closed.data.mislukt, 0); assert.equal(closed.data.gesloten, 1);
  assert.equal((await drop('read', id, recipient)).status, 410);
  const after = await api('/api/toestemming', {}, owner, cacheKey);
  assert.ok(!after.data.toestemmingen.some(r => r.id === id.intentId));
  assert.equal((await api('/api/toestemming/intrek', { laag: 'rtg-drop', id: id.intentId })).status, 200);
  assert.equal((await drop('inspect', id)).data.intent.effectStatus, 'COMPLETED');
});

test('recipient rejection is a real route effect and a pending offer can be stopped through Consent Center', async () => {
  const uploaded = await api('/api/bestanden/upload', { naam: 'reject.txt', dataUrl: 'data:text/plain;base64,' + Buffer.from(FIXTURE).toString('base64') });
  const file = (await api('/api/bestanden/mijn')).data.items.find(x => x.id === uploaded.data.id);
  const prepared = await drop('prepare', { id: file.id, operationId: randomUUID(), expectedVersion: file.documentVersion, recipient: code });
  const id = { intentId: prepared.data.intent.intentId };
  const body = { ...id, expectedVersion: 1, confirmationDigest: prepared.data.intent.confirmationDigest };
  await drop('offer', body);
  assert.equal((await drop('reject', { ...id, expectedVersion: 2 }, recipient)).data.intent.status, 'REJECTED');
  assert.equal((await drop('accept', { ...body, expectedVersion: 2 }, recipient)).status, 409);
  assert.equal((await drop('read', id, recipient)).status, 404);
  const next = await drop('prepare', { id: file.id, operationId: randomUUID(), expectedVersion: file.documentVersion, recipient: code });
  const nextId = next.data.intent.intentId;
  const stopped = await api('/api/toestemming/intrek', { laag: 'rtg-drop', id: nextId });
  assert.equal(stopped.data.intent.status, 'REVOKED');
  assert.equal((await drop('offer', { intentId: nextId, expectedVersion: 1, confirmationDigest: next.data.intent.confirmationDigest })).status, 410);
});

for (const mode of ['header', 'idem', 'idempotentieSleutel', 'idempotencyKey']) {
  test('relationship replay keeps its original scope with ' + mode + ' key', async () => {
    const uploaded = await api('/api/bestanden/upload', { naam: 'replay.txt', dataUrl: 'data:text/plain;base64,' + Buffer.from(FIXTURE).toString('base64') });
    const file = (await api('/api/bestanden/mijn')).data.items.find(x => x.id === uploaded.data.id);
    const prepare = async () => (await drop('prepare', { id: file.id, operationId: randomUUID(), expectedVersion: file.documentVersion, recipient: code })).data.intent;
    const first = await prepare();
    const row = (await api('/api/toestemming')).data.toestemmingen.find(r => r.id === first.intentId);
    const key = randomUUID(), body = { partij: row.partij, ...(mode === 'header' ? {} : { [mode]: key }) };
    const close = () => api('/api/toestemming/relatie/sluit', body, owner, mode === 'header' ? key : null);
    assert.equal((await close()).status, 200);
    const later = await prepare();
    assert.equal((await close()).status, 200);
    assert.equal((await drop('inspect', { intentId: later.intentId })).data.intent.status, 'DRAFT', 'same command must not revoke a future offer');
    await drop('revoke', { intentId: later.intentId });
  });
}

test('Drop bulk closure requires one strict command key and rejects changed party on replay', async () => {
  const key = randomUUID(), partij = 'drop-lid:recipient';
  assert.equal((await api('/api/toestemming/relatie/sluit', { partij }, owner, null)).status, 428);
  assert.equal((await api('/api/toestemming/relatie/sluit', { partij, idem: randomUUID() }, owner, key)).status, 400);
  assert.equal((await api('/api/toestemming/relatie/sluit', { partij, extra: true }, owner, key)).status, 400);
  assert.equal((await api('/api/toestemming/relatie/sluit', { partij }, owner, key)).status, 200);
  assert.equal((await api('/api/toestemming/relatie/sluit', { partij: 'drop-lid:another' }, owner, key)).status, 409);
});

for (const mode of ['header', 'idem', 'idempotentieSleutel', 'idempotencyKey']) {
  test('legacy relationship replay preserves newly granted permission with ' + mode, async () => {
    const enable = () => api('/api/mijn/post/zet', { soort: 'aanbiedingen', kanalen: ['email'], bron: 'toets' }, owner);
    assert.equal((await enable()).status, 200);
    const key = randomUUID(), body = { partij: 'rtg', ...(mode === 'header' ? {} : { [mode]: key }) };
    const close = () => api('/api/toestemming/relatie/sluit', body, owner, mode === 'header' ? key : null);
    assert.equal((await close()).status, 200);
    assert.equal((await enable()).status, 200);
    const replay = await close();
    assert.equal(replay.status, 200);
    const stand = await api('/api/mijn/post', {}, owner);
    assert.equal(stand.data.soorten.find(s => s.id === 'aanbiedingen').aan, true);
    assert.equal(replay.data.herhaald, true);
  });
}

for (const mode of ['header', 'idem', 'idempotentieSleutel', 'idempotencyKey']) {
  test('legacy direct revocation preserves later permission with ' + mode, async () => {
    const enable = () => api('/api/mijn/post/zet', { soort: 'aanbiedingen', kanalen: ['email'], bron: 'toets' }, owner);
    assert.equal((await enable()).status, 200);
    const key = randomUUID(), body = { laag: 'commercieel', id: 'aanbiedingen', ...(mode === 'header' ? {} : { [mode]: key }) };
    const revoke = () => api('/api/toestemming/intrek', body, owner, mode === 'header' ? key : null);
    assert.equal((await revoke()).status, 200);
    assert.equal((await enable()).status, 200);
    assert.equal((await revoke()).status, 200);
    const stand = await api('/api/mijn/post', {}, owner);
    assert.equal(stand.data.soorten.find(s => s.id === 'aanbiedingen').aan, true);
  });
}
