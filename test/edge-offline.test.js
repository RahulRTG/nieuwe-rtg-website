'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const vm = require('node:vm');
const { vingerafdruk } = require('../scripts/lib/swvingerafdruk');
const root = path.join(__dirname, '..', 'public');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'ds/edge.assets.json')));

test('DS Edge manifest includes every local CSS import needed offline', () => {
  assert.ok(manifest.assets.includes('/ds/edge-command.css'));
  for (const asset of manifest.assets) {
    const css = fs.readFileSync(path.join(root, asset), 'utf8');
    for (const match of css.matchAll(/@import\s+(?:url\()?['"]([^'"]+)['"]/g)) {
      const dependency = path.posix.resolve(path.posix.dirname(asset), match[1]);
      assert.ok(manifest.assets.includes(dependency), 'missing ' + dependency);
    }
  }
});

test('changing a manifested stylesheet invalidates the worker fingerprint', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-edge-assets-'));
  try {
    fs.mkdirSync(path.join(dir, 'ds'));
    fs.writeFileSync(path.join(dir, 'ds/edge.assets.json'), JSON.stringify({ assets: ['/ds/edge.css'] }));
    fs.writeFileSync(path.join(dir, 'ds/edge.css'), 'first');
    const before = vingerafdruk('worker', ['/ds/edge.assets.json'], dir);
    fs.writeFileSync(path.join(dir, 'ds/edge.css'), 'second');
    assert.notEqual(vingerafdruk('worker', ['/ds/edge.assets.json'], dir), before);
    fs.writeFileSync(path.join(dir, 'ds/edge.assets.json'), JSON.stringify({ assets: ['/ds/../secret'] }));
    assert.throws(() => vingerafdruk('worker', ['/ds/edge.assets.json'], dir), /Ongeldig DS assetpad/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('worker installation precaches the actual DS assets together with its shell', async () => {
  const listeners = {}, stored = [];
  const context = { URL, Request, Response, importScripts() {},
    self: { RTGPassAssets() {}, skipWaiting() {}, addEventListener: (type, fn) => { listeners[type] = fn; } },
    fetch: async url => { assert.equal(url, '/ds/edge.assets.json'); return Response.json(manifest); },
    caches: { open: async () => ({ addAll: async assets => { stored.push(...assets); } }) }
  };
  context.importScripts = (...urls) => urls.filter(url => url === '/shared/sw-edge-assets.js')
    .forEach(url => vm.runInNewContext(fs.readFileSync(path.join(root, url), 'utf8'), context));
  vm.runInNewContext(fs.readFileSync(path.join(root, 'sw.js'), 'utf8'), context);
  let installed; listeners.install({ waitUntil: promise => { installed = promise; } }); await installed;
  for (const asset of manifest.assets) assert.ok(stored.includes(asset), asset);
  /* cache.addAll weigert een lijst met een dubbel adres in haar geheel: dan
     installeert de worker niet en is er niets offline, zonder zichtbare fout. */
  assert.deepEqual(stored.filter((p, i) => stored.indexOf(p) !== i), [], 'een adres staat dubbel in de offline-lijst');
  assert.ok(stored.includes('/shared/edge/command-center.js'));
  assert.ok(stored.includes('/images/brand/edge-painted-20261114/texture.jpg'));
});
