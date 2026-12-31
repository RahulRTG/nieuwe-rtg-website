'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs');
const auditOwner = require('../server/kern/workspace-audit');
function fixture(run, confirm) {
  const audit = [], events = [], w = { RTGModuleSDK: { isEvent: () => true }, confirm: () => true };
  vm.runInNewContext(fs.readFileSync('public/shared/interface/workspace-broker.js', 'utf8'), { window: w });
  const def = { manifest: { actions: ['notes.change'], invokes: [], events: { publishes: [], subscribes: [] } } };
  const broker = w.RTGWorkspaceBroker({ definition: () => def, confirm,
    audit: row => audit.push(row), observe: e => events.push(e),
    policy: { decide: () => ({ allowed: true, auditRequired: true, confirmationRequired: !!confirm }) } });
  broker.registerAction('notes', 'notes.change', { audit: true, confirm: confirm ? 'Bewaren?' : null, run });
  return { broker, audit, events, run: () => broker.run('notes', 'notes.change', {}) };
}
for (const result of [{ ok: false }, { ok: false, cancelled: true }, { error: 'afgewezen' }, { ok: false, outcome: 'unknown' }]) test('negatieve eigenaaruitkomst publiceert geen voltooiing: ' + JSON.stringify(result), async () => {
  const f = fixture(() => result); assert.deepEqual(await f.run(), result);
  assert.deepEqual(f.audit.map(x => x.phase), ['requested', result.cancelled ? 'cancelled' : result.outcome === 'unknown' ? 'unknown' : 'failed']);
  assert.equal(f.events.length, 0);
});
test('onbekende uitkomst wordt hetzelfde benoemd door broker en bestaande auditowner', async () => {
  const f = fixture(() => Promise.reject(Object.assign(new Error('verbinding weg'), { outcome: 'unknown' })));
  await assert.rejects(f.run(), /verbinding weg/); assert.deepEqual(f.audit.map(x => x.phase), ['requested', 'unknown']);
  const md = {};
  for (const row of f.audit) assert.equal(auditOwner.noteer(md, { ...row, detail: { secret: 'niet bewaren' } }, 'eigenaar', 'nu').ok, true);
  assert.equal(auditOwner.lees(md)[0].phase, 'unknown'); assert.equal(auditOwner.lees(md)[0].detail, undefined); assert.equal(f.events.length, 0);
});
test('annuleren voert niets uit en wordt geen succesmelding', async () => {
  let calls = 0; const f = fixture(() => { calls++; }, () => false);
  assert.equal((await f.run()).cancelled, true); assert.equal(calls, 0);
  assert.deepEqual(f.audit.map(x => x.phase), ['cancelled']); assert.equal(f.events.length, 0);
});
test('sluiten tijdens bevestiging start geen oude opdracht', async () => {
  let confirm, calls = 0; const f = fixture(() => { calls++; }, () => new Promise(resolve => { confirm = resolve; }));
  const p = f.run(); f.broker.destroy(); confirm(true);
  await assert.rejects(p, /gesloten/); assert.equal(calls, 0); assert.equal(f.events.length, 0);
});
test('late uitvoering na sluiten krijgt geen voltooiing in nieuwe context', async () => {
  let done; const f = fixture(() => new Promise(resolve => { done = resolve; })), p = f.run();
  await new Promise(resolve => setImmediate(resolve)); f.broker.destroy(); done({ ok: true });
  await assert.rejects(p, e => e.outcome === 'unknown'); assert.equal(f.events.length, 0);
});
