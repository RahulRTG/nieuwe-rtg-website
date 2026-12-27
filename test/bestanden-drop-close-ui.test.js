'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { randomUUID } = require('node:crypto');
// Execute the actual close handler, with the browser's external boundaries stubbed.
const html = fs.readFileSync(path.join(__dirname, '../public/apps/mijn-relaties.html'), 'utf8');
const source = html.slice(html.indexOf('  async function sluit('), html.indexOf('  function kaartVoor('));
function surface(storage, api) {
  const messages = [], context = vm.createContext({ api, crypto: { randomUUID },
    sessionStorage: { getItem: k => storage.get(k), setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k) },
    zeg: s => messages.push(s), laad: () => {} });
  new vm.Script(source + '\nglobalThis.close = sluit;').runInContext(context);
  return { close: context.close, messages };
}
test('actual close handler preserves command across lost response and recreated page handler', async () => {
  const storage = new Map(), sent = [], button = { disabled: false };
  const first = surface(storage, async (route, body) => { sent.push(body.idem); throw Error('network'); });
  await first.close('drop-lid:bob', button);
  assert.equal(button.disabled, false); assert.equal(storage.size, 1);
  const restored = surface(storage, async (route, body) => {
    sent.push(body.idem); return { status: 200, body: { ok: true, gesloten: 1, mislukt: 0 } };
  });
  await restored.close('drop-lid:bob', button);
  assert.equal(sent[0], sent[1]); assert.equal(storage.size, 0);
});
test('401 and incomplete success response keep pending key and enable retry', async () => {
  for (const response of [{ status: 401, body: { error: 'session' } }, { status: 200, body: {} }]) {
    const storage = new Map(), button = { disabled: false };
    await surface(storage, async () => response).close('drop-lid:bob', button);
    assert.equal(storage.size, 1); assert.equal(button.disabled, false);
  }
});
