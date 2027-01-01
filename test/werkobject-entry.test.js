'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm');
function omgeving(hash = '#dossier=taak:T1') {
  let versie = 0;
  const els = {}, wacht = [], listeners = [], events = {}, location = { hash };
  const document = { getElementById: id => els[id] ||= { textContent: '', value: '', hidden: false,
    attributes: {}, options: [{value:'projecten',textContent:'Projecten'}], classList: {toggle() {}},
    setAttribute(k,v) { this.attributes[k]=v; }, focus() {}, appendChild() {} },
    querySelectorAll: () => [],
    createElement: () => ({ addEventListener() {} }) };
  const K = { sessie: () => ({}), sessieVersie: () => versie, wisselNodig: () => false,
    bijSessiewissel: fn => listeners.push(fn), esc: String, rij: (a, b) => a + b,
    lijst: (el, rows) => { el.textContent = rows.join('|'); },
    api: (pad, body) => new Promise(resolve => wacht.push({ pad, body, resolve })) };
  const window = { RTGWerk: K, addEventListener: (naam, fn) => { events[naam] = fn; } };
  const context = vm.createContext({ window, document, location });
  for (const naam of ['module-context', 'navigatie', 'object-entry'])
    vm.runInContext(fs.readFileSync(require('node:path').join(__dirname, '../public/apps/werk/' + naam + '.js'), 'utf8'), context);
  return { window, els, wacht, location, events,
    wissel() { ++versie; listeners.forEach(fn => fn()); } };
}
const klaar = () => new Promise(resolve => setImmediate(resolve));
const antwoord = titel => ({ status: 200, isActueel: () => true,
  body: { object: { titel }, feiten: [{ veld: 'detail', waarde: titel }], tijdlijn: [] } });
test('dossierlink opent alleen bekende soorten en valide ids', () => {
  const html = fs.readFileSync(require('node:path').join(__dirname, '../public/apps/werk.html'), 'utf8');
  const volgorde = ['module-context', 'navigatie', 'object-entry'].map(n => html.indexOf('/apps/werk/' + n + '.js'));
  assert.ok(volgorde.every((n, i) => n >= 0 && (!i || n > volgorde[i - 1])), 'echte host laadt de geteste eigenaars in volgorde');
  for (const hash of ['#dossier=lid:L1', '#dossier=taak:', '#dossier=taak:%E0', '#dossier=taak:%00',
    '#dossier=taak:' + 'a'.repeat(65), '#projecten']) assert.equal(omgeving(hash).wacht.length, 0, hash);
  const s = omgeving('#dossier=kennis:A%2FB');
  assert.equal(s.els.wkContextTab.textContent, 'Dossier');
  assert.equal(s.els.tabModules.attributes['aria-selected'], 'true');
  assert.equal(s.wacht[0].pad, '/dossier'); assert.equal(s.wacht[0].body.id, 'A/B');
});
test('late dossierantwoorden blijven buiten een nieuwe module of sessie', async () => {
  const s = omgeving(), oud = s.wacht.shift();
  s.window.RTGWerkModuleContext.begin();
  s.els.mTitel.textContent = 'Nieuwe module';
  oud.resolve(antwoord('Oud dossier')); await klaar();
  assert.equal(s.els.mTitel.textContent, 'Nieuwe module');
  assert.equal(s.window.RTGWerkObject.actief(), false);
  s.window.RTGWerkObject.laad(); const tweede = s.wacht.shift();
  s.wissel(); tweede.resolve(antwoord('Vorige sessie')); await klaar();
  assert.equal(s.els.mTitel.textContent, ''); assert.equal(s.els.mLijst.textContent, '');
});
test('hashwisseling en herladen wissen oude feiten vóór de volgende dossierlezing', async () => {
  const s = omgeving(); s.wacht.shift().resolve(antwoord('Eerste')); await klaar();
  assert.match(s.els.mLijst.textContent, /Eerste/);
  s.location.hash = '#dossier=project:P1'; s.events.hashchange();
  assert.equal(s.els.mLijst.textContent, '');
  s.wacht.shift().resolve({ status: 404, isActueel: () => true, body: { error: 'Geen toegang' } }); await klaar();
  assert.equal(s.els.mTitel.textContent, 'Dossier niet beschikbaar');
  assert.equal(s.els.mLet.textContent, 'Geen toegang');
});
