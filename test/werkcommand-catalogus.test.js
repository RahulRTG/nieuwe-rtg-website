'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const vm = require('node:vm'), fs = require('node:fs'), path = require('node:path');
function omgeving() {
  let versie = 0, actueel = true; const listeners = [], keuzes = [];
  const root = { children: [], textContent: '', replaceChildren() {
    this.children.forEach(k => { k.isConnected = false; }); this.children = []; this.textContent = '';
  }, appendChild(k) { this.children.push(k); } };
  const doc = { getElementById: () => root, createElement: () => ({ dataset: {}, isConnected: true,
    addEventListener(n, fn) { this.click = fn; } }), querySelector: s =>
    s.includes('settings') ? { click: () => keuzes.push('settings') } : { focus: () => keuzes.push('regels-focus') } };
  const window = { RTGWerk: { sessieVersie: () => versie, bijSessiewissel: fn => listeners.push(fn) },
    RTGWerkCommandVoorbereiden: s => keuzes.push(s) };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../public/apps/werk/command-catalogus.js'), 'utf8'), { window, document: doc });
  return { root, keuzes, toon: rows => window.RTGWerkCommandCatalogus.toon(rows, () => actueel),
    wissel() { ++versie; listeners.forEach(fn => fn()); }, verouder() { actueel = false; } };
}
test('alleen bekende serveracties worden veilige tekstknoppen, kiezen voert niets uit', () => {
  const s = omgeving();
  s.toon([{ id: 'taak.maak', wat: '<img onerror=kwaad()>' }, { id: 'taak.maak', wat: 'dubbel' },
    { id: 'ticket.maak', wat: 'Ticket' }, { id: 'regel.zet', wat: 'Regel' }, { id: 'toString', wat: 'vals' }]);
  assert.equal(s.root.children.length, 3);
  assert.equal(s.root.children[0].textContent, '<img onerror=kwaad()>');
  s.root.children.forEach(k => k.click());
  assert.deepEqual(s.keuzes, ['maak taak ', 'open ticket ', 'settings', 'regels-focus']);
});
test('oude knoppen werken niet na verversing, sessiewisseling of verouderde bron', () => {
  for (const verander of [s => s.toon([]), s => s.wissel(), s => s.verouder()]) {
    const s = omgeving(); s.toon([{ id: 'taak.maak', wat: 'Taak' }]);
    const knop = s.root.children[0]; verander(s); knop.click(); assert.deepEqual(s.keuzes, []);
  }
});
test('ontbrekende inventaris verzint geen bevoegdheid en toont een lege stand', () => {
  const s = omgeving(); s.toon(undefined);
  assert.equal(s.root.children.length, 0); assert.match(s.root.textContent, /Geen uitvoerbare/);
  s.verouder(); s.toon([{ id: 'taak.maak', wat: 'Taak' }]);
  assert.equal(s.root.children.length, 0);
});
