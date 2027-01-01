'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm');
function omgeving() {
  let versie = 0;
  const els = {}, wacht = [], listeners = [];
  const document = { querySelectorAll: () => [], getElementById: id => els[id] ||= {
    value: '', textContent: '', innerHTML: '', hidden: false, disabled: false, isConnected: true,
    childNodes: [{}], appendChild(k) { this.knop = k; }, click() {}, focus() {}, classList: { toggle() {} }, options: [], setAttribute() {}, removeAttribute() {}
  }, createElement: () => ({ isConnected: true, disabled: false }) };
  const K = { esc: String, sessieVersie: () => versie, bijSessiewissel: fn => listeners.push(fn),
    poort: () => true, api: (pad, body) => new Promise((resolve, reject) => wacht.push({ pad, body, resolve, reject })) };
  const context = vm.createContext({ window: { RTGWerk: K }, document });
  for (const bestand of ['navigatie.js', 'command-broker.js', 'command-herstel.js', 'command.js'])
    vm.runInContext(fs.readFileSync(require('node:path').join(__dirname, '../public/apps/werk/', bestand), 'utf8'), context);
  context.window.RTGWerkBroker.transport('legacy');
  return { els, wacht, herlaadTransport() { context.window.RTGWerkBroker.transport('legacy'); }, bereidVoor: context.window.RTGWerkCommandVoorbereiden, vraag(q) { document.getElementById('wkRahulInput').value = q; els.wkRahulSend.onclick(); },
    wissel() { ++versie; listeners.forEach(fn => fn()); } };
}
const klaar = () => new Promise(resolve => setImmediate(resolve));
const plan = naam => ({ status: 200, isActueel: () => true,
  body: { ok: true, plan: { id: naam, samenvatting: naam, raakt: [], recht: 'project', bevestiging: 'geheim' } } });
test('cataloguskeuze vult alleen invoer en maakt een oude bevestiging ongeldig', async () => {
  const s = omgeving(); s.vraag('taak: oud'); s.wacht.shift().resolve(plan('Oud')); await klaar();
  const oud = s.els.wkDoe.onclick;
  s.bereidVoor('open ticket ');
  assert.equal(s.els.wkRahulInput.value, 'open ticket ');
  assert.match(s.els.wkRahulContext.textContent, /nog niets uitgevoerd/);
  oud(); assert.equal(s.wacht.length, 0, 'geen plan- of uitvoeringsverzoek door kiezen');
});
test('nieuwere opdracht wint van een laat plan en van late zoekresultaten', async () => {
  const s = omgeving(); s.vraag('taak: oud'); const oud = s.wacht.shift();
  s.vraag('taak: nieuw'); s.wacht.shift().resolve(plan('Nieuw')); await klaar();
  oud.resolve(plan('Oud')); await klaar();
  assert.match(s.els.wkRahulContext.innerHTML, /Nieuw/);
  assert.doesNotMatch(s.els.wkRahulContext.innerHTML, /Oud/);
  s.vraag('zoeken'); s.wacht.shift().resolve({ status: 200, isActueel: () => true, body: { ok: true, plan: null } }); await klaar();
  const zoeken = s.wacht.shift(); assert.equal(zoeken.pad, '/zoek');
  s.vraag('taak: laatste'); s.wacht.shift().resolve(plan('Laatste')); await klaar();
  zoeken.reject(new Error('oud')); await klaar();
  assert.match(s.els.wkRahulContext.innerHTML, /Laatste/);
});
test('een oude bevestigingsknop kan na een nieuwe opdracht of sessie niets uitvoeren', async () => {
  for (const wissel of [false, true]) {
    const s = omgeving(); s.vraag('taak: eerst'); s.wacht.shift().resolve(plan('Eerst')); await klaar();
    const bevestig = s.els.wkDoe.onclick;
    if (wissel) s.wissel(); else s.vraag('taak: later');
    const aantal = s.wacht.length;
    bevestig(); assert.equal(s.wacht.length, aantal);
    if (wissel) assert.equal(s.els.wkRahulContext.textContent, '');
  }
});
test('dubbel klikken voert eenmaal uit; een onzekere uitkomst wordt niet opnieuw ingestuurd', async () => {
  const s = omgeving(); s.vraag('taak: een'); s.wacht.shift().resolve(plan('Een')); await klaar();
  s.els.wkDoe.onclick(); s.els.wkDoe.onclick();
  assert.equal(s.wacht.length, 1); assert.equal(s.wacht[0].pad, '/handeling/doe');
  s.wacht.shift().reject(new Error('antwoord kwijt')); await klaar();
  assert.match(s.els.wkRahulContext.textContent, /uitkomst is niet bevestigd/);
  assert.equal(s.wacht.length, 0);
});
test('oude uitvoeringsuitslag en mislukte planning worden geen nieuwe zoekopdracht', async () => {
  const s = omgeving(); s.vraag('taak: een'); s.wacht.shift().resolve(plan('Een')); await klaar();
  s.els.wkDoe.onclick(); const uitvoering = s.wacht.shift(); s.wissel();
  uitvoering.resolve({ status: 200, isActueel: () => true, body: { ok: true, actiebon: { id: 'oude-bon' } } }); await klaar();
  assert.equal(s.els.wkRahulContext.textContent, '');
  s.herlaadTransport();
  s.vraag('taak: twee'); s.wacht.shift().resolve({ status: 503, isActueel: () => true, body: {} }); await klaar();
  assert.match(s.els.wkRahulContext.textContent, /niet worden gecontroleerd/);
  assert.equal(s.wacht.length, 0);
});

test('herstel leest uitsluitend de eigen planbon en toont geen onbewezen succes', async () => {
  for (const gevonden of [true, false]) {
    const s = omgeving(); s.vraag('taak: een'); s.wacht.shift().resolve(plan('Een')); await klaar();
    s.els.wkDoe.onclick(); s.wacht.shift().reject(new Error('antwoord kwijt')); await klaar();
    const knop = s.els.wkRahulContext.knop; knop.onclick(); knop.onclick();
    assert.equal(s.wacht.length, 1);
    const controle = s.wacht.shift(); assert.equal(controle.pad, '/handeling/bonnen');
    assert.equal(controle.body.planId, 'Een');
    controle.resolve({ status: 200, isActueel: () => true, body: { ok: true,
      uitkomst: gevonden ? 'vastgelegd' : 'onbekend', bonnen: gevonden ?
        [{ planId: 'Een', id: 'bon', gelukt: true, samenvatting: 'Echte taak' }] : [] } }); await klaar();
    assert.match(s.els.wkRahulContext.textContent, gevonden ? /Uitgevoerd: Echte taak/ : /blijft onbekend/);
    assert.equal(s.wacht.length, 0);
  }
});

test('herstelknop en late hersteluitslag vervallen bij contextwisseling', async () => {
  for (const gestart of [true, false]) {
    const s = omgeving(); s.vraag('taak: een'); s.wacht.shift().resolve(plan('Een')); await klaar();
    s.els.wkDoe.onclick(); s.wacht.shift().reject(new Error('antwoord kwijt')); await klaar();
    const knop = s.els.wkRahulContext.knop;
    if (gestart) knop.onclick();
    s.wissel();
    if (gestart) {
      s.wacht.shift().resolve({ status: 200, isActueel: () => true, body: { ok: true, uitkomst: 'vastgelegd',
        bonnen: [{ planId: 'Een', id: 'oud', gelukt: true, samenvatting: 'Oud' }] } }); await klaar();
    } else knop.onclick();
    assert.equal(s.wacht.length, 0); assert.equal(s.els.wkRahulContext.textContent, '');
  }
});
