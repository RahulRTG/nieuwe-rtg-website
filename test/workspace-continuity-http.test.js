/* Real server, account login, session registry and SQLite owner. No fake member
   authority; these tests do not qualify PostgreSQL or the browser experience. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const h = require('./helper');
const routes = {
  list: '/api/ik/workspace/continuity/list',
  review: '/api/ik/workspace/continuity/review',
  prepare: '/api/ik/workspace/continuity/prepare',
  offer: '/api/ik/workspace/continuity/offer',
  accept: '/api/ik/workspace/continuity/accept',
  inspect: '/api/ik/workspace/continuity/inspect',
  read: '/api/ik/workspace/continuity/read',
  status: '/api/ik/workspace/continuity/status',
  revoke: '/api/ik/workspace/continuity/revoke'
};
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
  const draft = await ok(routes.prepare, input, sender);
  return { sender, recipient, draft, input, email, password };
}

test('beide echte sessies bevestigen; inspectie verleent niets en de bon claimt geen device-effect', async () => {
  const f = await fixture(), ref = { intentId: f.draft.intentId };
  const availability = await api('/api/ik/workspace', {}, f.sender);
  assert.deepEqual(availability.body.continuity, { enabled: true });
  assert.ok(availability.headers.get('cache-control').split(/\s*,\s*/).includes('no-store'));
  assert.equal((await api(routes.inspect, ref, f.recipient)).status, 404);
  assert.equal((await api(routes.accept, confirm(f.draft), f.recipient)).status, 404);
  const offered = await ok(routes.offer, confirm(f.draft), f.sender);
  const inspected = await api(routes.inspect, ref, f.recipient);
  assert.equal(inspected.status, 200); assert.equal(inspected.body.checkpoint, undefined);
  assert.ok(inspected.headers.get('cache-control').split(/\s*,\s*/).includes('no-store'));
  assert.equal((await api(routes.read, ref, f.recipient)).status, 409);
  assert.equal((await api(routes.accept, confirm(offered), f.sender)).status, 403);
  const accepted = await ok(routes.accept, confirm(offered), f.recipient);
  assert.equal(accepted.receipt.effect, 'CHECKPOINT_AVAILABLE');
  assert.equal(accepted.receipt.appliedOnDevice, false);
  const read = await ok(routes.read, ref, f.recipient);
  assert.deepEqual(read.checkpoint, f.draft.checkpoint);
  assert.equal((await api(routes.read, ref, f.sender)).status, 409);
  assert.equal(JSON.stringify([f.draft, offered, accepted, read]).includes(f.sender), false);
  assert.equal(JSON.stringify([f.draft, offered, accepted, read]).includes('revocationHash'), false);
});

test('een derde sessie, andere eigenaar, onbekend doel en clientgezag krijgen geen overdrachtsrecht', async () => {
  const f = await fixture(), foreign = await fixture();
  const third = (await ok('/api/auth/login', { email: f.email, password: f.password })).token;
  const offered = await ok(routes.offer, confirm(f.draft), f.sender);
  for (const token of [third, foreign.sender])
    for (const action of ['inspect', 'accept', 'revoke'])
      assert.equal((await api(routes[action], action === 'accept' ? confirm(offered) :
        { intentId: offered.intentId }, token)).status, 404);
  assert.equal((await api(routes.prepare, { ...f.input, operationId: randomUUID(),
    targetSession: 'XXXXXXXXXXXX' }, f.sender)).status, 403);
  assert.equal((await api(routes.prepare, { ...f.input, actorId: 1 }, f.sender)).status, 400);
  assert.equal((await api(routes.accept, { ...confirm(offered), sourceReference: {} }, f.recipient)).status, 400);
  assert.equal((await api(routes.status, { intentId: offered.intentId })).status, 401);
});

