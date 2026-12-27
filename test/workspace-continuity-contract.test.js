/* Contract-kernel tests with explicit authority doubles. No HTTP, durable
   transaction, device identity, Link wiring or release claim. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const create = require('../server/kern/workspace-continuity-contract');
const workspace = require('../server/kern/workspace-voorkeur');
const sender = { key: 'user-1', sid: 'AAAAAAAAAAAA' };
const receiver = { key: 'user-1', sid: 'BBBBBBBBBBBB' };
function fixture() {
  const md = { unrelated: { keep: true } };
  workspace.zet(md, { order: ['work', 'travel'], active: 'work', token: 'secret', note: 'private' });
  const control = { time: Date.parse('2026-12-27T12:00:00Z'), enabled: true, authorize: () => true };
  const engine = create({ now: () => control.time, enabled: () => control.enabled,
    authorize: (...args) => control.authorize(...args) });
  const run = (action, body, actor = sender) => engine.execute(md, actor, action, body);
  const input = { operationId: 'continuity-operation-1', targetSession: receiver.sid, expectedRevision: 1 };
  const prepare = () => run('prepare', input);
  const confirm = r => ({ intentId: r.intentId, expectedVersion: r.version, confirmationDigest: r.confirmationDigest });
  const offer = r => run('offer', confirm(r));
  const accept = r => run('accept', confirm(r), receiver);
  return { md, control, run, input, prepare, confirm, offer, accept };
}
test('checkpoint komt uitsluitend uit de eigenaar; beide sessies bevestigen afzonderlijk', () => {
  const f = fixture(), draft = f.prepare();
  assert.equal(draft.status, 'DRAFT'); assert.equal(draft.checkpoint.routeId, 'workspace.default');
  assert.deepEqual(Object.keys(draft.checkpoint).sort(), ['composition', 'routeId', 'schemaVersion', 'sourceRevision']);
  assert.doesNotMatch(JSON.stringify(draft), /secret|private|authorization|cookie/);
  const ref = { intentId: draft.intentId };
  assert.equal(f.run('inspect', ref, receiver).status, 404);
  assert.equal(f.run('read', ref).code, 'continuity_not_accepted');
  assert.equal(f.accept(draft).status, 404);
  const offered = f.offer(draft); assert.equal(offered.status, 'OFFERED');
  assert.equal(f.run('inspect', ref, receiver).checkpoint, undefined);
  assert.equal(f.run('read', ref, receiver).code, 'continuity_not_accepted');
  assert.equal(f.run('accept', f.confirm(offered)).code, 'continuity_wrong_session');
  const accepted = f.accept(offered); assert.equal(accepted.status, 'ACCEPTED');
  assert.equal(accepted.receipt.appliedOnDevice, false);
  assert.equal(accepted.receipt.effect, 'CHECKPOINT_AVAILABLE');
  assert.equal(accepted.checkpoint, undefined);
  assert.deepEqual(f.run('read', ref, receiver).checkpoint, draft.checkpoint);
  assert.equal(f.run('read', ref).code, 'continuity_not_accepted');
  assert.deepEqual(f.md.unrelated, { keep: true });
  // Returned values cannot mutate the canonical intent.
  draft.checkpoint.composition.order.push('forged');
  assert.equal(f.run('read', ref, receiver).checkpoint.composition.order.includes('forged'), false);
});
test('een derde sessie, andere eigenaar en clientgezag krijgen geen toegang', () => {
  const f = fixture(), draft = f.prepare(), offered = f.offer(draft), before = structuredClone(f.md);
  for (const actor of [{ key: 'user-2', sid: receiver.sid }, { key: sender.key, sid: 'CCCCCCCCCCCC' }])
    for (const action of ['inspect', 'read', 'revoke']) assert.equal(f.run(action, { intentId: draft.intentId }, actor).status, 404);
  assert.equal(f.run('accept', { ...f.confirm(offered), actorId: sender.key }, receiver).status, 400);
  assert.equal(f.run('prepare', { ...f.input, checkpoint: { token: 'fake' } }).status, 400);
  assert.equal(f.run('prepare', { ...f.input, targetSession: sender.sid }).status, 400);
  assert.equal(f.run('prepare', { ...f.input, expectedRevision: '1' }).status, 400);
  assert.deepEqual(f.md, before);
});
test('exacte retries behouden identiteit, versie en bon; gewijzigde sleutelbetekenis faalt', () => {
  const f = fixture(), draft = f.prepare();
  assert.deepEqual(f.prepare(), draft);
  assert.equal(f.run('prepare', { ...f.input, targetSession: 'CCCCCCCCCCCC' }).status, 409);
  const offered = f.offer(draft); assert.deepEqual(f.offer(draft), offered);
  const accepted = f.accept(offered); assert.deepEqual(f.accept(offered), accepted);
  assert.equal(f.offer(draft).status, 'ACCEPTED');
  assert.equal(Object.keys(f.md.interface.continuityIntents).length, 1);
  assert.equal(f.run('accept', { ...f.confirm(offered), confirmationDigest: 'a'.repeat(64) }, receiver).status, 409);
});
test('gewijzigde bron of bevestigingsversie vraagt een nieuw contract', () => {
  const f = fixture(), draft = f.prepare();
  assert.equal(f.run('offer', { ...f.confirm(draft), expectedVersion: 0 }).status, 409);
  workspace.zet(f.md, { order: ['travel'], active: 'travel' });
  const before = structuredClone(f.md);
  assert.equal(f.offer(draft).code, 'continuity_source_changed');
  assert.equal(f.prepare().code, 'continuity_source_changed');
  assert.deepEqual(f.md, before);
});
test('verval en vastgelegde intentintrekking winnen van oude retries en reads', () => {
  for (const reason of ['expiry', 'revoke']) {
    const f = fixture(), draft = f.prepare(), offered = f.offer(draft); f.accept(offered);
    const ref = { intentId: draft.intentId };
    if (reason === 'expiry') f.control.time += create.TTL;
    else {
      const revoked = f.run('revoke', ref); assert.equal(revoked.epoch, 1);
      assert.deepEqual(f.run('revoke', ref), revoked);
    }
    const before = structuredClone(f.md);
    for (const result of [f.accept(offered), f.offer(draft), f.prepare(), f.run('read', ref, receiver)])
      assert.equal(result.status, 410);
    assert.deepEqual(f.md, before);
  }
});
test('vlag en actuele bevoegdheid worden voor ieder effect afgedwongen; intrekken blijft mogelijk', () => {
  const f = fixture(), draft = f.prepare(), offered = f.offer(draft);
  const before = structuredClone(f.md);
  f.control.authorize = () => undefined;
  assert.equal(f.accept(offered).status, 403); assert.deepEqual(f.md, before);
  f.control.authorize = () => { throw new Error('source unavailable'); };
  assert.equal(f.accept(offered).status, 503); assert.deepEqual(f.md, before);
  f.control.authorize = () => true; f.control.enabled = false;
  assert.equal(f.accept(offered).status, 403);
  assert.equal(f.run('revoke', { intentId: draft.intentId }).status, 'REVOKED');
});
test('uitschakelen tijdens de laatste autorisatie voorkomt de mutatie', () => {
  const f = fixture(), draft = f.prepare(), offered = f.offer(draft), before = structuredClone(f.md);
  let checks = 0;
  f.control.authorize = () => { if (++checks === 3) f.control.enabled = false; return true; };
  assert.equal(f.accept(offered).code, 'continuity_disabled'); assert.deepEqual(f.md, before);
});
test('beschadigde intent en ontbrekende autorisatiedeur blijven dicht', () => {
  const f = fixture(), draft = f.prepare();
  f.md.interface.continuityIntents[draft.intentId].checkpoint.composition.active = 'travel';
  const before = structuredClone(f.md);
  assert.equal(f.offer(draft).status, 503); assert.deepEqual(f.md, before);
  assert.equal(create().execute({}, sender, 'prepare', f.input).status, 403);
  assert.equal(create({ enabled: () => true }).execute({}, sender, 'prepare', f.input).status, 403);
});

test('een kapotte bron wordt niet stil als een lege werkruimte overgedragen', () => {
  for (const corrupt of [md => { md.interface.workspace.order = {}; },
    md => { delete md.interface.workspace.revision; }, md => { md.interface = []; }]) {
    const f = fixture(); corrupt(f.md); const before = structuredClone(f.md);
    assert.equal(f.prepare().status, 503); assert.deepEqual(f.md, before);
  }
});

test('ook na acceptatie blokkeren bronwijziging en een beschadigde bon de projectie', () => {
  for (const corrupt of [f => workspace.zet(f.md, { order: ['travel'] }),
    f => { Object.values(f.md.interface.continuityIntents)[0].receipt.appliedOnDevice = true; },
    f => { Object.values(f.md.interface.continuityIntents)[0].version = Number.MAX_SAFE_INTEGER; }]) {
    const f = fixture(), draft = f.prepare(); f.accept(f.offer(draft)); corrupt(f);
    const before = structuredClone(f.md);
    assert.ok(f.run('read', { intentId: draft.intentId }, receiver).error);
    assert.deepEqual(f.md, before);
  }
});

test('begrensde opslag verwijdert geen eerdere ontvangstbonnen of intrekkingen', () => {
  const f = fixture();
  for (let i = 0; i < create.MAX; i++) {
    const r = f.run('prepare', { ...f.input, operationId: 'capacity-operation-' + i });
    assert.equal(r.status, 'DRAFT');
    assert.equal(f.run('revoke', { intentId: r.intentId }).status, 'REVOKED');
  }
  const before = structuredClone(f.md);
  assert.equal(f.prepare().code, 'continuity_capacity'); assert.deepEqual(f.md, before);
});

test('een gewijzigde bron tijdens de laatste autorisatie wordt niet bevestigd', () => {
  const f = fixture(), draft = f.prepare(), offered = f.offer(draft);
  let checks = 0;
  f.control.authorize = () => {
    if (++checks === 3) workspace.zet(f.md, { order: ['travel'] });
    return true;
  };
  assert.equal(f.accept(offered).code, 'continuity_source_changed');
  const record = f.md.interface.continuityIntents[draft.intentId];
  assert.equal(record.state, 'OFFERED'); assert.equal(record.receipt, undefined);
});

test('deadline en vlag gelden ook na autorisatie bij bevestigen en lezen', () => {
  for (const action of ['accept', 'read']) for (const reason of ['expiry', 'flag']) {
    const f = fixture(), draft = f.prepare(), offered = f.offer(draft);
    if (action === 'read') f.accept(offered);
    const before = structuredClone(f.md); let calls = 0;
    f.control.authorize = () => {
      if (++calls === (action === 'read' ? 2 : 3)) {
        if (reason === 'expiry') f.control.time += create.TTL;
        else f.control.enabled = false;
      }
      return true;
    };
    const r = action === 'read' ? f.run('read', { intentId: draft.intentId }, receiver) : f.accept(offered);
    assert.equal(r.code, reason === 'expiry' ? 'continuity_expired' : 'continuity_disabled');
    assert.equal(r.checkpoint, undefined); assert.deepEqual(f.md, before);
  }
});

test('geautoriseerde status houdt de bon beschikbaar na verval en uitschakelen zonder payload', () => {
  const f = fixture(), draft = f.prepare(), accepted = f.accept(f.offer(draft));
  const ref = { intentId: draft.intentId };
  f.control.enabled = false; f.control.time += create.TTL;
  const status = f.run('status', ref, receiver);
  assert.equal(status.status, 'EXPIRED'); assert.equal(status.effectStatus, 'ACCEPTED');
  assert.deepEqual(status.receipt, accepted.receipt); assert.equal(status.checkpoint, undefined);
  assert.equal(f.run('read', ref, receiver).code, 'continuity_disabled');
  f.run('revoke', ref);
  const revoked = f.run('status', ref);
  assert.equal(revoked.status, 'REVOKED'); assert.deepEqual(revoked.receipt, accepted.receipt);
  f.control.authorize = () => false;
  assert.equal(f.run('status', ref).status, 403);
});

test('een bon op een nog onbevestigde intent maakt geen geldige toestand', () => {
  const f = fixture(), draft = f.prepare();
  const record = f.md.interface.continuityIntents[draft.intentId];
  record.receipt = { capability: 'workspace.continuity.accept', intentId: record.id,
    confirmationDigest: record.digest, epoch: 0, acceptedAt: new Date(f.control.time).toISOString(),
    effect: 'CHECKPOINT_AVAILABLE', appliedOnDevice: false };
  assert.equal(f.run('status', { intentId: record.id }).status, 503);
});

test('hersteloverzicht is sessiegebonden metadata, ook bij gesloten uitvoering en na verval', () => {
  const f = fixture(), draft = f.prepare(), before = structuredClone(f.md);
  assert.deepEqual(f.run('list', {}).items.map(x => x.intentId), [draft.intentId]);
  assert.deepEqual(f.run('list', {}, receiver).items, [], 'concept blijft bij de bron');
  assert.deepEqual(f.run('list', {}, { ...sender, sid: 'CCCCCCCCCCCC' }).items, []);
  assert.deepEqual(f.md, before, 'lezen schrijft geen status of audit');
  const offered = f.offer(draft); f.control.enabled = false;
  const visible = f.run('list', {}, receiver);
  assert.equal(visible.items[0].status, 'OFFERED');
  assert.doesNotMatch(JSON.stringify(visible), /"(?:checkpoint|composition|sourceReference|operationId)"\s*:/);
  assert.equal(f.run('list', { actorId: 1 }).status, 400);
  f.control.time += create.TTL;
  assert.equal(f.run('list', {}, receiver).items[0].status, 'EXPIRED');
  assert.equal(f.md.interface.continuityIntents[offered.intentId].state, 'OFFERED');
  f.run('revoke', { intentId: offered.intentId }, receiver);
  assert.equal(f.run('list', {}, receiver).items[0].status, 'REVOKED');
});

test('een hersteld bronconcept vraagt actuele review van dezelfde bevestigingsbetekenis', () => {
  const f = fixture(), draft = f.prepare(), ref = f.confirm(draft);
  const before = structuredClone(f.md);
  assert.deepEqual(f.run('review', ref).checkpoint, draft.checkpoint);
  assert.deepEqual(f.md, before);
  assert.equal(f.run('review', ref, receiver).status, 404);
  assert.equal(f.run('review', { ...ref, confirmationDigest: 'a'.repeat(64) }).status, 409);
  assert.equal(f.run('review', { ...ref, expectedVersion: 2 }).status, 409);
  f.control.enabled = false; assert.equal(f.run('review', ref).code, 'continuity_disabled');
  f.control.enabled = true; f.offer(draft);
  assert.equal(f.run('review', ref).code, 'continuity_wrong_step');
});

test('corrupt overzicht en verloren bevoegdheid leveren geen gedeeltelijke lijst op', () => {
  const f = fixture(); f.prepare();
  let calls = 0; f.control.authorize = () => ++calls < 3;
  assert.equal(f.run('list', {}).code, 'continuity_denied');
  f.control.authorize = () => true;
  f.md.interface.continuityIntents['a'.repeat(64)] = null;
  assert.equal(f.run('list', {}).status, 503);
});
