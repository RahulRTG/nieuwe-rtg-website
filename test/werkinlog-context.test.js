'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');
function omgeving() {
  const elementen = {}, opslag = new Map(), wacht = [];
  let starts = 0;
  const document = { getElementById: id => elementen[id] ||= { value: '', hidden: false, textContent: '',
    options: [{value:'projecten',textContent:'Projecten'}], attributes: {},
    classList: { add() {}, remove() {}, toggle() {} }, setAttribute(k,v) { this.attributes[k]=v; },
    addEventListener(soort, fn) { this[soort] = fn; } }, querySelectorAll: () => [] };
  const window = { RTGWerkStart: { laad: () => { ++starts; } }, RTGWerkModules: { laad() {} } };
  const context = vm.createContext({ window, document, location: { search: '', hash: '' }, URLSearchParams,
    localStorage: { getItem: k => opslag.get(k) || null, setItem: (k, v) => opslag.set(k, v), removeItem: k => opslag.delete(k) },
    setTimeout: () => 1, clearTimeout() {},
    fetch: () => new Promise((resolve, reject) => wacht.push({ resolve: (status, body) => resolve({ status, json: async () => body }), reject })) });
  for (const naam of ['kern', 'navigatie', 'app']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../public/apps/werk/' + naam + '.js'), 'utf8'), context);
  return { K: window.RTGWerk, elementen, wacht, starts: () => starts,
    login(code) { document.getElementById('iWerkruimte').value = code; document.getElementById('iToken').value = code; elementen.inlogGa.click(); } };
}
const klaar = () => new Promise(resolve => setImmediate(resolve));
for (const status of [200, 403]) test('oud inlogantwoord ' + status + ' verandert de nieuwe sessie niet', async () => {
  const s = omgeving(); await klaar(); s.login('WALFA'); const oud = s.wacht.shift();
  s.login('WBRAVO'); s.wacht.shift().resolve(200, { ok: true }); await klaar();
  oud.resolve(status, status === 200 ? { ok: true } : { error: 'Oude sleutel ongeldig' }); await klaar();
  assert.equal(s.K.sessie().werkruimte, 'WBRAVO'); assert.equal(s.starts(), 1);
  assert.equal(s.elementen.wkDagTab.attributes['aria-pressed'], 'true');
  assert.equal(s.elementen.tabStart.attributes['aria-selected'], 'true');
  assert.doesNotMatch(s.elementen.melding?.textContent || '', /Oude sleutel/);
});
test('een actuele weigering blijft zichtbaar, een leeg antwoord opent niets', async () => {
  for (const [status, body] of [[403, { error: 'Verkeerd token' }], [502, {}], [200, {}]]) {
    const s = omgeving(); await klaar(); s.login('WALFA'); s.wacht.shift().resolve(status, body); await klaar();
    assert.equal(s.K.sessie(), null); assert.equal(s.starts(), 0);
    assert.equal(s.elementen.inhoud.hidden, true);
    assert.match(s.elementen.melding.textContent, /Verkeerd token|niet worden gecontroleerd/);
  }
});
test('netwerkfout wist alleen de eigen poging; uitloggen maakt een laat succes ongeldig', async () => {
  const s = omgeving(); await klaar(); s.login('WALFA'); const oud = s.wacht.shift();
  s.login('WBRAVO'); oud.reject(new Error('netwerk')); await klaar();
  assert.equal(s.K.sessie().werkruimte, 'WBRAVO');
  s.wacht.shift().reject(new Error('netwerk')); await klaar(); assert.equal(s.K.sessie(), null);
  s.login('WALFA'); const laat = s.wacht.shift(); s.elementen.inlogUit.click();
  laat.resolve(200, { ok: true }); await klaar();
  assert.equal(s.K.sessie(), null); assert.equal(s.starts(), 0);
  assert.match(s.elementen.melding.textContent, /uitgelogd/);
});