test('logout van de bron blokkeert acceptatie; de ontvanger kan status lezen en intrekken', async () => {
  const f = await fixture(), offered = await ok(routes.offer, confirm(f.draft), f.sender);
  await ok('/api/logout', {}, f.sender);
  const denied = await api(routes.accept, confirm(offered), f.recipient);
  assert.equal(denied.status, 403); assert.equal(denied.body.code, 'continuity_source_session_closed');
  const status = await ok(routes.status, { intentId: offered.intentId }, f.recipient);
  assert.equal(status.status, 'OFFERED'); assert.equal(status.receipt, null);
  assert.equal((await ok(routes.revoke, { intentId: offered.intentId }, f.recipient)).status, 'REVOKED');
});

test('een gewijzigde bronrevisie wordt niet alsnog bevestigd', async () => {
  const f = await fixture(), offered = await ok(routes.offer, confirm(f.draft), f.sender);
  await ok('/api/ik/workspace/zet', { expectedRevision: f.input.expectedRevision,
    workspace: { order: ['travel'], active: 'travel' } }, f.sender);
  const denied = await api(routes.accept, confirm(offered), f.recipient);
  assert.equal(denied.status, 409); assert.equal(denied.body.code, 'continuity_source_changed');
});

test('gelijktijdige acceptatieretries bewaren een bon; intrekken blokkeert lezen en de oude retry', async () => {
  const f = await fixture(), offered = await ok(routes.offer, confirm(f.draft), f.sender);
  const replies = await Promise.all([1, 2].map(() => ok(routes.accept, confirm(offered), f.recipient)));
  assert.deepEqual(replies[0], replies[1]);
  const ref = { intentId: offered.intentId };
  const events = (await ok('/api/ik/workspace/audit', {}, f.sender)).audit;
  assert.equal(events.filter(r => r.workspaceId === offered.intentId && r.action === 'workspace.continuity.accept').length, 1);
  const revoked = await ok(routes.revoke, ref, f.sender);
  assert.equal(revoked.epoch, 1); assert.deepEqual(revoked.receipt, replies[0].receipt);
  assert.equal((await api(routes.read, ref, f.recipient)).status, 410);
  assert.equal((await api(routes.accept, confirm(offered), f.recipient)).status, 410);
  assert.deepEqual((await ok(routes.status, ref, f.recipient)).receipt, replies[0].receipt);
});

test('een oude transportretry krijgt na intrekking geen gecachet checkpoint of acceptatie terug', async () => {
  const f = await fixture(), offered = await ok(routes.offer, confirm(f.draft), f.sender);
  const acceptKey = randomUUID(), readKey = randomUUID(), ref = { intentId: offered.intentId };
  assert.equal((await api(routes.accept, confirm(offered), f.recipient, acceptKey)).status, 200);
  assert.equal((await api(routes.read, ref, f.recipient, readKey)).status, 200);
  await ok(routes.revoke, ref, f.sender);
  const read = await api(routes.read, ref, f.recipient, readKey);
  assert.equal(read.status, 410); assert.equal(read.body.checkpoint, undefined);
  assert.equal((await api(routes.accept, confirm(offered), f.recipient, acceptKey)).status, 410);
});

