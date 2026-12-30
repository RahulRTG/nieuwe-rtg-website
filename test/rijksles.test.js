/* De Rijks-Bibliotheek (de wegwijzer naar het echte werk per afdeling) en de
   Lesmaker (AI-lesstof + de interactieve klas-PDA).
   Draai los: node --test test/rijksles.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop } = require('./helper');

function api(base, pad, body, token) {
  const h = { 'Content-Type': 'application/json' };
  if (token) h.Authorization = 'Bearer ' + token;
  return fetch(base + pad, { method: 'POST', headers: h, body: JSON.stringify(body || {}) })
    .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
}

let srv, base, rijk, partner;
test.before(async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-rijksles-'));
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  base = srv.base;
  const roster = await api(base, '/api/supplier/roster', { code: 'RIJK' });
  const man = roster.body.staff.find(m => m.role === 'manager');
  rijk = (await api(base, '/api/supplier/login', { code: 'RIJK', staffId: man.id, pin: '1234' })).body.token;
  assert.ok(rijk, 'de rijksambtenaar is ingelogd');
  partner = (await api(base, '/api/supplier/login', { username: 'rahul', password: 'Imran' })).body.token;
});
test.after(() => stop(srv && srv.child));

test('1. elk onderdeel van de bibliotheek bestaat op het scherm waar het naar wijst', async () => {
  const r = await api(base, '/api/overheid/bieb', {}, rijk);
  assert.equal(r.status, 200);
  const alles = (await api(base, '/api/overheid/bieb/catalogus', {}, rijk)).body.items;
  assert.equal(alles.length, r.body.totaal);
  assert.equal(r.body.afdelingen.reduce((n, a) => n + a.aantal, 0), r.body.totaal);
  assert.equal(new Set(alles.map(a => a.id)).size, alles.length);
  for (const a of alles) {
    const html = fs.readFileSync(path.join(__dirname, '..', 'public', a.scherm), 'utf8');
    if (a.deel) assert.ok(html.includes("['" + a.deel + "',"), a.naam + ' heeft geen tabblad op ' + a.scherm);
    for (const v of ['sterren', 'winkelwaardeCenten', 'grootteMB', 'versie']) assert.equal(v in a, false, 'verzonnen veld ' + v);
  }
  const kvk = await api(base, '/api/overheid/bieb/catalogus', { afdeling: 'kvk' }, rijk);
  assert.deepEqual(kvk.body.items.map(a => a.afdeling), ['kvk']);
});

test('2. zoeken, bewaren en weghalen; buiten het rijk blijft de bieb dicht', async () => {
  const z = await api(base, '/api/overheid/bieb/catalogus', { zoek: 'zitting' }, rijk);
  assert.ok(z.body.items.some(a => a.id === 'rijk-zittingsrol'));
  assert.match((await api(base, '/api/overheid/bieb/catalogus', { zoek: 'dossierscan' }, rijk)).body.hint, /Niets gevonden/);
  const i1 = await api(base, '/api/overheid/bieb/installeer', { id: 'rijk-zittingsrol' }, rijk);
  assert.equal(i1.body.aantal, 1);
  assert.ok((await api(base, '/api/overheid/bieb/installeer', { id: 'rijk-zittingsrol' }, rijk)).body.alGeinstalleerd);
  assert.equal((await api(base, '/api/overheid/bieb/installeer', { id: 'rijk-5' }, rijk)).status, 404, 'een oude verzonnen app');
  const mijn = await api(base, '/api/overheid/bieb/mijn', {}, rijk);
  assert.deepEqual(mijn.body.apps.map(a => a.id), ['rijk-zittingsrol']);
  assert.equal((await api(base, '/api/overheid/bieb/weg', { id: 'rijk-zittingsrol' }, rijk)).body.aantal, 0);
  assert.equal((await api(base, '/api/overheid/bieb/weg', { id: 'rijk-zittingsrol' }, rijk)).status, 404);
  // een gewone partner en een anonieme bezoeker komen er niet in
  assert.equal((await api(base, '/api/overheid/bieb', {}, partner)).status, 403);
  assert.equal((await api(base, '/api/overheid/bieb', {})).status, 401);
});

test('3. de Lesmaker: een leraar maakt een les en vindt apps uit de bibliotheken', async () => {
  const apps = await api(base, '/api/les/apps', { zoek: 'tafels', niveau: 'kind' });
  assert.ok(apps.body.apps.length > 0, 'de app-zoeker vindt bibliotheek-apps');
  assert.ok(apps.body.apps.some(a => a.bieb === 'School-Bibliotheek'));
  const les = await api(base, '/api/les/maak', { onderwerp: 'de tafels van 7', niveau: 'kind', app: apps.body.apps[0].naam });
  assert.equal(les.status, 200);
  assert.ok(les.body.code && les.body.leraarToken);
  assert.ok(les.body.les.vragen.length >= 3, 'de les heeft een quiz');
  assert.ok(les.body.les.uitleg.length > 50, 'de les heeft echte uitleg');
  assert.match(les.body.les.titel, /tafel/i, 'de les gaat over het onderwerp');
  for (const v of les.body.les.vragen) assert.equal(new Set(v.opties).size, v.opties.length, 'geen dubbele keuzes: ' + v.v);
  const geen = await api(base, '/api/les/maak', { onderwerp: 'kwantumchromodynamica', niveau: 'kind' });
  assert.equal(geen.status, 404, 'zonder les over dit onderwerp verzinnen we er geen');
  assert.match(geen.body.error, /nog geen eigen les/);
  assert.equal((await api(base, '/api/les/leraar', { code: les.body.code, leraarToken: 'fout' })).status, 403);
});

test('4. de klas-PDA: kinderen doen mee en zien alleen hun eigen leerstappen', async () => {
  const les = (await api(base, '/api/les/maak', { onderwerp: 'tafels', niveau: 'kind' })).body;
  const kim = (await api(base, '/api/les/mee', { code: les.code, naam: 'Kim' })).body;
  const bo = (await api(base, '/api/les/mee', { code: les.code, naam: 'Bo' })).body;
  assert.ok(kim.deelnemerToken && bo.deelnemerToken);
  assert.equal(kim.les.fase, 'lobby');
  assert.ok(kim.les.uitleg, 'in de lobby leest het kind de uitleg');
  // dezelfde naam nog eens: netjes geweigerd
  assert.equal((await api(base, '/api/les/mee', { code: les.code, naam: 'Kim' })).status, 400);
  // de leraar start vraag 1; het kind ziet de vraag ZONDER het juiste antwoord
  const v1 = await api(base, '/api/les/volgende', { code: les.code, leraarToken: les.leraarToken });
  assert.equal(v1.body.les.fase, 'vraag');
  const kijk = await api(base, '/api/les/kijk', { code: les.code, naam: 'Kim', deelnemerToken: kim.deelnemerToken });
  assert.ok(kijk.body.les.vraag.opties.length === 4);
  assert.equal(kijk.body.les.vraag.juist, undefined, 'het juiste antwoord lekt nooit naar het kind');
  // Kim antwoordt goed, Bo fout; dubbel antwoorden mag niet
  const juist = v1.body.les.vragen[0].juist;
  const ak = await api(base, '/api/les/antwoord', { code: les.code, naam: 'Kim', deelnemerToken: kim.deelnemerToken, keuze: juist });
  assert.equal(ak.body.goed, true);
  assert.equal(ak.body.score, 1, 'één goed antwoord is één leerstap, zonder snelheidsbonus');
  const ab = await api(base, '/api/les/antwoord', { code: les.code, naam: 'Bo', deelnemerToken: bo.deelnemerToken, keuze: (juist + 1) % 4 });
  assert.equal(ab.body.goed, false);
  assert.equal((await api(base, '/api/les/antwoord', { code: les.code, naam: 'Kim', deelnemerToken: kim.deelnemerToken, keuze: 1 })).status, 400);
  // de leraar ziet keuzes en alfabetische voortgang; daarna sluit hij de les
  const lb = await api(base, '/api/les/leraar', { code: les.code, leraarToken: les.leraarToken });
  assert.deepEqual(lb.body.les.keuzes.reduce((a, b) => a + b, 0), 2, 'twee kinderen hebben gekozen');
  assert.deepEqual(lb.body.les.stand.map(x => x.naam), ['Bo', 'Kim'], 'de leraar ziet voortgang alfabetisch, niet als ranglijst');
  const einde = await api(base, '/api/les/sluit', { code: les.code, leraarToken: les.leraarToken });
  assert.equal(einde.body.les.fase, 'klaar');
  const terugblik = await api(base, '/api/les/kijk', { code: les.code, naam: 'Bo', deelnemerToken: bo.deelnemerToken });
  assert.equal(terugblik.body.les.fase, 'klaar');
  assert.equal(terugblik.body.les.score, 0, 'Bo ziet alleen zijn eigen leerstappen');
  assert.equal(terugblik.body.les.stand, undefined, 'een leerling krijgt geen klasranglijst');
});
