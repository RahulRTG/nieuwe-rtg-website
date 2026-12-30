'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
function omgeving(waarden = {}, opties = {}) {
  const opslag = new Map(Object.entries(waarden)), events = {}, vlak = {}, attrs = {}, knoppen = [];
  const html = { hasAttribute: k => k === (opties.gast ? 'data-ds-edge-gast' : 'data-ds'),
    getAttribute: k => attrs[k], setAttribute: (k, v) => { attrs[k] = v; }, classList: { add() {}, contains: () => false } };
  const document = { documentElement: html, head: { appendChild() {} }, createElement: () => ({}),
    querySelectorAll: () => knoppen, addEventListener() {} };
  const window = { location: {}, addEventListener: (k, fn) => { events[k] = fn; },
    localStorage: { getItem: k => opslag.get(k) || null, setItem: (k, v) => { if (opties.fout) throw Error('vol'); opslag.set(k, v); }, removeItem: k => opslag.delete(k) } };
  window.self = window; window.top = window;
  if (opties.gast) window.RTGEdgeGast = { vlakken: () => [{ setAttribute: (k, v) => { vlak[k] = v; } }] };
  vm.runInNewContext(fs.readFileSync('public/ds/shell.js', 'utf8'), { window, document });
  return { R: window.RTGDs, opslag, attrs, vlak, events, window, knoppen };
}
test('bestaande RTG-keuze migreert naar één voorkeur met behoud van de functie en zet-API', () => {
  const o = omgeving({ rtg_ds_weergave: 'rtg' });
  assert.equal(o.R.weergave(), 'rtg'); assert.equal(o.R.weergave.zet, o.R.weergave);
  assert.equal(o.opslag.get('rtg.ds.weergave'), 'bordeaux'); assert.equal(o.opslag.has('rtg_ds_weergave'), false);
  o.R.weergave.zet('donker'); assert.equal(o.attrs['data-ds-weergave'], 'donker');
  o.R.weergave('bordeaux'); assert.equal(o.attrs['data-ds-weergave'], 'rtg');
});
test('voorkeur van schermbranch wint; ongeldige invoer verandert niets', () => {
  const o = omgeving({ 'rtg.ds.weergave': 'donker', rtg_ds_weergave: 'licht' });
  assert.equal(o.R.weergave(), 'donker'); o.R.weergave('verzonnen');
  assert.equal(o.R.weergave(), 'donker'); assert.equal(o.opslag.get('rtg.ds.weergave'), 'donker');
});
test('opslagfout behoudt oude voorkeur en de actuele keuze blijft bruikbaar', () => {
  const o = omgeving({ rtg_ds_weergave: 'rtg' }, { fout: true });
  assert.equal(o.opslag.get('rtg_ds_weergave'), 'rtg');
  o.R.weergave('donker'); assert.equal(o.R.weergave(), 'donker');
});
test('storage synchroniseert alleen de themavoorkeur en werkt de gedrukte knop bij', () => {
  const o = omgeving(); let gedrukt;
  o.knoppen.push({ getAttribute: () => 'rtg', setAttribute: (k, v) => { gedrukt = v; } });
  const wijzig = (key, newValue, storageArea = o.window.localStorage) => o.events.storage({ key, newValue, storageArea });
  wijzig('rtg.ds.weergave', 'bordeaux'); assert.equal(o.R.weergave(), 'rtg'); assert.equal(gedrukt, 'true');
  wijzig('rtg.ds.weergave', 'donker', {}); assert.equal(o.R.weergave(), 'rtg');
  wijzig('rtg_member_token', 'donker'); assert.equal(o.R.weergave(), 'rtg');
  wijzig('rtg.ds.weergave', 'ongeldig'); assert.equal(o.R.weergave(), 'rtg');
  wijzig('rtg.ds.weergave', null); assert.equal(o.R.weergave(), 'licht'); assert.equal(gedrukt, 'false');
});
test('gastthema kleurt alleen aangewezen DS-vlakken en geen legacydocument', () => {
  const o = omgeving({ 'rtg.ds.weergave': 'bordeaux' }, { gast: true });
  assert.equal(o.vlak['data-ds-weergave'], 'rtg'); assert.equal(o.attrs['data-ds-weergave'], undefined);
});
