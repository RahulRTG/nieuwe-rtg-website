'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');
const klaar = () => new Promise(resolve => setImmediate(resolve));
const CONTEXT = 'ctx_' + 'a'.repeat(20), PREVIEW = 'xpv_' + 'b'.repeat(24);
const STORAGE = 'rtg.work.command.v1';
function stand(modus = 'experience', geheugen = new Map(), contextId = CONTEXT) {
  let versie = 0, ids = 0;
  const els = {}, wacht = [], listeners = [];
  const document = { querySelectorAll: () => [], getElementById: id => els[id] ||= {
    value: '', textContent: '', innerHTML: '', hidden: false, disabled: false, isConnected: true,
    childNodes: [{}], appendChild(k) { this.knop = k; }, click() {}, focus() {}, classList: { toggle() {} }, options: [], setAttribute() {}, removeAttribute() {}
  }, createElement: () => ({ isConnected: true, disabled: false }) };
  const K = { esc: String, sessieVersie: () => versie, bijSessiewissel: fn => listeners.push(fn),
    poort: () => true, api: (pad, body) => new Promise((resolve, reject) => wacht.push({ pad, body, resolve, reject })) };
  const window = { RTGWerk: K, RTGId: () => 'work-command-' + String(++ids).padStart(32, '0'),
    sessionStorage: { getItem: k => geheugen.get(k) || null, setItem: (k, v) => geheugen.set(k, v), removeItem: k => geheugen.delete(k) } };
  const context = vm.createContext({ window, document });
  for (const bestand of ['navigatie.js', 'command-broker.js', 'command-herstel.js', 'command.js'])
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../public/apps/werk', bestand), 'utf8'), context);
  window.RTGWerkBroker.transport(modus, contextId);
  return { window, els, wacht, geheugen, ids: () => ids,
    vraag(q = 'maak taak Controle') { document.getElementById('wkRahulInput').value = q; els.wkRahulSend.onclick(); },
    wissel() { ++versie; listeners.forEach(fn => fn()); } };
}
const antwoord = (body, status = 200) => ({ status, body, isActueel: () => true });
const preview = () => antwoord({ ok: true, preview: { id: PREVIEW, intent: 'workos.command.execute',
  world: 'work', confirmation: { required: true, text: 'Maak een taak' } } });
