/* EEN DATABASE DIE EERST ALS DEMO DRAAIDE EN DAARNA ECHT WORDT -- een keer uitgeschreven, voor de lokale
   opslag (test/demo-naar-productie.test.js) en voor PostgreSQL (test/demo-naar-productie.pg.test.js).

   Eerst een server in Magnaat Test, dan een productieserver op dezelfde gegevens. Wat van de demo was, is weg
   of dicht; wat een echt mens achterliet, werkt nog. `extra` gaat mee aan allebei de servers, `demo` alleen aan
   de eerste en `prod` alleen aan de tweede; daarmee kan het echte huis ook een andere eigenaar hebben. `staf()`
   telt hoeveel personeelsaccounts er nog werken. Met `later` zette iemand in de demo een ander wachtwoord op het
   account van de eigenaar. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { startServer, stopNet, stop, wachtOpWaarde } = require('../helper');
const { maakAuthenticator } = require('../webauthn-authenticator');
const { OWNER_EMAIL } = require('../../server/eigenaar');
const { DEMO_WACHTWOORD, demoPersoneelswachtwoord } = require('../../server/testomgeving');
const { adresVan } = require('../../server/kern/staffseed-papieren');
const PLOEG = require('../../server/kern/staffseed').STAFF_SEED;

const SLEUTELS = { RTG_ENC_KEY: 'k'.repeat(64), RTG_VAULT_KEY: 'v'.repeat(64), RTG_SECRET_KEY: 's'.repeat(64) };
const ECHT = { login: 'echt.mens@voorbeeld.test', password: 'geheim12345' };
const BEZOEKER = { login: 'bezoeker@voorbeeld.test', password: 'van-een-bezoeker-1' };
const HUIS = 'https://demonaarprod.voorbeeld.test';

async function vraag(srv, pad, body, token) {
  const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json',
    'X-Forwarded-Proto': 'https', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}

async function demoNaarProductie(opties) {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-demonaarprod-')), loopt = {};
  try { await loopDoor({ map, loopt, ...opties }); }
  finally { if (loopt.srv) stop(loopt.srv.child); fs.rmSync(map, { recursive: true, force: true }); }
}

async function loopDoor({ map, loopt, extra = {}, demo = {}, prod = {}, staf, later = null }) {
  const eigenaar = { login: OWNER_EMAIL, password: demo.DEMO_PASS || DEMO_WACHTWOORD };
  // twee van het personeel dat met een ledenaccount op het rooster staat: een met de hand, een met papieren
  const ploeg = ['nora@rtg.example', adresVan('CONSULTA', PLOEG.CONSULTA[0][0])]
    .map(login => ({ login, password: demo.DEMO_STAFF_PASS || demoPersoneelswachtwoord() }));

  let srv = loopt.srv = await startServer({ env: { ...SLEUTELS, RTG_DATA_DIR: map, SMTP_URL: '', APP_URL: HUIS + '/', ...extra, ...demo } });
  const sessies = [];
  for (const wie of [{ ...eigenaar, pasApp: 'business' }, ...ploeg.map(p => ({ ...p, pasApp: 'rtg' }))]) {
    const toen = await vraag(srv, '/api/auth/login', wie);
    assert.equal(toen.status, 200, 'in Magnaat Test hoort de demo-inlog te werken: ' + JSON.stringify(toen.body).slice(0, 160));
    sessies.push(toen.body.token);
  }
  assert.ok((await vraag(srv, '/api/supplier/roster', { code: 'KIKUNOI' })).body.staff.length > 0);
  for (const [wie, name, phone] of [[ECHT, 'Echt Mens', '0612340001'], [BEZOEKER, 'Een Bezoeker', '0612340002']]) {
    const nieuw = await vraag(srv, '/api/auth/register', { name, phone, email: wie.login, password: wie.password, geboortedatum: '1985-05-05', tier: 'guest' });
    assert.ok(nieuw.body.token, JSON.stringify(nieuw).slice(0, 200));
  }
  // in de demo is iedereen de eigenaar, en die kan zelfs het eigenaarschap weggeven
  const { body: { token: techniek } } = await vraag(srv, '/api/techniek/inloggen', { login: OWNER_EMAIL, wachtwoord: eigenaar.password });
  const login = await vraag(srv, '/api/techniek/sso', { org: 'bezoek', naam: 'Bezoek BV', issuer: 'https://idp.voorbeeld.test',
    clientId: 'rtg', domeinen: 'voorbeeld.test' }, techniek);
  assert.equal(login.status, 200, JSON.stringify(login.body).slice(0, 160));
  assert.equal((await vraag(srv, '/api/sso/waarheen', { email: ECHT.login })).body.sso, true);
  const gaf = await vraag(srv, '/api/techniek/eigenaar', { email: BEZOEKER.login, wachtwoord: eigenaar.password }, techniek);
  assert.equal(gaf.status, 200, JSON.stringify(gaf.body).slice(0, 160));
  assert.equal((await vraag(srv, '/api/techniek/inloggen', { login: BEZOEKER.login, wachtwoord: BEZOEKER.password })).body.eigenaar, true);
  const { body: { opties } } = await vraag(srv, '/api/webauthn/registreer/opties', { huidig: eigenaar.password }, sessies[0]);
  const toestel = maakAuthenticator(opties.rp.id);
  const passkey = await vraag(srv, '/api/webauthn/registreer', { antwoord: toestel.registratieAntwoord(opties.challenge, HUIS), naam: 'een toestel' }, sessies[0]);
  assert.equal(passkey.status, 200, JSON.stringify(passkey.body).slice(0, 160));
  if (later) assert.equal((await vraag(srv, '/api/auth/password', { huidig: eigenaar.password, nieuw: later }, sessies[0])).status, 200);
  await stopNet(srv.child); loopt.srv = null;
  assert.ok(await staf(map) > 100, 'het demopersoneel staat in de kluis');

  srv = loopt.srv = await startServer({ env: { ...SLEUTELS, NODE_ENV: 'production', RTG_DEMO: '0', RTG_DATA_DIR: map,
    APP_URL: HUIS + '/', SMTP_URL: 'smtp://rtg:test@mail.voorbeeld.test:587',
    RTG_ANKERPOST_URL: 'https://anker.voorbeeld.test/', ERR_WEBHOOK_URL: 'https://alarm.voorbeeld.test/rtg', RTG_OWNER_EMAIL: OWNER_EMAIL,
    STUN_PUBLIC_HOST: 'stun.rahultravelgroup.com', STUN_URL: 'stun:stun.rahultravelgroup.com:3478',
    TURN_URL: 'turns:turn.rahultravelgroup.com:5349', TURN_SECRET: 'T9!relay-A7#tijdelijk-B4$geheim-C8%2026',
    RTG_ISOLATIE_AFDWINGEN: '1', RTG_BETALEN_UIT: '1', RTG_AI_UIT: '1', RTG_HERSTEL_SMS_UIT_BEWUST: '1', ...extra, ...prod } });

  if (!demo.DEMO_PASS)
    assert.equal((await vraag(srv, '/api/auth/login', { ...eigenaar, pasApp: 'business' })).status, 401, 'een wachtwoord uit de broncode opent geen echt account, ook niet even');
  assert.equal((await vraag(srv, '/api/techniek/inloggen', { login: OWNER_EMAIL, wachtwoord: DEMO_WACHTWOORD })).status, 401);
  assert.equal((await vraag(srv, '/api/login', { username: 'Rahul', password: DEMO_WACHTWOORD })).status, 403);
  await wachtOpWaarde(async () => (await Promise.all(sessies.map(t => vraag(srv, '/api/auth/me', {}, t)))).every(r => r.status === 401),
    { ms: 15000, stap: 200, wat: 'het vervallen van de demosessies' });
  for (const wie of [eigenaar, ...(later ? [{ login: OWNER_EMAIL, password: later }] : []), ...ploeg])
    assert.equal((await vraag(srv, '/api/auth/login', { ...wie, pasApp: 'rtg' })).status, 401, 'een demo-account opent niets meer');
  const deur = (await vraag(srv, '/api/webauthn/opties', { login: OWNER_EMAIL })).body;
  assert.equal((await vraag(srv, '/api/webauthn/login', { login: OWNER_EMAIL, ceremonie: deur.ceremonie, pasApp: 'business',
    antwoord: toestel.loginAntwoord(deur.opties.challenge, HUIS, 2) })).status, 401, 'ook een passkey van toen niet');

  const [lid, gast] = await Promise.all([ECHT, BEZOEKER].map(w => vraag(srv, '/api/auth/login', { ...w, pasApp: 'rtg' })));
  for (const r of [lid, gast]) assert.equal(r.status, 200, 'wie zich zelf had aangemeld, komt er gewoon in: ' + JSON.stringify(r.body).slice(0, 160));
  await wachtOpWaarde(async () => (await staf(map)) === 0, { ms: 15000, stap: 200, wat: 'het demopersoneel buiten dienst' });
  assert.equal((await vraag(srv, '/api/techniek/inloggen', { login: BEZOEKER.login, wachtwoord: BEZOEKER.password })).status, 401,
    'maar wat hij in de demo kreeg is vervallen');
  assert.deepEqual((await vraag(srv, '/api/sso/waarheen', { email: ECHT.login })).body, { sso: false }, 'en geen bedrijfslogin van toen laat iemand binnen');
  const staat = (await vraag(srv, '/api/state', {}, lid.body.token)).body.state;
  assert.deepEqual((staat.suppliers || []).map(s => s.code), [], 'geen demozaken in de echte catalogus');
  await stopNet(srv.child); loopt.srv = null;
}

/* Een testserver is een demo. Gebruikt een toets zijn opslag daarna als die van een echt huis, dan gaat het personeel
   van de voorbeeldzaken er eerst uit: dan wijst niets meer op een demo, en ruimt de eerste productiestart niets op. */
function geenDemo(map) {
  const kluis = new DatabaseSync(path.join(map, 'rtg.db'));
  try { kluis.exec('DELETE FROM supplier_staff'); } finally { kluis.close(); }
}

module.exports = { demoNaarProductie, geenDemo };
