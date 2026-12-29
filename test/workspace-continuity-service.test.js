/* Real SQLite/account authority and fault injection at the service boundary.
   Session selection uses a registry double; full member auth is tested by HTTP. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { randomUUID } = require('node:crypto');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-continuity-service-'));
Object.assign(process.env, { RTG_DATA_DIR: dir, NODE_ENV: 'test', RTG_MAGNAAT_TEST: '1', RTG_DROP_CONTINUITY_PILOT: '1' });
delete process.env.DATABASE_URL; delete process.env.PG_URL; delete process.env.REDIS_URL;
const accounts = require('../server/accounts'); accounts.init();
const S = require('../server/accounts/state');
const workspace = require('../server/kern/workspace-voorkeur');
let user;
test.before(async () => { user = await accounts.createUser({ email: 'continuity-service@voorbeeld.test',
  password: 'geheim1234', realName: 'Synthetische ketenproef', tier: 'rtg' }); });
test.after(() => { S.db.close(); fs.rmSync(dir, { recursive: true, force: true }); });
const confirm = r => ({ intentId: r.intentId, expectedVersion: r.version, confirmationDigest: r.confirmationDigest });
function fixture() {
  const sender = accounts.issueToken(user.id), recipient = accounts.issueToken(user.id);
  const targetSession = accounts.sessieVan(recipient), key = 'user-' + user.id;
  const service = require('../server/kern/workspace-continuity-service')({ accounts,
    sessieregister: { lees: sid => sid === targetSession ? { lidKey: key } : null } });
  const revision = accounts.wijzigMemberState(user.id, md => ({ bewaar: true,
    waarde: workspace.zet(md, { order: ['work', 'travel'], active: 'work' }).revision }));
  const run = (action, body, token = sender, authority, idempotencyKey = randomUUID()) => service.execute({ token, idempotencyKey,
    session: { key, sid: accounts.sessieVan(token), account: user },
    authority: authority || (() => !!accounts.verifyToken(token)) }, action, body);
  return { sender, recipient, run, prepare: () => run('prepare', { operationId: randomUUID(), targetSession, expectedRevision: revision }) };
}

test('uitschakelen stopt uitvoering maar behoudt status en intrekking', async () => {
  const f = fixture(), draft = await f.prepare(); assert.equal(draft.status, 'DRAFT');
  const offered = await f.run('offer', confirm(draft)); assert.equal(offered.status, 'OFFERED');
  process.env.RTG_DROP_CONTINUITY_PILOT = '0';
  try {
    assert.equal((await f.run('accept', confirm(offered), f.recipient)).code, 'continuity_disabled');
    const ref = { intentId: draft.intentId };
    const listed = await f.run('list', {}, f.recipient);
    assert.equal(listed.items.find(x => x.intentId === draft.intentId).status, 'OFFERED');
    assert.doesNotMatch(JSON.stringify(listed), /checkpoint|sourceReference|revocationHash/);
    assert.equal((await f.run('status', ref, f.recipient)).status, 'OFFERED');
    assert.equal((await f.run('revoke', ref, f.recipient)).status, 'REVOKED');
  } finally { process.env.RTG_DROP_CONTINUITY_PILOT = '1'; }
});

test('een intrekking na de asynchrone broncontrole wint bij de synchrone effectgrens', async () => {
  const f = fixture(), draft = await f.prepare(), offered = await f.run('offer', confirm(draft));
  const original = accounts.controleerSessiereferentie;
  accounts.controleerSessiereferentie = async ref => {
    const result = await original(ref);
    if (ref.sid === accounts.sessieVan(f.sender)) await accounts.trekIn(f.sender);
    return result;
  };
  try {
    assert.equal((await f.run('accept', confirm(offered), f.recipient)).status, 403);
    const row = accounts.getMemberState(user.id).interface.continuityIntents[draft.intentId];
    assert.equal(row.state, 'OFFERED'); assert.equal(row.receipt, undefined);
  } finally { accounts.controleerSessiereferentie = original; }
});

test('opslagweigering bewaart OFFERED zonder acceptatiebon of acceptatieaudit', async () => {
  const f = fixture(), draft = await f.prepare(), offered = await f.run('offer', confirm(draft));
  const before = accounts.getMemberState(user.id);
  S.db.exec("CREATE TRIGGER continuity_weigert BEFORE UPDATE OF member_state ON users BEGIN SELECT RAISE(ABORT,'proefweigering'); END");
  try {
    assert.equal((await f.run('accept', confirm(offered), f.recipient)).status, 503);
    assert.deepEqual(accounts.getMemberState(user.id), before);
  } finally { S.db.exec('DROP TRIGGER continuity_weigert'); }
  assert.equal((await f.run('accept', confirm(offered), f.recipient)).status, 'ACCEPTED');
});

test('de vastgelegde bronreferentie hoort bij de bevestigingsdigest', async () => {
  const f = fixture(), draft = await f.prepare();
  accounts.wijzigWorkspaceContinuity(user.id, md => {
    md.interface.continuityIntents[draft.intentId].sourceReference.expiresAt += 1;
    return { bewaar: true };
  });
  assert.equal((await f.run('offer', confirm(draft))).status, 503);
  accounts.wijzigWorkspaceContinuity(user.id, md => {
    md.interface.continuityIntents[draft.intentId].sourceReference.expiresAt -= 1;
    return { bewaar: true };
  });
});

test('pilot blijft dicht voor productie of nog niet gekwalificeerde gedeelde opslag', async () => {
  const f = fixture();
  process.env.NODE_ENV = 'production';
  try { assert.equal((await f.prepare()).code, 'continuity_disabled'); }
  finally { process.env.NODE_ENV = 'test'; }
  process.env.DATABASE_URL = 'postgresql://synthetisch.invalid/proef';
  try { assert.equal((await f.prepare()).code, 'continuity_disabled'); }
  finally { delete process.env.DATABASE_URL; }
});

test('een verlopen ledenbesluit na de laatste broncontrole levert geen effect op', async () => {
  const f = fixture(), draft = await f.prepare(), offered = await f.run('offer', confirm(draft));
  let checks = 0;
  const denied = await f.run('accept', confirm(offered), f.recipient, () => ++checks < 4);
  assert.equal(denied.status, 403);
  assert.equal(accounts.getMemberState(user.id).interface.continuityIntents[draft.intentId].state, 'OFFERED');
});

test('duurzame retrybinding bindt volledige inhoud, sessie en route zonder oude antwoorden', async () => {
  const f = fixture(), draft = await f.prepare(), key = randomUUID();
  const call = (action, body, token = f.sender) => f.run(action, body, token, undefined, key);
  const offered = await call('offer', confirm(draft)); assert.equal(offered.status, 'OFFERED');
  const reversed = Object.fromEntries(Object.entries(confirm(draft)).reverse());
  assert.deepEqual(await call('offer', reversed), offered);
  assert.equal((await call('offer', { ...confirm(draft), expectedVersion: 2 })).code, 'continuity_idempotency_conflict');
  const other = await f.prepare();
  assert.equal((await call('offer', confirm(other))).status, 409);
  assert.equal(accounts.getMemberState(user.id).interface.continuityIntents[other.intentId].state, 'DRAFT');
  const accepted = await call('accept', confirm(offered), f.recipient);
  assert.equal(accepted.status, 'ACCEPTED', 'dezelfde sleutel bij een andere actor/route is een eigen binding');
  assert.equal((await call('revoke', { intentId: draft.intentId })).status, 'REVOKED');
  assert.equal((await call('accept', confirm(offered), f.recipient)).status, 410);
  const row = accounts.getMemberState(user.id).interface.continuityIntents[draft.intentId];
  assert.equal(row.requests.length, 4);
  assert.equal(JSON.stringify(row.requests).includes(key), false);
  assert.equal(JSON.stringify(accepted).includes('requests'), false);
});

test('ontbrekende of ongeldige sleutels bewaren niets; toegang blijft eerder dan retrybinding', async () => {
  const f = fixture(), draft = await f.prepare(), before = accounts.getMemberState(user.id);
  for (const key of ['', 'short', 'x'.repeat(101), 'invalid key containing spaces'])
    assert.equal((await f.run('offer', confirm(draft), f.sender, undefined, key)).status, 400);
  assert.deepEqual(accounts.getMemberState(user.id), before);
  assert.equal((await f.run('offer', confirm(draft), f.sender, () => false, '')).status, 403);
});

test('vol retrybudget verdringt geen binding en blokkeert de eerste intrekking niet', async () => {
  const f = fixture(), draft = await f.prepare(), key = randomUUID(), ref = confirm(draft);
  const offered = await f.run('offer', ref, f.sender, undefined, key);
  const limit = require('../server/kern/workspace-continuity-retry').LIMIT;
  for (let n = 2; n < limit; n++) assert.equal((await f.run('offer', ref)).status, 'OFFERED');
  assert.equal((await f.run('offer', ref)).code, 'continuity_retry_capacity');
  assert.deepEqual(await f.run('offer', ref, f.sender, undefined, key), offered);
  const events = require('../server/kern/workspace-audit').lees(accounts.getMemberState(user.id));
  assert.equal(events.filter(x => x.workspaceId === draft.intentId && x.action === 'workspace.continuity.offer').length, 1);
  process.env.RTG_DROP_CONTINUITY_PILOT = '0';
  try { assert.equal((await f.run('revoke', { intentId: draft.intentId })).status, 'REVOKED'); }
  finally { process.env.RTG_DROP_CONTINUITY_PILOT = '1'; }
});
