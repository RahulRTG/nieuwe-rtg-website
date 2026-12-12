'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const bron = fs.readFileSync(require('node:path').join(__dirname, '../public/apps/werk/start.js'), 'utf8');
function omgeving() {
  const elementen = {}, wacht = [], listeners = [], meldingen = [];
  let versie = 0;
  const document = { getElementById: id => elementen[id] ||= { textContent: '', innerHTML: '', querySelectorAll: () => [] } };
  const K = { sessieVersie: () => versie, bijSessiewissel: fn => listeners.push(fn),
    api: pad => new Promise((resolve, reject) => wacht.push({ pad, resolve, reject })),
    meld: t => meldingen.push(t), esc: String, rij: (a, b) => a + b };
  const transporten = [], contexten = [];
  const window = { RTGWerk: K, RTGWerkBroker: { transport: (v, c) => { transporten.push(v); contexten.push(c); } } };
  vm.runInNewContext(bron, { window, document });
  return { laad: () => window.RTGWerkStart.laad(), elementen, wacht, meldingen, transporten, contexten,
    wissel: () => { ++versie; listeners.forEach(fn => fn()); } };
}
const antwoord = naam => ({ status: 200, body: { wie: { naam, rollen: ['directie'] },
  werkruimte: { naam, code: naam }, blokken: {}, mensen: { aantal: 2 }, let: naam } });
const klaar = () => new Promise(resolve => setImmediate(resolve));
test('alleen een actuele complete start kiest het servertransport', async () => {
  const s = omgeving(); s.laad(); const oud = s.wacht.splice(0);
  s.wissel(); s.laad();
  const nieuw = antwoord('Nieuw'); nieuw.body.commandTransport = 'experience';
  nieuw.body.context = { id: 'ctx_serverafgeleid' };
  s.wacht.splice(0).forEach(w => w.resolve(nieuw)); await klaar();
  assert.deepEqual(s.transporten, ['experience']);
  assert.deepEqual(s.contexten, ['ctx_serverafgeleid']);
  const vorig = antwoord('Oud'); vorig.body.commandTransport = 'legacy';
  oud.forEach(w => w.resolve(vorig)); await klaar();
  assert.deepEqual(s.transporten, ['experience'], 'oud antwoord mag niet terugschakelen');
  s.laad(); s.wacht.splice(0).forEach(w => w.resolve({ status: 200, body: { commandTransport: 'legacy' } }));
  await klaar(); assert.deepEqual(s.transporten, ['experience'], 'onvolledig antwoord kiest geen transport');
});
test('oude start- en directieantwoorden mogen een nieuwe werkruimte niet overschrijven', async () => {
  const s = omgeving(); s.laad(); const oud = s.wacht.splice(0);
  s.wissel(); s.laad(); s.wacht.splice(0).forEach(w => w.resolve(antwoord('Bravo'))); await klaar();
  assert.match(s.elementen.wRuimte.textContent, /Bravo/);
  oud.forEach(w => w.resolve(antwoord('Alfa'))); await klaar();
  assert.match(s.elementen.wRuimte.textContent, /Bravo/);
  assert.equal(s.elementen.wBeeldLet.textContent, 'Bravo');
  s.wissel();
  for (const id of ['wWie', 'wRuimte', 'wBlokken', 'wWaarschuwingen', 'wNiet', 'wActies', 'wBeeld', 'wBeeldLet'])
    assert.equal(s.elementen[id].textContent, '', id + ' gewist bij sessiewisseling');
});
test('de nieuwste verversing wint ook binnen dezelfde sessie', async () => {
  const s = omgeving(); s.laad(); const oud = s.wacht.splice(0); s.laad();
  s.wacht.splice(0).forEach(w => w.resolve(antwoord('Nieuw'))); await klaar();
  oud.forEach(w => w.resolve(antwoord('Oud'))); await klaar();
  assert.match(s.elementen.wRuimte.textContent, /Nieuw/);
  assert.equal(s.elementen.wBeeldLet.textContent, 'Nieuw');
});
test('netwerkfouten blijven bij hun laadronde en laten geen oude bedrijfsgegevens staan', async () => {
  const s = omgeving(); s.laad(); s.wacht.splice(0).forEach(w => w.resolve(antwoord('Oud'))); await klaar();
  s.laad(); const oud = s.wacht.splice(0);
  assert.equal(s.elementen.wRuimte.textContent, '');
  s.wissel(); oud.forEach(w => w.reject(new Error('netwerk'))); await klaar();
  assert.deepEqual(s.meldingen, []);
  assert.equal(s.elementen.wBeeld.textContent, '');
  s.laad(); s.wacht.splice(0).forEach(w => w.reject(new Error('netwerk'))); await klaar();
  assert.equal(s.meldingen.length, 1);
  assert.match(s.elementen.wBeeld.textContent, /kon niet worden geladen/);
});
