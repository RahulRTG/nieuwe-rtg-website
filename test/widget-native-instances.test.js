/* Native exemplaren delen een appcontract, nooit een uitvoerder of wachtende actie. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const projection = require('../public/shared/interface/workspace-assistant-manifest');
function setup(options = {}) {
  const w = { navigator: { onLine: true }, confirm: () => true };
  const c = vm.createContext({ window: w, document: { documentElement: { dataset: {} } }, console });
  for (const name of ['module-sdk', 'workspace-registries', 'workspace-state', 'workspace-policy', 'workspace-broker'])
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../public/shared/interface', name + '.js'), 'utf8'), c);
  const definition = w.RTGModuleSDK.define({ id: 'probe', name: 'Proef', multipleInstances: true,
    permissions: ['probe.read'], actions: ['probe.open'], assistant: { actions: [{ id: 'probe.open', kind: 'open' }] },
    events: { publishes: ['probe.changed'], subscribes: ['probe.changed'] } }, () => ({}));
  const defs = { 'widget-a': definition, 'widget-b': definition };
  const registries = w.RTGWorkspaceRegistries(); registries.registerManifest(definition.manifest);
  const owners = [], state = { allowed: true, same: true };
  const policy = w.RTGWorkspacePolicy({ permission: (p, owner) => { owners.push(owner); return state.allowed && owner === 'probe'; } });
  const broker = w.RTGWorkspaceBroker({ definition: id => defs[id], registries, policy,
    unchanged: () => state.same, ...options });
  return { w, definition, defs, registries, broker, owners, state, policy };
}
test('gelijke opdrachten dedupliceren alleen binnen het gekozen exemplaar', async () => {
  const { broker, registries, owners } = setup(), ends = {}, calls = [];
  for (const id of ['widget-a', 'widget-b']) broker.registerAction(id, 'probe.open', {
    permission: 'probe.read', run: () => { calls.push(id); return new Promise(resolve => { ends[id] = resolve; }); }
  });
  await assert.rejects(broker.run(null, 'probe.open', {}), /Kies een widgetexemplaar/);
  await assert.rejects(broker.run('widget-a', 'probe.open', {}, 'widget-b'), /mag .* niet aanroepen/);
  await assert.rejects(broker.run('onbekend', 'probe.open', {}, 'widget-a'), /niet beschikbaar/);
  const a = broker.run('widget-a', 'probe.open', {}), again = broker.run('widget-a', 'probe.open', {});
  const b = broker.run('widget-b', 'probe.open', {});
  assert.equal(a, again); assert.notEqual(a, b);
  await Promise.resolve(); assert.deepEqual(calls, ['widget-a', 'widget-b']);
  ends['widget-a']('A'); ends['widget-b']('B'); assert.deepEqual(await Promise.all([a, b]), ['A', 'B']);
  assert.ok(owners.every(x => x === 'probe'), 'rechten zijn apprechten, geen verzonnen exemplaarrechten');
  assert.deepEqual(Object.keys(registries.snapshot().modules), ['probe']);
  assert.equal(registries.get('action', 'probe.open').instances.length, 2);
});
test('sluiten, accountwisseling en ingetrokken rechten blokkeren een late bevestiging', async () => {
  for (const reason of ['destroy', 'session', 'rights']) {
    let confirm, runs = 0;
    const { broker, state } = setup({ confirm: () => new Promise(resolve => { confirm = resolve; }) });
    broker.registerAction('widget-a', 'probe.open', { permission: 'probe.read', confirm: 'Doorgaan?', run: () => ++runs });
    const pending = broker.run('widget-a', 'probe.open', {});
    if (reason === 'destroy') broker.destroy();
    if (reason === 'session') state.same = false;
    if (reason === 'rights') state.allowed = false;
    confirm(true); await assert.rejects(pending, /niet beschikbaar|geweigerd/); assert.equal(runs, 0);
  }
});
test('state, persistcallback en eventherkomst houden exemplaren uit elkaar', () => {
  const { w, definition, broker } = setup(), persisted = [], seen = [];
  const state = w.RTGWorkspaceState({ persist: (scope, id, value) => persisted.push({ id, value }) });
  for (const id of ['widget-a', 'widget-b']) state.registerModule(definition.manifest, null, 'session', id);
  state.module('widget-a').set({ step: 4 }); state.module('widget-b').set({ step: 2 });
  assert.equal(state.view('widget-a').module.step, 4); assert.equal(state.view('widget-b').module.step, 2);
  assert.deepEqual(persisted.map(x => x.id), ['widget-a', 'widget-b']);
  broker.subscribe('widget-b', 'probe.changed', event => seen.push(event), false);
  broker.publish('probe.changed', { id: 'bron-1' }, 'widget-a', false);
  assert.equal(seen[0].source, 'probe'); assert.equal(seen[0].instanceId, 'widget-a');
  assert.throws(() => broker.publish('probe.changed', {}, 'onbekend', false), /declareert/);
  broker.destroy(); assert.equal(broker.publish('probe.changed', {}, 'widget-a', false), false);
  assert.equal(seen.length, 1);
});
test('Rahul krijgt uitsluitend mogelijkheden van het actieve exemplaar met passende Edge-context', () => {
  const { registries, policy, broker } = setup();
  for (const id of ['widget-a', 'widget-b']) broker.registerAction(id, 'probe.open', { permission: 'probe.read', run: () => true });
  const edge = { op: Date.now(), velden: { context: { waarde: { bron: 'workspace.probe', instanceId: 'widget-a' } } },
    acties: [{ id: 'probe.open', staat: 'BESCHIKBAAR' }] };
  let active = 'widget-a';
  const reader = projection.create({ registries, policy, identity: { authenticated: () => true, sameSession: () => true },
    active: () => active, module: () => 'probe', surface: () => 'workspace', edge: () => edge });
  assert.equal(reader.read().instanceId, 'widget-a'); assert.equal(reader.read().actions.length, 1);
  active = 'widget-b'; assert.equal(reader.read().reason, 'context-mismatch');
  edge.velden.context.waarde.instanceId = 'widget-b'; assert.equal(reader.read().instanceId, 'widget-b');
  delete edge.velden.context.waarde.instanceId; assert.equal(reader.read().reason, 'context-mismatch');
});

test('afzonderlijk sluiten trekt bindings en late bevestiging in, zuster blijft werken', async () => {
  const confirmations = [], calls = [], events = [];
  const { broker, registries } = setup({ confirm: () => new Promise(resolve => confirmations.push(resolve)) });
  for (const id of ['widget-a', 'widget-b']) {
    broker.registerAction(id, 'probe.open', { confirm: 'Doorgaan?', run: () => { calls.push(id); return id; } });
    broker.subscribe(id, 'probe.changed', () => events.push(id));
  }
  const a = broker.run('widget-a', 'probe.open', {}), b = broker.run('widget-b', 'probe.open', {});
  broker.removeInstance('widget-a');
  confirmations[0](true); confirmations[1](true);
  await assert.rejects(a, /niet beschikbaar/); assert.equal(await b, 'widget-b');
  broker.publish('probe.changed', {}, 'widget-b');
  assert.deepEqual(calls, ['widget-b']); assert.deepEqual(events, ['widget-b']);
  assert.equal(broker.publish('probe.changed', {}, 'widget-a'), false);
  assert.throws(() => broker.subscribe('widget-a', 'probe.changed', () => {}), /Ongeldig/);
  assert.throws(() => broker.registerAction('widget-a', 'probe.open', { run() {} }), /declareert/);
  assert.deepEqual(Array.from(registries.get('action', 'probe.open').instances), ['widget-b']);
  broker.removeInstance('widget-b');
  assert.equal(registries.get('action', 'probe.open').registered, false);
  assert.ok(registries.get('module', 'probe'), 'het appcontract blijft bestaan');
});
test('een gesloten vrager kan een bevestigde opdracht aan een andere module niet starten', async () => {
  let confirm, runs = 0;
  const { broker, defs, w } = setup({ confirm: () => new Promise(resolve => { confirm = resolve; }) });
  defs.caller = w.RTGModuleSDK.define({ id: 'caller', name: 'Vrager', invokes: ['probe.open'] }, () => ({}));
  broker.registerAction('widget-b', 'probe.open', { confirm: 'Doorgaan?', run: () => ++runs });
  const pending = broker.run('caller', 'probe.open', {}, 'widget-b');
  broker.removeInstance('caller'); confirm(true);
  await assert.rejects(pending, /niet beschikbaar/); assert.equal(runs, 0);
});
test('sluiten draait een reeds gestarte domeinoperatie niet terug', async () => {
  let finish;
  const { broker } = setup();
  broker.registerAction('widget-a', 'probe.open', { run: () => new Promise(resolve => { finish = resolve; }) });
  const running = broker.run('widget-a', 'probe.open', {}); await Promise.resolve();
  broker.removeInstance('widget-a'); finish({ receipt: 'source-receipt' });
  assert.equal((await running).receipt, 'source-receipt');
  await assert.rejects(broker.run('widget-a', 'probe.open', {}), /niet beschikbaar/);
});