test('Link inspecteert alleen het actuele aanbod voor de exacte doelsessie', async () => {
  const f = await fixture(), reference = { ...confirm(f.draft), expectedVersion: 2 };
  const make = token => api('/api/link/cap/maak', { handeling: 'workspace.inspectie', ...reference }, token);
  assert.equal((await make(f.sender)).status, 404, 'een draft is geen scanbaar aanbod');
  const offered = await ok(routes.offer, confirm(f.draft), f.sender);
  assert.equal((await make(f.recipient)).status, 404);
  const issued = await make(f.sender);
  assert.equal(issued.status, 200, JSON.stringify(issued.body));
  const code = issued.body.token, retry = randomUUID();
  assert.ok(code.startsWith('RTG1.'));
  const scan = token => api('/api/link/los', { tekst: code }, token, retry);
  const third = (await ok('/api/auth/login', { email: f.email, password: f.password })).token;
  assert.equal((await scan(third)).status, 404);
  assert.equal((await scan(f.sender)).status, 404);
  const inspected = await scan(f.recipient);
  assert.equal(inspected.status, 200, JSON.stringify(inspected.body));
  assert.ok(inspected.headers.get('cache-control').split(/\s*,\s*/).includes('no-store'));
  assert.deepEqual(inspected.body.intenties.map(x => x.id), ['continuity.inspectie'], 'alleen inspectie, geen generieke acceptatieknop');
  assert.deepEqual(inspected.body.onderwerp.continuity, reference);
  for (const hidden of ['checkpoint', 'sourceReference', 'revocationHash', 'sourceSession', 'targetSession', 'receipt'])
    assert.equal(JSON.stringify(inspected.body).includes('"' + hidden + '"'), false, hidden);
  assert.equal(JSON.stringify(inspected.body).includes(f.sender), false);
  assert.equal((await api('/api/link/cap/aanvaard', { capcode: code }, f.recipient)).status, 403);
  const status = await ok(routes.status, { intentId: offered.intentId }, f.recipient);
  assert.equal(status.status, 'OFFERED'); assert.equal(status.receipt, null);
  assert.equal((await api(routes.read, { intentId: offered.intentId }, f.recipient)).status, 409);
  await ok(routes.accept, confirm(offered), f.recipient);
  assert.equal((await scan(f.recipient)).status, 404, 'dezelfde retry leest opnieuw bij de bron');
});

test('oude Link-code blijft gesloten na intrekking of uitloggen van de bron', async () => {
  for (const close of ['revoke', 'logout']) {
    const f = await fixture(), offered = await ok(routes.offer, confirm(f.draft), f.sender);
    const issued = await ok('/api/link/cap/maak', { handeling: 'workspace.inspectie', ...confirm(offered) }, f.sender);
    const retry = randomUUID(), scan = () => api('/api/link/los', { tekst: issued.token }, f.recipient, retry);
    assert.equal((await scan()).status, 200);
    if (close === 'revoke') await ok(routes.revoke, { intentId: offered.intentId }, f.sender);
    else await ok('/api/logout', {}, f.sender);
    assert.equal((await scan()).status, 404);
    assert.equal((await ok(routes.status, { intentId: offered.intentId }, f.recipient)).receipt, null);
  }
});

test('de echte clientcontroller doorloopt Link en account-HTTP zonder automatische toepassing', async () => {
  const f = await fixture(), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
  function client(token) {
    const applied = [], window = { localStorage: { getItem: () => token }, crypto: { randomUUID },
      fetch: (url, options) => fetch(srv.base + url, options) };
    for (const file of ['workspace-drop-schema.js', 'workspace-drop-flow.js'])
      vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../public/shared/interface', file), 'utf8'), { window });
    const flow = window.RTGWorkspaceDropFlow({ snapshot: () => ({ active: 'travel', revision: 1 }),
      apply: cp => { applied.push(cp); return true; } });
    return { flow, applied };
  }
  const source = client(f.sender), target = client(f.recipient);
  const draft = await source.flow.prepare(f.input.targetSession, f.input.expectedRevision);
  assert.equal(draft.stage, 'DRAFT'); assert.equal(draft.checkpoint.sourceRevision, f.input.expectedRevision);
  const offered = await source.flow.offer(), code = await source.flow.code();
  const card = await ok('/api/link/los', { tekst: code.code }, f.recipient);
  await target.flow.inspect(card.onderwerp.continuity);
  assert.equal(target.flow.current().checkpoint, null);
  await target.flow.accept(); assert.equal(target.applied.length, 0);
  const viewed = await target.flow.preview(); assert.equal(viewed.checkpoint.sourceRevision, f.input.expectedRevision);
  assert.equal(target.applied.length, 0);
  assert.equal((await target.flow.apply()).stage, 'APPLIED_LOCALLY');
  assert.equal(target.applied.length, 1);
  assert.equal(target.flow.current().intent.receipt.appliedOnDevice, false);
  const ref = { intentId: offered.intent.intentId };
  await target.flow.preview(); await source.flow.revoke();
  await assert.rejects(target.flow.apply(), /continuity_revoked/);
  assert.equal(target.applied.length, 1); assert.equal(target.flow.current().checkpoint, null);
  assert.equal((await ok(routes.status, ref, f.recipient)).status, 'REVOKED');
});


