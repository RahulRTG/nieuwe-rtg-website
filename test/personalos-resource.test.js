'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { maak } = require('../server/kern/personalos/engine');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const worlds = ['livingos', 'travelos', 'workos', 'foundationos'];
function args() {
  return { catalog: [
    { id: 'leven', world: 'livingos', name: 'Leven', url: '/leven' },
    { id: 'onderneming', world: 'workos', name: 'Onderneming', url: '/onderneming' },
    { id: 'werkos', world: 'workos', name: 'Werk', url: '/werk' },
    { id: 'reizen', world: 'travelos', name: 'Reizen', url: '/reizen' },
    { id: 'connect', world: 'foundationos', name: 'Connect', url: '/connect' }
  ], preferences: { goals: ['ondernemen'], pinnedCapabilities: [], hiddenSuggestions: [],
    worldOrder: [...worlds], worldOrderMode: 'auto', layout: 'balanced', revision: 1 },
  contextRef: 'zaak:a', subjectRef: 'lid:a', authorityRevision: '1', catalogVersion: '1',
  now: () => 'vast', hash: () => 'test' };
}
const ids = result => result.worlds.map(w => [w.id, w.capabilities.map(c => c.id)]);

test('gegroepeerde compositie behoudt doel, pins, verborgen suggesties en stabiele volgorde', () => {
  const a = args();
  assert.deepEqual(ids(maak(a)), [['workos', ['onderneming', 'werkos']], ['livingos', ['leven']],
    ['travelos', ['reizen']], ['foundationos', ['connect']]]);
  a.preferences.pinnedCapabilities = ['reizen'];
  a.preferences.hiddenSuggestions = ['onderneming'];
  assert.deepEqual(ids(maak(a)), [['travelos', ['reizen']], ['workos', ['werkos']],
    ['livingos', ['leven']], ['foundationos', ['connect']]]);
  a.preferences.worldOrderMode = 'manual';
  assert.deepEqual(maak(a).worlds.map(w => w.id), worlds);
});

test('intrekking en contextwisseling hergebruiken geen eerdere persoonlijke compositie', () => {
  const a = args(), origineel = JSON.stringify(a);
  maak(a);
  assert.equal(JSON.stringify(a), origineel);
  a.catalog = a.catalog.filter(c => c.id !== 'onderneming' && c.id !== 'werkos');
  a.contextRef = 'zaak:b'; a.subjectRef = 'lid:b'; a.authorityRevision = '2';
  const r = maak(a);
  assert.equal(r.contextRef, 'zaak:b');
  assert.equal(r.subjectRef, 'lid:b');
  assert.ok(!r.worlds.some(w => w.id === 'workos'));
  a.catalog = [];
  assert.deepEqual(maak(a).worlds, []);
});

test('resourcebenchmark benoemt noemer, runtime en grens bij synthetische groei', () => {
  const r = spawnSync(process.execPath, ['scripts/personalos-benchmark.js', '1000.5', '160'],
    { cwd: path.join(__dirname, '..'), encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const x = JSON.parse(r.stdout);
  assert.equal(x.rounds, 1000);
  assert.equal(x.successfulActions, x.rounds);
  assert.equal(x.catalogSize, 160);
  assert.equal(x.syntheticExpansion, true);
  assert.equal(x.runtime.node, process.version);
  assert.match(x.engineSha256, /^[a-f0-9]{64}$/);
  assert.ok(Number.isFinite(x.cpuUsPerSuccessfulAction));
  assert.ok(x.unmeasured.includes('energy'));
});
