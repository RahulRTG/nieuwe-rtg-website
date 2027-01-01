'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');
function omgeving() {
  let versie = 0;
  const listeners = [], wacht = [], elementen = {}, meldingen = [];
  const document = { getElementById: id => elementen[id] ||= {
    value: '', textContent: '', innerHTML: '', classList: { toggle() {} },
    querySelectorAll: () => [], options: [], setAttribute() {}, removeAttribute() {}
  }, querySelectorAll: () => [] };
  const K = { sessieVersie: () => versie, bijSessiewissel: fn => listeners.push(fn),
    api: pad => new Promise((resolve, reject) => wacht.push({ pad, resolve, reject })),
    esc: String, rij: (a, b) => a + b, meld: s => meldingen.push(s),
    lijst: (el, rows, leeg) => { el.textContent = rows.join('|') || leeg; } };
  const window = { RTGWerk: K };
  const context = vm.createContext({ window, document });
  /* In de volgorde van public/apps/werk.html. Het contractenpaneel woont sinds
     de koppeling met contractbeheer in een eigen bestand; zonder dat bestand
     bestaat window.RTGContractBeheer niet en valt `recht` om voor hij iets laadt. */
  for (const naam of ['module-context', 'contract-beheer', 'navigatie', 'modules'])
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../public/apps/werk/' + naam + '.js'), 'utf8'), context);
  return { window, elementen, wacht, meldingen, context, document,
    laad: module => { document.getElementById('mKeuze').value = module; window.RTGWerkModules.laad(); },
    wissel: () => { ++versie; listeners.forEach(fn => fn()); } };
}
const klaar = () => new Promise(resolve => setImmediate(resolve));
test('laat projectantwoord overschrijft geen inmiddels geopend contractenpaneel', async () => {
  const s = omgeving(); s.laad('projecten'); const oud = s.wacht.splice(0);
  s.laad('recht'); s.wacht.shift().resolve({ body: { contracten: [{ titel: 'Nieuw contract', stand: 'concept' }] } }); await klaar();
  oud.forEach(w => w.resolve({ body: { projecten: [{ naam: 'Oud project', voortgang: {} }], taken: [{ titel: 'Oude taak' }] } }));
  await klaar(); assert.match(s.elementen.mLijst.textContent, /Nieuw contract/);
  assert.doesNotMatch(s.elementen.mExtra.textContent, /Oude taak/);
});
test('sessiewissel wist zoekterm en formulieren en verwerpt oude fouten en bindingen', async () => {
  const s = omgeving(); s.laad('kennis'); const geldig = s.window.RTGWerkModuleContext.binding();
  s.document.getElementById('mActie').textContent = 'Geheim formulier';
  s.elementen.mZoek.value = 'Privé zoekterm'; s.wissel();
  assert.equal(geldig(), false); assert.equal(s.elementen.mZoek.value, '');
  assert.equal(s.elementen.mActie.textContent, '');
  s.wacht.splice(0).forEach(w => w.reject(new Error('oud netwerk'))); await klaar();
  assert.deepEqual(s.meldingen, []);
});
test('uitgaven gebruiken dezelfde actuele paneelbinding', async () => {
  const s = omgeving(); s.window.RTGWerkActies = { HANDELINGEN: {}, toon() {} };
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../public/apps/werk/uitgaven.js'), 'utf8'), s.context);
  s.laad('uitgaven'); const oud = s.wacht.shift(); s.wissel();
  oud.resolve({ body: { uitgaven: [{ omschrijving: 'Oude rekening', bedrag: 10 }] } }); await klaar();
  assert.equal(s.elementen.mLijst.textContent, '');
});
