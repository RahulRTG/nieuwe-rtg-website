'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {deferred} = require('./lib/call-owner');
const html = fs.readFileSync(path.join(__dirname, '../public/apps/comm.html'), 'utf8');
const source = html.slice(html.indexOf('  var GEEN_ANTWOORD ='), html.indexOf('  function tekenGesprek()')) +
  html.slice(html.indexOf('  var conceptTimer ='), html.indexOf("  $('#invoerrij').addEventListener('submit'"));
function harness() {
  const nodes = {}, requests = [], pending = {}, timers = [], rendered = [];
  const node = id => nodes[id] || (nodes[id] = {value: '', hidden: false, focus() {}, addEventListener(type, fn) { this[type] = fn; }});
  const context = {window: {}, $: node, veld: node('#veld'), staat: {}, document: {body: {setAttribute() {}}},
    api(url, body) {
      requests.push({url, body});
      if (url === '/api/comm/gesprek') return (pending[body.id] ||= deferred()).promise;
      return Promise.resolve({});
    },
    setTimeout(fn) { timers.push(fn); return timers.length; }, clearTimeout() {},
    tekenGesprek() { rendered.push(context.staat.gesprek.id); }, vulAppMenu() {}, laadInbox() {}, esc: x => x};
  vm.runInNewContext(source, context);
  return {context, node, requests, pending, timers, rendered};
}
test('een oude gespreksreactie kan het nieuw geopende gesprek en diens concept niet vervangen', async () => {
  const h = harness();
  h.context.open({id: 'a', concept: 'concept a'});
  h.context.open({id: 'b', concept: 'concept b'});
  h.node('#veld').value = 'nieuw geschreven in b';
  h.pending.b.resolve({gesprek: {id: 'b'}});
  await new Promise(resolve => setImmediate(resolve));
  h.pending.a.resolve({gesprek: {id: 'a'}});
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.context.staat.gesprek.id, 'b');
  assert.equal(h.node('#veld').value, 'nieuw geschreven in b');
  assert.deepEqual(h.rendered, ['b']);
  assert.deepEqual(h.requests.filter(r => r.url === '/api/comm/lees').map(r => r.body.id), ['b']);
});
test('uitgesteld concept bewaren blijft bij de tekst en het gesprek van de invoer', () => {
  const h = harness();
  h.context.staat.open = 'a'; h.node('#veld').value = 'concept voor a';
  h.node('#veld').input();
  h.context.staat.open = 'b'; h.node('#veld').value = 'tekst voor b';
  h.timers[0]();
  assert.equal(h.requests[0].body.id, 'a');
  assert.equal(h.requests[0].body.tekst, 'concept voor a');
});
