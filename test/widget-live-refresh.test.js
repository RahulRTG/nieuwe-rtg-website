/* Begrensd verversen behoudt invoer, pauzeert onzichtbaar en stopt bij
   ingetrokken toegang. Late antwoorden overleven vernietiging niet. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
function fixture() {
  const document = Object.assign(new EventTarget(), { hidden: false, documentElement: { lang: 'nl' }, activeElement: null });
  const window = new EventTarget(), timers = new Map(), requests = [], rendered = [];
  const root = { isConnected: true, dataset: {}, focused: false, contains() { return this.focused; },
    getClientRects: () => [1], appendChild() {}, classList: { add() {} } };
  window.RTGDesktopUI = { el: () => ({}) }; window.RTGWidgetCopy = k => k;
  window.RTGWidgetData = { supports: () => true };
  window.RTGWidgetSurfaces = () => ({ copy: () => ({}), button: () => ({}), open: () => ({}), render: j => rendered.push(j) });
  let serial = 0;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../public/shared/interface/world-widget-live.js'), 'utf8'), {
    window, document, Date, Intl,
    setTimeout: fn => { timers.set(++serial, fn); return serial; }, clearTimeout: id => timers.delete(id)
  });
  const instance = window.RTGWidgetLive({ id: 'notities' }, root, { state: {},
    run: (_, payload) => new Promise((resolve, reject) => requests.push({ payload, resolve, reject })) });
  function tick() { const [id, fn] = timers.entries().next().value; timers.delete(id); fn(); }
  function visibility(hidden) { document.hidden = hidden; document.dispatchEvent(new Event('visibilitychange')); }
  return { window, instance, requests, rendered, timers, root, tick, visibility, document };
}
const flush = () => new Promise(resolve => setImmediate(resolve));
const data = { widgetReadAt: 1800000000000 };
test('zichtbare widgets verversen; verborgen tabbladen, actieve invoer en vernietigde widgets niet', async () => {
  const f = fixture(); f.requests[0].resolve(data); await flush();
  assert.equal(f.rendered.length, 1); assert.equal(f.timers.size, 1);
  f.visibility(true); assert.equal(f.timers.size, 0);
  f.visibility(false); assert.equal(f.requests.length, 2);
  assert.equal(f.root.dataset.state, 'ready', 'achtergrondcontrole wist het bestaande overzicht niet');
  f.root.focused = true; f.requests[1].resolve(data); await flush();
  assert.equal(f.rendered.length, 1, 'invoer tijdens een aanvraag behoudt zijn focus');
  f.tick(); assert.equal(f.requests.length, 2);
  f.root.focused = false; f.tick(); assert.equal(f.requests.length, 3);
  f.instance.destroy(); f.requests[2].resolve(data); await flush();
  assert.equal(f.rendered.length, 1); assert.equal(f.timers.size, 0);
  f.visibility(false); assert.equal(f.requests.length, 3);
});
test('verlies van toegang stopt automatisch verversen en verwijdert de oude successtatus', async () => {
  const f = fixture(); f.requests[0].resolve(data); await flush(); f.tick();
  const e = new Error('denied'); e.status = 403; f.requests[1].reject(e); await flush();
  assert.equal(f.root.dataset.state, 'locked'); assert.equal(f.timers.size, 0);
  f.visibility(false); assert.equal(f.requests.length, 2); f.instance.destroy();
});
test('een opengeklapt lijstje handelingen blijft staan tijdens het verversen', async () => {
  const f = fixture(); let lijst = null;
  f.window.RTGIdentityRuntime = () => ({ authenticated: () => true });
  f.window.RTGDesktopUI.el = (tag) => { const x = { dataset: {}, appendChild() {} }; if (tag === 'details') lijst = x; return x; };
  f.window.RTGRahulBrengen = { vanScherm: () => Promise.resolve([{ id: 'notities.nieuw', label: 'Nieuw' }]) };
  f.requests[0].resolve(data); await flush(); await flush();
  assert.ok(lijst, 'de handelingen van de app staan bij de widget');
  lijst.open = true; f.tick(); assert.equal(f.requests.length, 1, 'open: niet onder de vinger vandaan verversen');
  lijst.open = false; f.tick(); assert.equal(f.requests.length, 2); f.instance.destroy();
});
