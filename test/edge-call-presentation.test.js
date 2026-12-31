'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../public/shared/edge/communication.js'), 'utf8');
function harness() {
  function el(tag = 'div') {
    const events = {}, classes = new Set();
    return {tag, children: [], dataset: {}, attrs: {}, hidden: false, className: '', textContent: '',
      classList: {add: k => classes.add(k)},
      setAttribute(k, v) { this.attrs[k] = v; },
      addEventListener(k, fn) { events[k] = fn; },
      click() { if (events.click) events.click(); },
      appendChild(child) {
        if (child.parentNode) child.parentNode.children.splice(child.parentNode.children.indexOf(child), 1);
        this.children.push(child); child.parentNode = this;
      }};
  }
  const root = el(), screen = el(), body = el('body'), legacyShell = el(), events = {}, calls = [], actions = [], controls = {};
  body.appendChild(legacyShell); legacyShell.appendChild(screen);
  ['ciJa','ciNee','csMute','csCam','csWeg'].forEach(id => { controls[id] = {click() { calls.push(id); }}; });
  let available = false, state = {kind: 'idle'};
  const w = {RTGSocial: {callState: () => state},
    CustomEvent: class { constructor(type, opts = {}) { this.type = type; this.detail = opts.detail; } },
    addEventListener(type, fn) { events[type] = fn; },
    dispatchEvent(e) { if (e.type === 'rtg-call-action') actions.push(e.detail.action); if (events[e.type]) events[e.type](e); }};
  const d = {documentElement: {hasAttribute: () => false}, body, querySelector: () => available ? root : null, getElementById: id => id === 'callScreen' ? screen : controls[id], createElement: el};
  vm.runInNewContext(source, {window: w, document: d});
  return {root, screen, body, legacyShell, calls, actions,
    ready() { available = true; w.dispatchEvent(new w.CustomEvent('rtg-edge-command-ready')); },
    state(value) { state = value; w.dispatchEvent(new w.CustomEvent('rtg-call-state', {detail: value})); }};
}
test('call-presentatie wacht op de Edge, toont events en bedient alleen bestaande ownerknoppen', () => {
  const h = harness();
  assert.equal(h.root.children.length, 0);
  h.ready(); h.ready();
  assert.equal(h.root.children.length, 1);
  assert.equal(h.screen.parentNode, h.body, 'het oorspronkelijke gesprek staat buiten de klik-doorlatende shell');
  assert.equal(h.legacyShell.children.length, 0);
  assert.equal(h.body.children.filter(node => node === h.screen).length, 1, 'geen tweede gesprekselement');
  const row = h.root.children[0], status = row.children[0], buttons = row.children[1].children;
  const [accept, decline, mute, camera, hangup, show] = buttons;
  assert.equal(row.hidden, true);
  h.state({kind: 'incoming', name: 'Een codenaam', video: true});
  assert.equal(row.hidden, false); assert.equal(accept.hidden, false);
  assert.match(status.textContent, /Een codenaam/);
  accept.click(); decline.click();
  h.state({kind: 'incoming', pending: true}); assert.equal(accept.disabled, true);
  h.state({kind: 'active', name: 'Een codenaam', video: false, duration: 'gaat over…', minimized: false});
  assert.equal(camera.hidden, true); assert.equal(show.hidden, true);
  mute.click(); hangup.click(); h.screen.children[0].click();
  h.state({kind: 'active', video: true, muted: true, cameraOff: true, minimized: true, duration: '0:12'});
  assert.equal(camera.hidden, false); assert.equal(mute.attrs['aria-pressed'], 'true');
  assert.equal(h.screen.children[0].hidden, true);
  camera.click(); show.click();
  assert.deepEqual(h.calls, ['ciJa','ciNee','csMute','csWeg','csCam']);
  assert.deepEqual(h.actions, ['minimize','show']);
  assert.deepEqual(row.children[1].children, buttons, 'tijd-updates vervangen geen gefocuste knoppen');
  h.state({kind: 'idle'}); assert.equal(row.hidden, true);
});
