/* WERKRUIMTEHERSTEL: lokale compositie hoort bij de oorspronkelijke sessie.
   Een accountwissel, logout of destroy sluit late antwoorden en uitgestelde
   opslag; een nieuwere gebruikerskeuze overleeft een ouder antwoord. De echte
   clientmodule draait met bestuurbare netwerk- en timerdoubles. Geen bewijs
   voor fysieke browsers of serverautorisatie; conflicten gebruiken doubles. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createHash } = require('node:crypto');
const code = ['workspace-drop-schema.js', 'workspace-drop-receiver.js', 'workspace-continuity.js'].map(file =>
  fs.readFileSync(path.join(__dirname, '../public/shared/interface', file), 'utf8')).join('\n');
const KEY = 'rtg.interface.workspace.v2';
const tick = () => new Promise(resolve => setImmediate(resolve));
const clone = x => JSON.parse(JSON.stringify(x));
const layout = (active, updatedAt = '2026-01-01T00:00:00.000Z') => ({ order: ['work', 'travel'],
  hidden: [], active, density: 'compact', updatedAt, revision: 1 });

function setup() {
  const data = new Map([['rtg_member_token', 'session-a']]), timers = new Map(), listeners = new Map();
  const requests = [], changes = [], conflicts = []; let serial = 0;
  const window = { localStorage: { getItem: k => data.get(k) || null,
    setItem: (k,v) => data.set(k,v), removeItem: k => data.delete(k) },
    crypto: { subtle: { digest: async (algorithm, bytes) => createHash('sha256').update(bytes).digest() } },
    fetch: (url, options) => new Promise(resolve => requests.push({ url, options,
      answer: workspace => resolve({ ok: true, json: async () => ({ workspace }) }),
      fail: (status, body) => resolve({ ok: false, status, json: async () => body }) })),
    addEventListener: (name, fn) => listeners.set(name, fn), removeEventListener: name => listeners.delete(name) };
  vm.runInNewContext(code, { window, TextEncoder, Uint8Array, setTimeout: fn => { timers.set(++serial, fn); return serial; },
    clearTimeout: id => timers.delete(id) });
  function make() {
    const instance = window.RTGWorkspaceContinuity({ onChange: x => changes.push(clone(x)),
      onConflict: x => conflicts.push(clone(x)) });
    instance.load(['work', 'travel']); return instance;
  }
  return { data, requests, changes, conflicts, listeners, make, window,
    runTimers() { for (const [id, fn] of [...timers]) { timers.delete(id); fn(); } } };
}

async function synced(x, store) {
  const promise = store.sync(); await tick();
  x.requests.at(-1).answer(layout('work')); await promise;
}

test('een indeling herstelt alleen bij dezelfde sessie en bewaart geen credential of brondata', async () => {
  const x = setup(), a = x.make(); await synced(x, a);
  a.save({ ...layout('travel'), token: 'secret', note: 'private' }, true);
  const raw = x.data.get(KEY), box = JSON.parse(raw);
  assert.match(box.owner, /^[a-f0-9]{64}$/);
  assert.doesNotMatch(raw, /session-a|secret|private/);
  a.destroy(); const same = x.make(); await tick();
  assert.equal(same.current().active, 'travel'); same.destroy();
  x.data.set('rtg_member_token', 'session-b'); const b = x.make(); await tick();
  assert.equal(b.current().active, null);
  assert.equal(b.current().updatedAt, null);
});

test('een uitgestelde opslag van A wordt nooit met het token van B verzonden', async () => {
  const x = setup(), store = x.make(); await synced(x, store);
  store.save(layout('travel'));
  x.data.set('rtg_member_token', 'session-b'); x.runTimers(); await tick();
  assert.equal(x.requests.length, 1, 'alleen de eerdere leesaanvraag mag bestaan');
  assert.equal(store.current().active, null);
});

test('een laat leesantwoord na uitloggen wordt niet toegepast of lokaal bewaard', async () => {
  const x = setup(), store = x.make(), p = store.sync(); await tick();
  const before = x.changes.length;
  x.data.delete('rtg_member_token'); x.requests[0].answer(layout('travel'));
  const result = await p;
  assert.equal(result.active, null);
  assert.equal(x.changes.length, before);
  assert.equal(x.data.has(KEY), false);
});

test('een ouder opslagantwoord overschrijft geen nieuwere gebruikerskeuze', async () => {
  const x = setup(), store = x.make(); await synced(x, store);
  store.save(layout('travel')); x.runTimers();
  store.save(layout('work'));
  x.requests[1].answer({ ...layout('travel', '2030-01-01T00:00:00.000Z'), revision: 2 }); await tick();
  assert.equal(store.current().active, 'work');
  assert.equal(JSON.parse(x.data.get(KEY)).workspace.active, 'work');
});

test('opslag is geserialiseerd en elke volgende keuze gebruikt de ontvangen serverrevisie', async () => {
  const x = setup(), store = x.make(); await synced(x, store);
  store.save({ ...layout('travel'), revision: 900 }); x.runTimers();
  assert.equal(JSON.parse(x.requests[1].options.body).expectedRevision, 1);
  store.save(layout('work')); x.runTimers();
  assert.equal(x.requests.length, 2, 'geen parallelle write met dezelfde basis');
  x.requests[1].answer({ ...layout('travel'), revision: 2 }); await tick(); x.runTimers();
  const next = JSON.parse(x.requests[2].options.body);
  assert.equal(next.expectedRevision, 2); assert.equal(next.workspace.active, 'work');
});

test('409 bewaart beide indelingen en vereist een keuze, ook bij een volgend conflict', async () => {
  const x = setup(), store = x.make(); await synced(x, store);
  store.save(layout('travel')); x.runTimers();
  x.requests[1].fail(409, { currentWorkspace: { ...layout('work'), revision: 2 } }); await tick();
  assert.equal(x.conflicts.at(-1).local.active, 'travel');
  assert.equal(x.conflicts.at(-1).server.revision, 2);
  store.save({ ...layout('travel'), density: 'comfortable' }); x.runTimers();
  assert.equal(x.requests.length, 2);
  assert.equal(store.resolve('invalid'), false);
  assert.equal(store.resolve('local'), true); x.runTimers();
  assert.equal(JSON.parse(x.requests[2].options.body).expectedRevision, 2);
  x.requests[2].fail(409, { currentWorkspace: { ...layout('work'), revision: 3 } }); await tick();
  assert.equal(x.conflicts.at(-1).server.revision, 3);
  assert.equal(store.resolve('server'), true); x.runTimers();
  assert.equal(x.requests.length, 3, 'server kiezen veroorzaakt geen write');
  assert.equal(store.current().active, 'work'); assert.equal(store.current().revision, 3);
  assert.equal(x.conflicts.at(-1), null);
});

test('een oude lokale keuze wint niet met een nieuwere clientklok van een gewijzigde serverversie', async () => {
  const x = setup(), first = x.make(); await synced(x, first);
  first.save(layout('travel', '2099-01-01T00:00:00.000Z'), true); first.destroy();
  const cached = JSON.parse(x.data.get(KEY)); cached.workspace.updatedAt = '2099-01-01T00:00:00.000Z';
  x.data.set(KEY, JSON.stringify(cached));
  const store = x.make(), promise = store.sync(); await tick();
  x.requests.at(-1).answer({ ...layout('work'), revision: 2 }); await promise; x.runTimers();
  assert.equal(x.requests.length, 2);
  assert.equal(x.conflicts.at(-1).local.active, 'travel');
  assert.equal(x.conflicts.at(-1).server.revision, 2);
  x.data.set('rtg_member_token', 'session-b');
  assert.equal(store.resolve('local'), false); x.runTimers();
  assert.equal(x.requests.length, 2); assert.equal(x.conflicts.at(-1), null);
});

test('ontbrekende serverrevisie sluit schrijven en onzeker succes wordt eerst teruggelezen', async () => {
  const x = setup(), store = x.make(); const start = store.sync(); await tick();
  x.requests[0].answer({ ...layout('work'), revision: undefined }); await start;
  store.save(layout('travel')); x.runTimers(); assert.equal(x.requests.length, 1);
  const p = store.sync(); await tick(); x.requests[1].answer({ ...layout(null), updatedAt: null, revision: 0 }); await p;
  x.runTimers(); x.requests[2].fail(503, {}); await tick();
  store.save(layout('travel')); x.runTimers(); assert.equal(x.requests.length, 3);
  const read = store.sync(); await tick();
  x.requests[3].answer({ ...layout('travel'), revision: 1 }); await read; x.runTimers();
  assert.equal(x.requests.length, 4, 'het teruggelezen effect niet opnieuw schrijven');
  assert.equal(store.current().revision, 1);
});

test('revisie nul is geen toestemming om legacydata of teruggezette serverdata te overschrijven', async () => {
  for (const known of [false, true]) {
    const x = setup(), store = x.make();
    if (known) await synced(x, store);
    store.save(layout('travel'), true);
    const read = store.sync(); await tick();
    x.requests.at(-1).answer({ ...layout('work'), revision: 0, updatedAt: known ? null : layout('work').updatedAt });
    await read; const count = x.requests.length; x.runTimers();
    assert.equal(x.requests.length, count);
    assert.equal(x.conflicts.at(-1).server.revision, 0);
  }
});

test('de lokale keuze tijdens een lopende herstelvraag blijft bewaard', async () => {
  const x = setup(), store = x.make(), p = store.sync(); await tick();
  store.save(layout('travel'));
  x.requests[0].answer(layout('work', '2030-01-01T00:00:00.000Z')); await p;
  assert.equal(store.current().active, 'travel');
});

test('opnieuw lezen pauzeert writes en lokaal-only blijft lokaal tijdens een eerdere write', async () => {
  const x = setup(), store = x.make(); await synced(x, store);
  const read = store.sync(); await tick();
  store.save(layout('travel')); x.runTimers();
  assert.equal(x.requests.length, 2, 'geen write tijdens refresh');
  x.requests[1].answer(layout('work')); await read; x.runTimers();
  assert.equal(x.requests.length, 3);
  store.save(layout('work'), true);
  x.requests[2].answer({ ...layout('travel'), revision: 2 }); await tick(); x.runTimers();
  assert.equal(x.requests.length, 3, 'de nieuwere alleen-lokale keuze blijft lokaal');
  assert.equal(store.current().active, 'work');
});

test('ongebonden legacydata wordt niet geadopteerd en destroy sluit lopende antwoorden', async () => {
  const x = setup(); x.data.set(KEY, JSON.stringify(layout('travel')));
  x.data.set('rtg.interface.second-screen.v1', JSON.stringify(layout('travel')));
  const store = x.make(); await tick();
  assert.equal(store.current().active, null);
  assert.equal(x.data.has('rtg.interface.second-screen.v1'), false);
  const p = store.sync(); await tick(); const before = x.changes.length;
  store.destroy(); x.requests[0].answer(layout('travel')); await p;
  assert.equal(x.changes.length, before);
  assert.equal(x.listeners.size, 0);
});

test('bewust ontvangen gebruikt de lokale eigenaar zonder een serverwrite of stille projectie', async () => {
  const x = setup(), store = x.make(); await synced(x, store);
  const cp = { schemaVersion: 1, routeId: 'workspace.default', sourceRevision: 3,
    composition: { order: ['work', 'travel'], hidden: [], active: 'travel', density: 'compact' } };
  const runtime = { ids: () => ['work', 'travel'], manifests: () => [{ id: 'work', pinned: true }, { id: 'travel' }] };
  const receiver = x.window.RTGWorkspaceDropReceiver({ store, runtime }), baseline = JSON.stringify(receiver.snapshot());
  assert.equal(receiver.apply({ ...cp, composition: { ...cp.composition, hidden: ['work'] } }, baseline), false);
  assert.equal(receiver.apply({ ...cp, composition: { ...cp.composition, order: ['travel', 'work'] } }, baseline), false);
  assert.equal(receiver.apply({ ...cp, composition: { ...cp.composition, order: ['work', 'unknown'] } }, baseline), false);
  assert.equal(receiver.apply(cp, baseline), true);
  assert.equal(store.current().active, 'travel'); assert.equal(store.current().revision, 3);
  x.runTimers(); await tick(); assert.equal(x.requests.length, 1, 'ontvangst schrijft niet naar de accountbron');
  assert.equal(receiver.apply(cp, baseline), false, 'de oude lokale bevestiging is verbruikt');
  const local = JSON.parse(x.data.get(KEY)); assert.equal(local.workspace.revision, 3);
  assert.equal(local.workspace.active, 'travel');
  assert.equal(JSON.stringify(local).includes('checkpoint'), false);
});

test('ontvangst weigert een lopende opslag, lokale wijziging of verloren modulebevoegdheid', async () => {
  const x = setup(), store = x.make(); await synced(x, store);
  const cp = { schemaVersion: 1, routeId: 'workspace.default', sourceRevision: 1,
    composition: { order: ['work', 'travel'], hidden: [], active: 'travel', density: 'compact' } };
  let ids = ['work', 'travel'];
  const receiver = x.window.RTGWorkspaceDropReceiver({ store, runtime: { ids: () => ids, manifests: () => [] } });
  const before = JSON.stringify(receiver.snapshot());
  store.save(layout('travel')); assert.equal(receiver.apply(cp, before), false);
  x.runTimers(); await tick(); assert.equal(receiver.apply(cp, JSON.stringify(receiver.snapshot())), false);
  x.requests.at(-1).answer({ ...layout('travel'), revision: 2 }); await tick();
  assert.equal(receiver.apply({ ...cp, sourceRevision: 2 }, JSON.stringify(receiver.snapshot())), true,
    'een afgehandelde timer mag ontvangst niet blijvend blokkeren');
  ids = ['work']; assert.equal(receiver.apply(cp, JSON.stringify(receiver.snapshot())), false);
});


test('ontvangst gebruikt actuele runtimebevoegdheid na een beperkte eerste synchronisatie', async () => {
  const x = setup(), store = x.make();
  const first = store.sync(['work']); await tick(); x.requests.at(-1).answer(layout('work')); await first;
  assert.deepEqual(clone(store.current().order), ['work']);
  let available = ['work'];
  const receiver = x.window.RTGWorkspaceDropReceiver({ store, runtime: {
    ids: () => available, manifests: () => [{ id: 'work', pinned: true }, { id: 'travel' }]
  } });
  const cp = { schemaVersion: 1, routeId: 'workspace.default', sourceRevision: 1,
    composition: { order: ['work', 'travel'], hidden: [], active: 'travel', density: 'compact' } };
  const before = JSON.stringify(receiver.snapshot());
  assert.equal(receiver.apply(cp, before), false, 'een nog niet vrijgegeven module blijft gesloten');
  available = ['work', 'travel'];
  assert.equal(receiver.apply(cp, before), true, 'actueel vrijgegeven modules worden niet door de oude projectie afgewezen');
  assert.deepEqual(clone(store.current().order), ['work', 'travel']);
  assert.equal(store.current().active, 'travel');
  x.runTimers(); await tick(); assert.equal(x.requests.length, 1, 'ontvangst maakt geen bronmutatie');
  available = ['work'];
  assert.equal(receiver.apply(cp, JSON.stringify(receiver.snapshot())), false, 'latere intrekking wint nog steeds');
});
