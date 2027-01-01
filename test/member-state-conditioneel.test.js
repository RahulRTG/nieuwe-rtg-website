/* Echte accountopslag: een conditionele wijziging mag onbekende staat nooit
   vervangen door een leeg dossier, ook niet wanneer daarin intrekkingen staan. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-member-cas-'));
Object.assign(process.env, { RTG_DATA_DIR: dir, NODE_ENV: 'test', RTG_MAGNAAT_TEST: '1' });
delete process.env.DATABASE_URL; delete process.env.PG_URL;
const accounts = require('../server/accounts'); accounts.init();
const S = require('../server/accounts/state');
const raw = id => S.db.prepare('SELECT member_state FROM users WHERE id = ?').get(id).member_state;
let user;
test.before(async () => {
  user = await accounts.createUser({ email: 'conditioneel@voorbeeld.test', password: 'geheim1234',
    realName: 'Synthetische opslagproef', tier: 'rtg' });
});
test.after(() => { S.db.close(); fs.rmSync(dir, { recursive: true, force: true }); });

test('onleesbare of niet-objectstaat weigert voordat de schrijver begint en behoudt de bytes', () => {
  for (const value of ['RTGV2:ongeldig', '{', 'null', '[]', 'false', '42', '"tekst"']) {
    S.db.prepare('UPDATE users SET member_state = ? WHERE id = ?').run(value, user.id);
    let called = false;
    assert.throws(() => accounts.wijzigMemberState(user.id, md => {
      called = true; md.interface = {}; return { bewaar: true };
    }), e => e.status === 503 && e.code === 'KYC_DOSSIER_ONLEESBAAR');
    assert.equal(called, false, value);
    assert.throws(() => accounts.saveMemberState(user.id, {}),
      e => e.status === 503 && e.code === 'KYC_DOSSIER_ONLEESBAAR');
    assert.equal(raw(user.id), value, value);
  }
});

test('een ontbrekende staat kan na de weigering normaal worden opgebouwd', () => {
  S.db.prepare('UPDATE users SET member_state = NULL WHERE id = ?').run(user.id);
  const result = accounts.wijzigMemberState(user.id, md => {
    assert.deepEqual(md, {}); md.interface = { workspace: { revision: 1 } };
    return { bewaar: true, waarde: 'opgeslagen' };
  });
  assert.equal(result, 'opgeslagen');
  assert.equal(accounts.getMemberState(user.id).interface.workspace.revision, 1);
  assert.match(raw(user.id), /^RTGV2:/);
});

test('voorkeurmutatie behoudt intrekking en ontvangstbewijs; callbackfout rolt terug', () => {
  const retained = { state: 'REVOKED', epoch: 1, receipt: { effect: 'CHECKPOINT_AVAILABLE' } };
  accounts.wijzigWorkspaceContinuity(user.id, md => {
    md.interface.continuityIntents = { synthetic: retained }; md.keep = true;
    return { bewaar: true };
  });
  accounts.wijzigMemberState(user.id, md => {
    md.interface.workspace = { revision: 2 }; return { bewaar: true };
  });
  assert.deepEqual(accounts.getMemberState(user.id).interface.continuityIntents.synthetic, retained);
  const before = raw(user.id);
  assert.throws(() => accounts.wijzigMemberState(user.id, md => {
    delete md.interface.continuityIntents; throw new Error('proefweigering');
  }), /proefweigering/);
  assert.equal(raw(user.id), before);
  assert.equal(accounts.getMemberState(user.id).keep, true);
});

test('andere accountschrijvers kunnen overdrachtsstaat niet wissen, terugzetten of toevoegen', () => {
  const current = accounts.getMemberState(user.id), before = raw(user.id);
  for (const change of [md => { delete md.interface.continuityIntents; },
    md => { md.interface.continuityIntents.synthetic.epoch = 0; },
    md => { md.interface.continuityIntents.forged = {}; }]) {
    const stale = structuredClone(current); change(stale);
    assert.throws(() => accounts.saveMemberState(user.id, stale), { code: 'CONTINUITY_STATE_CHANGED' });
    assert.throws(() => accounts.wijzigMemberState(user.id, md => {
      change(md); return { bewaar: true };
    }), { code: 'CONTINUITY_STATE_CHANGED' });
    assert.equal(raw(user.id), before);
  }
  const legitimate = structuredClone(current); legitimate.preference = 'ander';
  accounts.saveMemberState(user.id, legitimate);
  assert.deepEqual(accounts.getMemberState(user.id).interface.continuityIntents, current.interface.continuityIntents);
});

test('andere dossierschrijvers kunnen gewiste gesprekscontext niet herstellen', () => {
  const oud=accounts.getMemberState(user.id);
  oud.conversation=[{ from:'rahul',text:'SYNTHETISCH-GEWIST',channel:'assistent' }];
  accounts.saveMemberState(user.id,oud);
  const wis=require('../server/kern/ai/draad')({ accounts,broadcastSync() {} });
  assert.equal(wis(user,{ ok:true }).ok,true);
  const na=raw(user.id);
  assert.throws(()=>accounts.saveMemberState(user.id,oud),{ code:'AI_CONTEXT_GEWIJZIGD' });
  assert.equal(raw(user.id),na,'oud dossier vervangt de wisrevisie niet');
  assert.throws(()=>accounts.wijzigMemberState(user.id,md=> {
    md.aiGesprekVersie='nagemaakte-revisie'; return { bewaar:true };
  }),{ code:'AI_CONTEXT_GEWIJZIGD' });
  const actueel=accounts.getMemberState(user.id); actueel.voorkeur='nieuw';
  accounts.saveMemberState(user.id,actueel);
  assert.equal(accounts.getMemberState(user.id).voorkeur,'nieuw');
  assert.deepEqual(accounts.getMemberState(user.id).conversation,[]);
});
