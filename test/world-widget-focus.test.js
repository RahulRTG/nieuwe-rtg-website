'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs');
test('verversing onderbreekt geen actieve bediening; focusvrijgave leest opnieuw en destroy stopt vervolgwerk', async () => {
  let focused = false; const calls = [], rendered = [], rootEvents = {}, events = {};
  const root = { isConnected: true, dataset: {}, textContent: '', contains: () => focused,
    querySelector: () => null, appendChild() {},
    addEventListener: (key, fn) => { rootEvents[key] = fn; }, removeEventListener: key => { delete rootEvents[key]; } };
  const d = { documentElement: { lang: 'nl' }, addEventListener: (key, fn) => { events[key] = fn; }, removeEventListener: key => { delete events[key]; } };
  const w = { RTGDesktopUI: { el: () => ({}) }, RTGWidgetCopy: key => key, RTGWidgetData: { supports: () => true },
    RTGWidgetSurfaces: () => ({ copy: () => ({}), render: value => rendered.push(value), button: () => ({}) }), setInterval: () => 1, clearInterval() {}, addEventListener() {}, removeEventListener() {} };
  vm.runInNewContext(fs.readFileSync('public/shared/interface/world-widget-live.js', 'utf8'), { window: w, document: d, Intl, Date });
  const owner = w.RTGWidgetLive({ id: 'notities' }, root, { state: {}, run: () => new Promise(resolve => calls.push(resolve)) });
  const tick = () => new Promise(resolve => setImmediate(resolve));
  calls[0]({ widgetReadAt: Date.now() }); await tick(); assert.equal(rendered.length, 1);
  focused = true; events['rtg-widget-changed']({ detail: { id: 'notities' } }); assert.equal(calls.length, 1);
  focused = false; rootEvents.focusout(); await tick(); assert.equal(calls.length, 2);
  focused = true; calls[1]({ widgetReadAt: Date.now() }); await tick(); assert.equal(rendered.length, 1, 'laat antwoord mag actieve inhoud niet vervangen');
  focused = false; rootEvents.focusout(); await tick(); calls[2]({ widgetReadAt: Date.now() }); await tick(); assert.equal(rendered.length, 2);
  focused = true; events['rtg-widget-changed']({ detail: { id: 'notities' } }); focused = false; rootEvents.focusout(); owner.destroy();
  await tick(); assert.equal(calls.length, 3); assert.equal(rootEvents.focusout, undefined);
});
