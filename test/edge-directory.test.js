'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const D = require('../public/shared/interface/workspace-directory');
const box = { window: {} }; vm.runInNewContext(fs.readFileSync('public/shared/interface/workspace-world-catalog.js', 'utf8'), box);
const catalog = box.window.RTGWorkspaceWorldCatalog;
const guard = { authenticated: true, sameSession: true, contextCurrent: true };
test('Edge lists every allowed canonical function, including non-URL call/video apps', () => {
  const list = D.list({ catalog, guard, allow: () => true }).matches;
  const unique = new Set(catalog.flatMap(w => w.items.map(i => i.id)));
  assert.deepEqual(new Set(list.filter(i => i.kind === 'item').map(i => i.id)), unique);
  assert.ok(list.some(i => i.id === 'os:videobellen'));
  assert.ok(list.some(i => i.id === 'os:bellen'));
  const limited = D.list({ catalog, guard, allow: id => id === 'os:bellen' }).matches;
  assert.deepEqual(limited.map(i => i.id), ['os:bellen']);
});
test('Edge directory remains closed without actor, current session or permission filter', () => {
  for (const options of [{}, { catalog, guard }, { catalog, guard: { ...guard, sameSession: false }, allow: () => true }]) {
    assert.equal(D.list(options).status, 'closed'); assert.equal(D.list(options).matches.length, 0);
  }
});
