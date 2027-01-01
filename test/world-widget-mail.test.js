'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs');
function fixture() {
  const requests = []; let current = true;
  const window = { addEventListener() {}, removeEventListener() {}, RTGModuleSDK: { define: (_, make) => make } };
  vm.runInNewContext(fs.readFileSync('public/shared/interface/world-widget-data.js', 'utf8'), { window, AbortController });
  const module = window.RTGWidgetData.definition()({ session: { unchanged: () => current },
    request: (url, body) => new Promise((resolve, reject) => requests.push({ url, body, resolve, reject })) });
  return { requests, module, change: () => { current = false; }, read: p => module.actions['desktop.widget.read'].run({ id: 'rtmail', ...p }) };
}
test('postvakpreview gebruikt uitsluitend de eigen begrensde leesroute en bundelt gelijktijdige lezingen', async () => {
  const f = fixture(), a = f.read({ adres: 'someone-else@rtmail', limit: 200, map: 'archief' }), b = f.read();
  assert.equal(a, b); assert.equal(f.requests.length, 1);
  assert.equal(f.requests[0].url, '/api/member/rtmail/vak');
  assert.deepEqual(JSON.parse(JSON.stringify(f.requests[0].body)), { map: 'in', limit: 3 });
  f.requests[0].resolve({ berichten: [{ id: 'message', gelezen: false }] });
  assert.equal((await a).berichten[0].gelezen, false); await b;
  await f.read(); assert.equal(f.requests.length, 1); f.module.destroy();
});
test('postvakpreview weigert broninjectie en late gegevens na accountwisseling', async () => {
  const f = fixture();
  await assert.rejects(f.read({ id: '/api/member/rtmail/lees' }), /unsupported-widget/);
  assert.equal(f.requests.length, 0);
  const pending = f.read(); f.change(); f.requests[0].resolve({ berichten: [{ onderwerp: 'Private' }] });
  await assert.rejects(pending, e => e.status === 401);
  await assert.rejects(f.read(), e => e.status === 401); assert.equal(f.requests.length, 1); f.module.destroy();
});