test('de bestaande werkruimtepoort meldt een gesloten pilot zonder overdrachtsknop te beloven', async t => {
  const closed = await h.startServer({ env: { SMTP_URL: '', RTG_STORE: 'sqlite', RTG_DROP_CONTINUITY_PILOT: '0' } });
  t.after(() => h.stopNet(closed.child, 10000));
  async function post(route, body, token = '') {
    return fetch(closed.base + route, { method: 'POST', headers: { 'Content-Type': 'application/json',
      Authorization: 'Bearer ' + token }, body: JSON.stringify(body) });
  }
  const registration = await post('/api/auth/register', { name: 'Gesloten pilot', email: 'closed-pilot@example.test',
    password: 'continuity-test-123', phone: '0612456789', geboortedatum: '1990-01-01', tier: 'rtg' });
  assert.equal(registration.status, 200); const { token } = await registration.json();
  const result = await post('/api/ik/workspace', {}, token);
  assert.equal(result.status, 200); assert.ok(result.headers.get('cache-control').split(/\s*,\s*/).includes('no-store'));
  assert.deepEqual((await result.json()).continuity, { enabled: false });
  assert.equal((await post('/api/ik/workspace/continuity/prepare', {}, token)).status, 403);
});


test('herladen vindt eigen actuele intenties zonder checkpoint; een review blijft bij de bron', async () => {
  const f = await fixture(), third = (await ok('/api/auth/login', { email: f.email, password: f.password })).token;
  const retryKey = randomUUID(), ref = confirm(f.draft);
  const before = await api('/api/ik/workspace/continuity/list', {}, f.sender, retryKey);
  assert.equal(before.status, 200); assert.ok(before.headers.get('cache-control').split(/\s*,\s*/).includes('no-store'));
  assert.deepEqual(before.body.items.map(x => x.intentId), [f.draft.intentId]);
  assert.doesNotMatch(JSON.stringify(before.body), /"(?:checkpoint|composition|sourceReference|operationId)"\s*:/);
  assert.deepEqual((await ok('/api/ik/workspace/continuity/list', {}, f.recipient)).items, []);
  assert.deepEqual((await ok('/api/ik/workspace/continuity/list', {}, third)).items, []);
  const reviewed = await ok('/api/ik/workspace/continuity/review', ref, f.sender);
  assert.deepEqual(reviewed.checkpoint, f.draft.checkpoint); assert.equal(reviewed.version, 1);
  assert.equal((await api('/api/ik/workspace/continuity/review', ref, f.recipient)).status, 404);
  await ok(routes.offer, ref, f.sender);
  const offered = await api('/api/ik/workspace/continuity/list', {}, f.sender, retryKey);
  assert.equal(offered.body.items[0].status, 'OFFERED', 'oude transportkey cachet geen eerdere lijst');
  assert.equal((await ok('/api/ik/workspace/continuity/list', {}, f.recipient)).items[0].status, 'OFFERED');
  await ok(routes.revoke, { intentId: f.draft.intentId }, f.recipient);
  const revoked = await api('/api/ik/workspace/continuity/list', {}, f.sender, retryKey);
  assert.equal(revoked.body.items[0].status, 'REVOKED');
  assert.equal((await api('/api/ik/workspace/continuity/review', ref, f.sender)).status, 410);
  assert.equal((await api('/api/ik/workspace/continuity/list', { tenantId: 'made-up' }, f.sender)).status, 400);
  assert.equal((await api('/api/ik/workspace/continuity/list', {})).status, 401);
});