async function plan(s) {
  s.vraag(); assert.equal(s.wacht[0].pad, '/api/experience/intent/preview');
  s.wacht.shift().resolve(preview()); await klaar(); return s.els.wkRahulContext.knop;
}
test('de bestaande balk wacht op servertransport en valt niet terug als de adapter ontbreekt', () => {
  const s = stand('unavailable'); s.vraag(); assert.equal(s.wacht.length, 0);
  assert.match(s.els.wkRahulContext.textContent, /werkruimte/);
  delete s.window.RTGWerkBroker; s.vraag(); assert.equal(s.wacht.length, 0);
  assert.match(s.els.wkRahulContext.textContent, /ontbreekt/);
  const oud = stand('legacy'); oud.vraag(); assert.equal(oud.wacht[0].pad, '/handeling/plan');
});
test('preview voert niets uit; dubbel bevestigen verstuurt eenmaal', async () => {
  const s = stand(), b = await plan(s);
  assert.equal(s.wacht.length, 0); assert.match(s.els.wkRahulContext.textContent, /nog niets uitgevoerd/);
  b.onclick(); b.onclick();
  assert.equal(s.wacht.length, 1); assert.equal(s.wacht[0].pad, '/api/experience/intent/execute');
  assert.equal(s.wacht[0].body.confirmed, true); assert.equal(s.ids(), 1);
});
test('een verloren antwoord hervat uitsluitend dezelfde bevestigde opdracht en sleutel', async () => {
  const s = stand(), b = await plan(s); b.onclick();
  const eerste = s.wacht.shift(), body = JSON.stringify(eerste.body);
  eerste.reject(Error('verbinding weg')); await klaar();
  assert.equal(s.wacht.length, 0);
  const herstel = s.els.wkRahulContext.knop; assert.equal(herstel.textContent, 'Controleer en hervat');
  herstel.onclick(); herstel.onclick(); assert.equal(s.wacht.length, 1);
  const tweede = s.wacht.shift(); assert.equal(tweede.pad, '/api/experience/intent/execute');
  assert.equal(JSON.stringify(tweede.body), body); assert.equal(s.ids(), 1);
  tweede.resolve(antwoord({ ok: true, replay: true, actiebon: { id: 'bon-1', samenvatting: 'Taak' }, evidence: { id: 'bewijs-1' } }));
  await klaar(); assert.match(s.els.wkRahulContext.textContent, /Eerder uitgevoerd/);
  assert.match(s.els.wkRahulContext.textContent, /bewijs-1/);
});
test('alleen expliciet niet-herkende invoer gaat naar zoeken; rechten- en opslagfouten niet', async () => {
  for (const [status, code, zoekt] of [[400, 'WORK_NO_COMMAND', true], [403, 'AUTHORITY_DENIED', false], [503, 'WORK_RESULT_UNCONFIRMED', false]]) {
    const s = stand(); s.vraag(); s.wacht.shift().resolve(antwoord({ error: 'Uitleg', code }, status)); await klaar();
    assert.equal(s.wacht.length, zoekt ? 1 : 0);
    if (zoekt) assert.equal(s.wacht[0].pad, '/zoek');
  }
});
test('contextwisseling maakt bevestiging, hervatten en late resultaten onbruikbaar', async () => {
  for (const soort of ['sessie', 'transport', 'opdracht']) {
    const s = stand(), b = await plan(s);
    if (soort === 'sessie') s.wissel();
    else if (soort === 'transport') s.window.RTGWerkBroker.transport('legacy');
    else s.window.RTGWerkCommandVoorbereiden('open ticket ');
    b.onclick(); assert.equal(s.wacht.length, 0);
  }
  const s = stand(), b = await plan(s); b.onclick(); const bezig = s.wacht.shift(); s.wissel();
  bezig.reject(Error('laat')); await klaar(); assert.equal(s.els.wkRahulContext.textContent, '');
});
test('zonder veilige sleutel of geldige brokerpreview wordt geen uitvoeringsknop aangeboden', async () => {
  const s = stand(); s.window.RTGId = () => { throw Error('geen crypto'); }; await plan(s);
  assert.equal(s.els.wkRahulContext.knop, undefined); assert.equal(s.wacht.length, 0);
  const ander = stand(); ander.vraag();
  const p = preview(); p.body.preview.world = 'living'; ander.wacht.shift().resolve(p); await klaar();
  assert.equal(ander.els.wkRahulContext.knop, undefined); assert.equal(ander.ids(), 0);
});
test('herladen biedt alleen handmatig dezelfde opdracht aan en bewaart geen opdrachttekst of identiteit', async () => {
  const s = stand(), b = await plan(s);
  assert.equal(s.geheugen.size, 0, 'een preview is geen bevestiging');
  b.onclick();
  const eerste = s.wacht.shift();
  const record = JSON.parse(s.geheugen.get(STORAGE));
  assert.deepEqual(Object.keys(record).sort(), ['contextId', 'idempotencyKey', 'previewId', 'version']);
  const herladen = stand('experience', s.geheugen);
  assert.equal(herladen.wacht.length, 0); assert.equal(herladen.ids(), 0);
  assert.equal(herladen.els.wkRahulContext.knop.textContent, 'Controleer en hervat');
  herladen.els.wkRahulContext.knop.onclick();
  const hervat = herladen.wacht.shift();
  assert.equal(JSON.stringify(hervat.body), JSON.stringify(eerste.body));
  hervat.resolve(antwoord({ ok: true, replay: true, actiebon: { id: 'bon', samenvatting: 'Taak' }, evidence: { id: 'bewijs' } }));
  await klaar(); assert.equal(s.geheugen.size, 0);
});
test('een startverversing vervangt geen lopende uitvoeringsknop door een nieuwe herstelknop', async () => {
  const s = stand(), b = await plan(s); b.onclick();
  s.window.RTGWerkBroker.transport('experience', CONTEXT);
  s.window.RTGWerkBroker.herstel();
  assert.equal(s.els.wkRahulContext.knop, b); assert.equal(b.disabled, true);
  b.onclick(); assert.equal(s.wacht.length, 1);
});
test('onbeschikbaar herstelgeheugen blokkeert vóór uitvoeren en vóór een nieuwe preview', async () => {
  const s = stand(), b = await plan(s);
  s.window.sessionStorage.setItem = () => { throw Error('quota'); };
  b.onclick(); assert.equal(s.wacht.length, 0);
  assert.match(s.els.wkRahulContext.textContent, /geen uitvoeringsverzoek/);
  s.window.sessionStorage.getItem = () => { throw Error('storage uit'); };
  s.vraag(); assert.equal(s.wacht.length, 0);
  assert.match(s.els.wkRahulContext.textContent, /herstelgeheugen/);
});
test('andere context, beschadigde verwijzing en sessiewisseling hervatten niets', async () => {
  const s = stand(), b = await plan(s); b.onclick();
  const origineel = s.geheugen.get(STORAGE);
  for (const raw of ['{', 'x'.repeat(2001), JSON.stringify({ version: 1, contextId: CONTEXT, previewId: '../fout', idempotencyKey: 'fout' })]) {
    const opslag = new Map([[STORAGE, raw]]), herladen = stand('experience', opslag);
    assert.equal(herladen.wacht.length, 0); assert.equal(opslag.size, 0);
  }
  const opslag = new Map([[STORAGE, origineel]]), ander = stand('experience', opslag, 'ctx_' + 'c'.repeat(20));
  assert.equal(ander.wacht.length, 0); assert.equal(opslag.size, 0);
  s.wissel(); assert.equal(s.geheugen.size, 0);
});
test('een weigering houdt de herstelverwijzing vast tot de gebruiker die bewust sluit', async () => {
  const s = stand(), b = await plan(s); b.onclick();
  s.wacht.shift().resolve(antwoord({ error: 'Rechten ingetrokken' }, 403)); await klaar();
  assert.equal(s.geheugen.size, 1);
  const sluit = s.els.wkRahulContext.knop;
  assert.equal(sluit.textContent, 'Sluit deze herstelverwijzing');
  sluit.onclick(); assert.equal(s.geheugen.size, 0); assert.equal(s.wacht.length, 0);
  assert.match(s.els.wkRahulContext.textContent, /Controleer het dossier/);
});
test('Studio gebruikt dezelfde preview en bevestiging, zonder zijn regelinhoud opnieuw naar uitvoering te sturen', async () => {
  const s = stand(), parameters = { regelsVersie: 'regels-versie', regelVoorstel: { soort: 'uitgave', boven: 500, eist: ['geld.goedkeuren'] } };
  s.window.RTGWerkBroker.regel(parameters, () => true);
  const aanvraag = s.wacht.shift();
  assert.equal(aanvraag.pad, '/api/experience/intent/preview');
  assert.equal(JSON.stringify(aanvraag.body.parameters), JSON.stringify(parameters));
  aanvraag.resolve(preview()); await klaar();
  assert.equal(s.wacht.length, 0);
  s.els.wkRahulContext.knop.onclick();
  assert.equal(s.wacht[0].pad, '/api/experience/intent/execute');
  assert.deepEqual(Object.keys(s.wacht[0].body).sort(), ['confirmed', 'idempotencyKey', 'previewId']);
});
