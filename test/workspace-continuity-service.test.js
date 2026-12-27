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
  const run = (action, body, token = sender, authority) => service.execute({ token,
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
