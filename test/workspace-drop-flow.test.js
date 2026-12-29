/* The actual browser controller with controlled transport and local snapshots.
   These tests cover client ordering, freshness and cancellation, not server
   authorization, DOM accessibility or physical-device application. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm');
const code = ['workspace-drop-schema.js', 'workspace-drop-flow.js'].map(file =>
  fs.readFileSync(require('node:path').join(__dirname, '../public/shared/interface', file), 'utf8')).join('\n');
const clone = x => JSON.parse(JSON.stringify(x));
const base = { ok: true, protocol: 'rxp/pilot-1', verb: 'CONTINUITY', policy: 'workspace.continuity.pilot@1',
  intentId: 'a'.repeat(64), sourceSession: 'aaaaaaaaaaaa', targetSession: 'bbbbbbbbbbbb',
  confirmationDigest: 'b'.repeat(64), object: { type: 'workspace-composition', revision: 3 },
  routeId: 'workspace.default', expiresAt: '2027-01-01T00:00:00.000Z', epoch: 0, version: 2,
  status: 'OFFERED', role: 'recipient', receipt: null };
const cp = { schemaVersion: 1, routeId: 'workspace.default', sourceRevision: 3,
  composition: { order: ['work', 'travel'], hidden: [], active: 'work', density: 'compact' } };
const accepted = { ...base, status: 'ACCEPTED', version: 3,
  receipt: { effect: 'CHECKPOINT_AVAILABLE', appliedOnDevice: false } };
const ref = { intentId: base.intentId, expectedVersion: 2, confirmationDigest: base.confirmationDigest };
const tick = () => new Promise(resolve => setImmediate(resolve));
function fixture() {
  const requests = [], changes = [], applied = [];
  let token = 'session-a', local = { active: 'travel', revision: 3 };
  const window = { localStorage: { getItem: () => token }, crypto: { randomUUID: () => 'operation-client-123' },
    fetch: (url, opts) => new Promise((resolve, reject) => requests.push({ url, opts,
      answer: data => resolve({ ok: true, json: async () => clone(data) }),
      fail: code => resolve({ ok: false, json: async () => ({ code }) }), reject })) };
  vm.runInNewContext(code, { window });
  const client = window.RTGWorkspaceDropFlow({ snapshot: () => clone(local),
    apply: (checkpoint, baseline) => { applied.push({ checkpoint: clone(checkpoint), baseline }); return true; },
    onChange: x => changes.push(clone(x)) });
  return { client, requests, changes, applied, session: x => { token = x; }, edit: () => { local.active = 'new-edit'; } };
}
async function answer(f, promise, value) { await tick(); f.requests.at(-1).answer(value); return promise; }
async function preview(f) {
  await answer(f, f.client.inspect(ref), base);
  await answer(f, f.client.accept(), accepted);
  await answer(f, f.client.preview(), { ...accepted, checkpoint: cp });
}

test('inspectie en acceptatie passen niets toe; hervatten herleest hetzelfde checkpoint', async () => {
  const f = fixture();
  await answer(f, f.client.inspect(ref), { ...base, checkpoint: cp });
  assert.equal(f.client.current().checkpoint, null);
  assert.equal(f.requests.length, 1);
  await assert.rejects(f.client.apply(), /preview_required/);
  await answer(f, f.client.accept(), accepted);
  assert.equal(f.applied.length, 0); assert.equal(f.client.current().checkpoint, null);
  await answer(f, f.client.preview(), { ...accepted, checkpoint: cp });
  assert.equal(f.applied.length, 0);
  const apply = f.client.apply(); await tick();
  assert.equal(f.requests.at(-1).url, '/api/ik/workspace/continuity/read');
  assert.equal(f.applied.length, 0);
  f.requests.at(-1).answer({ ...accepted, checkpoint: cp });
  const result = await apply;
  assert.equal(result.stage, 'APPLIED_LOCALLY'); assert.equal(f.applied.length, 1);
  assert.equal(result.intent.receipt.appliedOnDevice, false, 'geen nieuwe serverbon of deviceclaim');
  assert.equal(result.checkpoint, null);
  for (const r of f.requests) assert.equal(r.opts.headers.Authorization, 'Bearer session-a');
});

test('lokale wijzigingen na het bekijken blijven behouden en vragen een nieuwe preview', async () => {
  const f = fixture(); await preview(f); f.edit();
  const p = f.client.apply(); await tick(); f.requests.at(-1).answer({ ...accepted, checkpoint: cp });
  await assert.rejects(p, /local_changed/);
  assert.equal(f.applied.length, 0); assert.equal(f.client.current().checkpoint, null);
  await assert.rejects(f.client.apply(), /preview_required/);
});

test('intrekking bij hervatten ruimt het bekeken checkpoint op zonder lokale uitvoering', async () => {
  const f = fixture(); await preview(f);
  const p = f.client.apply(); await tick(); f.requests.at(-1).fail('continuity_revoked');
  await assert.rejects(p, /revoked/); assert.equal(f.applied.length, 0);
  assert.equal(f.client.current().checkpoint, null);
});

test('logout, sessiewisseling, sluiten en destroy sluiten late checkpoints', async () => {
  for (const close of [f => f.session(''), f => f.session('session-b'), f => f.client.close(), f => f.client.destroy()]) {
    const f = fixture(); await preview(f);
    const p = f.client.apply(); await tick(); close(f);
    f.requests.at(-1).answer({ ...accepted, checkpoint: cp });
    await assert.rejects(p, /session_changed/);
    assert.equal(f.applied.length, 0); assert.equal(f.client.current().checkpoint, null);
    assert.equal(f.client.current().intent, null);
  }
});

test('ander contract, revisie, onbekende checkpointvelden en gewijzigde inhoud worden geweigerd', async () => {
  for (const response of [
    { ...accepted, confirmationDigest: 'c'.repeat(64), checkpoint: cp },
    { ...accepted, checkpoint: { ...cp, sourceRevision: 4 } },
    { ...accepted, checkpoint: { ...cp, token: 'secret' } },
    { ...accepted, checkpoint: { ...cp, composition: { ...cp.composition, active: 'travel' } } }
  ]) {
    const f = fixture(); await preview(f);
    const p = f.client.apply(); await tick(); f.requests.at(-1).answer(response);
    await assert.rejects(p, /response_changed/); assert.equal(f.applied.length, 0);
    assert.equal(f.client.current().checkpoint, null);
  }
});

test('de bron bevestigt afzonderlijk voordat de Link-code kan worden uitgegeven', async () => {
  const f = fixture(), draft = { ...base, status: 'DRAFT', version: 1, role: 'sender', checkpoint: cp };
  await answer(f, f.client.prepare(base.targetSession, 3), draft);
  assert.deepEqual(clone(f.client.current().checkpoint), cp, 'de bron ziet exact wat hij bevestigt');
  await assert.rejects(f.client.code(), /wrong_step/);
  await answer(f, f.client.offer(), { ...base, role: 'sender' });
  const p = f.client.code(); await tick();
  assert.equal(f.requests.at(-1).url, '/api/link/cap/maak');
  assert.deepEqual(JSON.parse(f.requests.at(-1).opts.body), { handeling: 'workspace.inspectie', ...ref });
  f.requests.at(-1).answer({ token: 'RTG1.synthetic', exp: 123 });
  assert.equal((await p).code, 'RTG1.synthetic');
  await assert.rejects(f.client.accept(), /wrong_step/);
});

test('parallelle knoppen starten geen tweede effect en teruggegeven data is een kopie', async () => {
  const f = fixture(), p = f.client.inspect(ref); await tick();
  await assert.rejects(f.client.inspect(ref), /busy/); assert.equal(f.requests.length, 1);
  f.requests[0].answer(base); await p;
  const view = f.client.current(); view.intent.confirmationDigest = 'c'.repeat(64);
  assert.equal(f.client.current().intent.confirmationDigest, base.confirmationDigest);
});


test('een onzekere prepare hergebruikt dezelfde operationId en dezelfde betekenis', async () => {
  const f = fixture(), p = f.client.prepare(base.targetSession, 3); await tick();
  const first = f.requests.at(-1); first.reject(new Error('connection-lost'));
  await assert.rejects(p, /connection-lost/);
  await assert.rejects(f.client.prepare(base.targetSession, 4), /pending_prepare/);
  const retry = f.client.prepare(base.targetSession, 3); await tick();
  assert.equal(f.requests.at(-1).opts.body, first.opts.body);
  f.requests.at(-1).answer({ ...base, status: 'DRAFT', role: 'sender', version: 1, checkpoint: cp }); await retry;
  assert.equal(f.client.current().stage, 'DRAFT');
});

test('een gewijzigde intentbetekenis kan niet via status worden overgenomen', async () => {
  const f = fixture(); await answer(f, f.client.inspect(ref), base);
  const p = f.client.status(); await tick();
  f.requests.at(-1).answer({ ...base, object: { type: 'workspace-composition', revision: 99 } });
  await assert.rejects(p, /response_changed/);
  assert.equal(f.client.current().intent.object.revision, 3);
});


test('verbergen tijdens een checkpointread laat een late preview niet herleven', async () => {
  const f = fixture();
  await answer(f, f.client.inspect(ref), base);
  await answer(f, f.client.accept(), accepted);
  const pending = f.client.preview(); await tick(); f.client.conceal();
  f.requests.at(-1).answer({ ...accepted, checkpoint: cp });
  await assert.rejects(pending, /session_changed/);
  assert.equal(f.client.current().checkpoint, null);
  assert.equal(f.client.current().stage, 'ACCEPTED');
  await assert.rejects(f.client.apply(), /preview_required/);
  assert.equal(f.applied.length, 0);
});


test('bron herleest na verbergen hetzelfde concept zonder nieuwe voorbereiding', async () => {
  const f = fixture(), draft = { ...base, role: 'sender', status: 'DRAFT', version: 1, checkpoint: cp };
  await answer(f, f.client.prepare(base.targetSession, 3), draft);
  f.client.conceal(); assert.equal(f.client.current().checkpoint, null);
  await answer(f, f.client.review(), draft);
  assert.equal(f.requests.at(-1).url, '/api/ik/workspace/continuity/review');
  assert.deepEqual(JSON.parse(f.requests.at(-1).opts.body), { ...ref, expectedVersion: 1 });
  assert.deepEqual(JSON.parse(JSON.stringify(f.client.current().checkpoint)), cp);
});


test('herstel haalt actuele status, zonder checkpoint of automatische acceptatie', async () => {
  const f = fixture();
  await answer(f, f.client.resume(ref), { ...accepted, checkpoint: cp });
  assert.equal(f.requests.at(-1).url, '/api/ik/workspace/continuity/status');
  assert.equal(f.client.current().stage, 'ACCEPTED');
  assert.equal(f.client.current().checkpoint, null);
  await assert.rejects(f.client.apply(), /preview_required/);
  assert.equal(f.applied.length, 0);
  f.client.close();
  await answer(f, f.client.resume(ref), { ...base, status: 'REVOKED', version: 3, epoch: 1 });
  assert.equal(f.client.current().stage, 'REVOKED');
  await assert.rejects(f.client.preview(), /wrong_step/);
});

test('herstel weigert een andere digest en een teruglopende intentversie', async () => {
  for (const result of [{ ...base, confirmationDigest: 'c'.repeat(64) }, { ...base, version: 1, status: 'DRAFT' }]) {
    const f = fixture(); await assert.rejects(answer(f, f.client.resume(ref), result), /response_changed/);
    assert.equal(f.client.current().intent, null); assert.equal(f.applied.length, 0);
  }
});
