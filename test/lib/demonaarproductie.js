/* EEN DATABASE DIE EERST ALS DEMO DRAAIDE EN DAARNA ECHT WORDT -- een keer uitgeschreven, voor de lokale
   opslag (test/demo-naar-productie.test.js) en voor PostgreSQL (test/demo-naar-productie.pg.test.js).

   Eerst een server in Magnaat Test, dan een productieserver op dezelfde gegevens. Wat van de demo was, is weg
   of dicht; wat een echt mens achterliet, werkt nog. `extra` gaat mee aan allebei de servers, `prod` alleen aan
   de tweede, en `staf()` telt hoeveel personeelsaccounts er nog werken. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stopNet, stop, wachtOpWaarde } = require('../helper');
const { OWNER_EMAIL } = require('../../server/eigenaar');
const { DEMO_WACHTWOORD } = require('../../server/testomgeving');

const SLEUTELS = { RTG_ENC_KEY: 'k'.repeat(64), RTG_VAULT_KEY: 'v'.repeat(64), RTG_SECRET_KEY: 's'.repeat(64) };
const ECHT = { login: 'echt.mens@voorbeeld.test', password: 'geheim12345' };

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

async function loopDoor({ map, loopt, extra = {}, prod = {}, staf }) {
  const eigenaar = { login: OWNER_EMAIL, password: DEMO_WACHTWOORD };

  let srv = loopt.srv = await startServer({ env: { ...SLEUTELS, RTG_DATA_DIR: map, SMTP_URL: '', ...extra } });
  const toen = await vraag(srv, '/api/auth/login', { ...eigenaar, pasApp: 'business' });
  assert.equal(toen.status, 200, 'in Magnaat Test hoort de demo-inlog te werken');
  assert.ok((await vraag(srv, '/api/supplier/roster', { code: 'KIKUNOI' })).body.staff.length > 0);
  const nieuw = await vraag(srv, '/api/auth/register', { name: 'Echt Mens', email: ECHT.login, phone: '0612340001',
    password: ECHT.password, geboortedatum: '1985-05-05', tier: 'guest' });
  assert.ok(nieuw.body.token, JSON.stringify(nieuw).slice(0, 200));
  await stopNet(srv.child); loopt.srv = null;
  assert.ok(await staf(map) > 100, 'het demopersoneel staat in de kluis');

  srv = loopt.srv = await startServer({ env: { ...SLEUTELS, NODE_ENV: 'production', RTG_DEMO: '0', RTG_DATA_DIR: map,
    APP_URL: 'https://demonaarprod.voorbeeld.test/', SMTP_URL: 'smtp://rtg:test@mail.voorbeeld.test:587',
    RTG_ANKERPOST_URL: 'https://anker.voorbeeld.test/', ERR_WEBHOOK_URL: 'https://alarm.voorbeeld.test/rtg', RTG_OWNER_EMAIL: OWNER_EMAIL,
    STUN_PUBLIC_HOST: 'stun.rahultravelgroup.com', STUN_URL: 'stun:stun.rahultravelgroup.com:3478',
    TURN_URL: 'turns:turn.rahultravelgroup.com:5349', TURN_SECRET: 'T9!relay-A7#tijdelijk-B4$geheim-C8%2026',
    RTG_ISOLATIE_AFDWINGEN: '1', RTG_BETALEN_UIT: '1', RTG_AI_UIT: '1', RTG_HERSTEL_SMS_UIT_BEWUST: '1', ...extra, ...prod } });

  assert.equal((await vraag(srv, '/api/auth/login', { ...eigenaar, pasApp: 'business' })).status, 401, 'een wachtwoord uit de broncode opent geen echt account');
  assert.equal((await vraag(srv, '/api/techniek/inloggen', { login: OWNER_EMAIL, wachtwoord: DEMO_WACHTWOORD })).status, 401);
  assert.equal((await vraag(srv, '/api/login', { username: 'Rahul', password: DEMO_WACHTWOORD })).status, 403);
  await wachtOpWaarde(async () => (await vraag(srv, '/api/auth/me', {}, toen.body.token)).status === 401,
    { ms: 15000, stap: 200, wat: 'het vervallen van de demosessie' });

  const lid = await vraag(srv, '/api/auth/login', { ...ECHT, pasApp: 'rtg' });
  assert.equal(lid.status, 200, 'wie zich echt had aangemeld, komt er gewoon in: ' + JSON.stringify(lid.body).slice(0, 160));
  await wachtOpWaarde(async () => (await staf(map)) === 0, { ms: 15000, stap: 200, wat: 'het demopersoneel buiten dienst' });
  const staat = (await vraag(srv, '/api/state', {}, lid.body.token)).body.state;
  assert.deepEqual((staat.suppliers || []).map(s => s.code), [], 'geen demozaken in de echte catalogus');
  await stopNet(srv.child); loopt.srv = null;
}

module.exports = { demoNaarProductie };
