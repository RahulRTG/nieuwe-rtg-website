/* De School-Bibliotheek (de echte lessen van RTG, met de leeftijdspoort) en Samen voor de gezinsapps (kindveilig:
   alleen gezin en bevestigde vrienden). Draai los:
   node --test test/rtfschool.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop } = require('./helper');
const { DOELEN } = require('../server/kern/leerstof');
const { maakSchoolBieb } = require('../server/kern/schoolbieb');

let srv, base;
function fnd(pad, body) {
  return fetch(base + '/api/foundation' + pad, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) })
    .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
}
function api(pad, body, sess) {
  return fetch(base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(Object.assign({ code: sess.code, token: sess.token }, body || {})) })
    .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
}
async function gezin(naam) {
  const t = naam + Date.now().toString().slice(-5);
  const g = (await fnd('/gezin/maak', { gezinsnaam: t, naam: 'Ouder ' + t, pin: '1234' })).body;
  const kp = (await fnd('/gezin/profiel/maak', { code: g.code, token: g.token, naam: 'Kind ' + t, rol: 'kind', groep: 'kind' })).body;
  const kies = (await fnd('/gezin/profiel/kies', { gezinscode: g.gezinscode, profielId: kp.profiel.id })).body;
  return { ouder: { code: g.code, token: g.token }, kind: { code: g.code, token: kies.token } };
}

let A, B;
test.before(async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-rtfschool-'));
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  base = srv.base;
  A = await gezin('SchoolA');
  B = await gezin('SchoolB');
});
test.after(() => stop(srv && srv.child));

test('1. de School-Bibliotheek toont precies de lessen die er zijn, zonder verzonnen cijfers', async () => {
  const r = await api('/api/rtf/school', {}, A.ouder);
  assert.equal(r.status, 200);
  assert.equal(r.body.totaal, Object.keys(DOELEN).length, 'elk leerdoel een keer, en niets erbij');
  assert.equal(r.body.groepen.reduce((n, g) => n + g.aantal, 0), r.body.totaal);
  assert.equal(r.body.oefenen, false, 'een ouder heeft geen leerpaspoort en krijgt dus geen oefenknop');
  const gezien = new Set();
  for (let pagina = 1, paginas = 1; pagina <= paginas; pagina++) {
    const d = (await api('/api/rtf/school/catalogus', { per: 48, pagina }, A.ouder)).body;
    paginas = d.paginas;
    for (const l of d.items) {
      assert.equal(l.uitleg, DOELEN[l.id].les, l.id + ' toont niet zijn eigen les');
      for (const nep of ['sterren', 'winkelwaardeCenten', 'versie', 'prijsCenten']) assert.ok(!(nep in l), l.id + ' draagt een verzonnen ' + nep);
      gezien.add(l.id);
    }
  }
  assert.equal(gezien.size, r.body.totaal, 'bladeren laat elke les zien');
});

test('2. de leeftijdspoort: een basisschoolkind ziet de basisschool en niets erboven', async () => {
  const o = await api('/api/rtf/school', {}, A.kind);
  assert.deepEqual(o.body.groepen.map(g => g.id).sort(), ['kind', 'mini'], 'eigen niveau en eronder');
  assert.equal(o.body.eigen, 'kind', 'het scherm opent op het eigen niveau');
  const cat = await api('/api/rtf/school/catalogus', { per: 48, niveau: 'jong' }, A.kind);
  assert.equal(cat.body.totaal, 0, 'een hoger niveau vragen geeft niets');
  const uni = (await api('/api/rtf/school/catalogus', { niveau: 'jong' }, A.ouder)).body.items[0];
  assert.equal((await api('/api/rtf/school/installeer', { id: uni.id }, A.kind)).status, 403);
});

test('3. zoeken, bewaren en weer weghalen; de oude verzonnen nummers bestaan niet meer', async () => {
  const d = (await api('/api/rtf/school/catalogus', { zoek: 'breuken' }, A.kind)).body;
  assert.match(d.items[0].naam, /breuk/i, 'een treffer in de titel staat vooraan');
  assert.ok((await api('/api/rtf/school/catalogus', { niveau: 'kind', vak: 'taal' }, A.kind)).body.items.every(l => l.vak === 'taal'));
  const id = d.items[0].id;
  assert.equal((await api('/api/rtf/school/installeer', { id }, A.kind)).body.aantal, 1);
  assert.equal((await api('/api/rtf/school/installeer', { id }, A.kind)).body.aantal, 1, 'twee keer bewaren is een keer');
  assert.deepEqual((await api('/api/rtf/school/mijn', {}, A.kind)).body.apps.map(l => l.id), [id]);
  assert.equal((await api('/api/rtf/school/weg', { id }, A.kind)).body.aantal, 0);
  assert.equal((await api('/api/rtf/school/weg', { id }, A.kind)).status, 404);
  assert.equal((await api('/api/rtf/school/installeer', { id: 'sch-12' }, A.kind)).status, 404);

  // wie vroeger iets verzonnens installeerde, ziet dat niet meer en kan gewoon verder
  const db = { data: { schoolInstallaties: { oud: [12, 40001] } } };
  const { schoolbieb } = maakSchoolBieb({ db, save() {} });
  assert.deepEqual(schoolbieb.mijnApps('oud'), []);
  assert.equal(schoolbieb.installeer('oud', 'kind', id).aantal, 1);
  assert.deepEqual(schoolbieb.mijnApps('oud').map(l => l.id), [id]);
});

test('4. Samen voor de gezinsapps: het gezin doet mee, een vreemd gezin komt er niet in', async () => {
  const k = await api('/api/rtf/samen/maak', { idem: 'rtf-samen-route-0001' }, A.ouder);
  assert.equal(k.status, 200);
  const code = k.body.deelcode;
  assert.match(code, /^RTFSAMEN\.[A-F0-9]{32}$/);
  assert.match(k.body.kamer.id, /^rsk[a-f0-9]{32}$/);
  assert.equal(k.body.kamer.code, undefined);
  // het eigen kind mag erbij
  const mee = await api('/api/rtf/samen/mee', { deelcode: code }, A.kind);
  assert.equal(mee.status, 200);
  assert.equal(mee.body.kamer.leden.length, 2);
  // een vreemd gezin (geen vriend) wordt geweigerd
  const vreemd = await api('/api/rtf/samen/mee', { deelcode: code }, B.ouder);
  assert.equal(vreemd.status, 404, 'een onbevoegde ziet ook niet of de code bestaat');

  const rotatie = await api('/api/rtf/samen/code', {
    id: k.body.kamer.id,
    idem: 'rtf-samen-route-code-0001'
  }, A.ouder);
  assert.equal(rotatie.status, 200);
  assert.match(rotatie.body.deelcode, /^RTFSAMEN\.[A-F0-9]{32}$/);
  assert.notEqual(rotatie.body.deelcode, code, 'rotatie geeft een nieuw eenmalig geheim');
  assert.equal((await api('/api/rtf/samen/code', {
    id: k.body.kamer.id,
    idem: 'rtf-samen-route-code-0001'
  }, A.ouder)).status, 409, 'een retry heronthult de nieuwe code niet');
  assert.equal((await api('/api/rtf/samen/mee', { deelcode: code }, A.kind)).status, 404,
    'de oude code is direct server-side ingetrokken');
  assert.equal((await api('/api/rtf/samen/mee', {
    deelcode: rotatie.body.deelcode
  }, A.kind)).status, 200, 'de nieuwe code opent dezelfde kamer');
});

test('5. "kijk hier" binnen de gezinsapps + de kamer-chat; buiten de gezinsapps geweigerd', async () => {
  const gemaakt = (await api('/api/rtf/samen/maak', { idem: 'rtf-samen-route-0002' }, A.ouder)).body;
  const id = gemaakt.kamer.id;
  await api('/api/rtf/samen/mee', { deelcode: gemaakt.deelcode }, A.kind);
  const zet = await api('/api/rtf/samen/zet', { id,
    pad: '/apps/foundation/schoolbieb.html', titel: 'School-Bibliotheek',
    idem: 'rtf-samen-route-zet-0001' }, A.ouder);
  assert.equal(zet.status, 200);
  assert.ok(zet.body.kamer.volg >= 1, 'het volg-tellertje loopt voor de pollende widget');
  assert.equal((await api('/api/rtf/samen/zet', { id, pad: '/apps/mall.html',
    idem: 'rtf-samen-route-zet-fout-1' }, A.ouder)).status, 400, 'buiten de gezinsapps: nee');
  assert.equal((await api('/api/rtf/samen/zet', { id,
    pad: '/apps/foundation/schoolbieb.html?reset=geheim',
    idem: 'rtf-samen-route-zet-fout-2' }, A.ouder)).status, 400, 'querycredentials reizen nooit mee');
  await api('/api/rtf/samen/chat', { id, tekst: 'Kom je meedoen met tafels?',
    idem: 'rtf-samen-route-chat-0001' }, A.kind);
  const staat = await api('/api/rtf/samen/staat', { id }, A.ouder);
  assert.equal(staat.body.kamer.pad, '/apps/foundation/schoolbieb.html');
  assert.ok(staat.body.kamer.chat.some(c => /tafels/.test(c.tekst)));
});

test('5b. alleen de gastheer sluit de kamer en trekt de deelcode direct in', async () => {
  const gemaakt = (await api('/api/rtf/samen/maak', {
    idem: 'rtf-samen-route-sluit-0001'
  }, A.ouder)).body;
  const id = gemaakt.kamer.id;
  const deelcode = gemaakt.deelcode;
  await api('/api/rtf/samen/mee', { deelcode }, A.kind);

  assert.equal((await api('/api/rtf/samen/sluit', { id }, A.kind)).status, 403,
    'een deelnemer kan de kamer niet voor iedereen sluiten');
  assert.equal((await api('/api/rtf/samen/sluit', { id }, A.ouder)).status, 200);
  assert.equal((await api('/api/rtf/samen/staat', { id }, A.ouder)).status, 404,
    'een gesloten kamer geeft ook de gastheer geen staat meer');
  assert.equal((await api('/api/rtf/samen/mee', { deelcode }, A.kind)).status, 404,
    'de ingetrokken deelcode opent de kamer niet opnieuw');
});

test('6. verlaten ruimt op; zonder geldig gezin blijft alles dicht', async () => {
  const gemaakt = (await api('/api/rtf/samen/maak', { idem: 'rtf-samen-route-0003' }, A.ouder)).body;
  await api('/api/rtf/samen/weg', { id: gemaakt.kamer.id }, A.ouder);
  assert.equal((await api('/api/rtf/samen/staat', { id: gemaakt.kamer.id }, A.ouder)).status, 404);
  assert.equal((await api('/api/rtf/school', {}, { code: 'NEP', token: 'nep' })).status, 403);
  assert.equal((await api('/api/rtf/samen/maak', {}, { code: 'NEP', token: 'nep' })).status, 403);
});
