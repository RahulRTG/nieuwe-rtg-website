/* ============================================================================
   EEN PROVIDER MET EEN ZWAKKE SLEUTEL KOMT NIET BINNEN, OP DE ECHTE DEUR.

   De provider kiest de sleutel waar hij zijn tokens mee tekent, en hoe sterk hij
   die maakt. Een handtekening onder een korte RSA-sleutel klopt gewoon; alleen
   kan een vreemde die sleutel ontbinden en daarna tekenen als ieder ander uit die
   organisatie. Hier staat een echte provider (./oidc-idp.js, over TLS) naast een
   echte server, en een organisatie per sleutelsoort.

   1. OIDC: 1024 bits en een andere curve dan P-256 geven geen sessie. De bezoeker
      leest niet waarom, het logboek wel. 2048 bits en P-256 werken.
   2. De eigenaar ziet het in de proef VOORDAT er iemand voor de deur staat.
   3. SAML: een nieuw certificaat met een korte sleutel wordt bij het instellen
      geweigerd. Eentje dat er al stond laat niemand binnen, en het overzicht zegt
      waarom.

   Draai los: node --test test/sso-sleutelsterkte.test.js
   ========================================================================== */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { DatabaseSync } = require('node:sqlite');
const { startServer, stop } = require('./helper');
const { zwaarApi } = require('./zwaarpasskey');
const { startOidcIdp } = require('./oidc-idp');
const samlIdp = require('./saml-idp');

const ONS = 'https://rtg.test';
const rsa = (bits) => ({ paar: crypto.generateKeyPairSync('rsa', { modulusLength: bits }), alg: 'RS256' });
const ec = (namedCurve) => ({ paar: crypto.generateKeyPairSync('ec', { namedCurve }), alg: 'ES256' });
const KLANTEN = { rsakort: rsa(1024), p384: ec('secp384r1'), rsagoed: rsa(2048), p256: ec('prime256v1') };
const NEE = { rsakort: /RSA-sleutel van 1024 bits/, p384: /curve secp384r1, en ES256 hoort bij P-256/ };

const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-ssosterk-'));
let srv, idp, tech, log = '';
const api = (pad, body, token, methode) => fetch(srv.base + pad, { method: methode || 'POST',
  headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
  body: methode === 'GET' ? undefined : JSON.stringify(body || {}) })
  .then(async r => { const tekst = await r.text(); let j = {}; try { j = JSON.parse(tekst); } catch (e) {} return { status: r.status, body: j, tekst }; });
const wacht = async (patroon) => { for (let i = 0; i < 60 && !patroon.test(log); i++) await new Promise(r => setTimeout(r, 50)); assert.match(log, patroon); };

test.before(async () => {
  idp = await startOidcIdp({ map, klanten: KLANTEN });
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: path.join(map, 'data'), APP_URL: ONS, ...idp.env } });
  for (const s of [srv.child.stdout, srv.child.stderr]) if (s) s.on('data', d => { log += d; });
  tech = (await api('/api/auth/login', { login: 'roellie.i@gmail.com', password: 'Imran', pasApp: 'business' })).body.token;
  const zw = await zwaarApi(api, ONS, tech, 'Imran');
  for (const org of Object.keys(KLANTEN)) {
    const r = await zw('/api/techniek/sso', { org, naam: org, issuer: idp.issuer(org), clientId: 'rtg-' + org, clientSecret: 'cs-' + org,
      domeinen: [org + '.test'], actief: true }, tech);
    assert.equal(r.status, 200, r.tekst.slice(0, 200));
  }
});
test.after(() => { if (srv) stop(srv.child); if (idp) idp.stop(); fs.rmSync(map, { recursive: true, force: true }); });

async function logIn(org) {
  const heen = await fetch(srv.base + '/api/sso/start?org=' + org, { redirect: 'manual' });
  assert.equal(heen.status, 302, org + ': de heenreis werkt: ' + (await heen.text()).slice(0, 200));
  const { code, state } = idp.gebruikerZegtJa(heen.headers.get('location'));
  const r = await fetch(srv.base + '/api/sso/terug?code=' + code + '&state=' + encodeURIComponent(state), { redirect: 'manual' });
  return { status: r.status, naar: r.headers.get('location') || '', tekst: await r.text() };
}

test('1. OIDC: een zwakke sleutel geeft geen sessie, een goede wel', async () => {
  for (const org of ['rsagoed', 'p256']) {
    const r = await logIn(org);
    assert.equal(r.status, 302, org + ': ' + r.tekst.slice(0, 200));
    const bewijs = new URL(r.naar, ONS).searchParams.get('sso');
    assert.ok((await api('/api/sso/wissel', { sso: bewijs })).body.token, org + ' levert een echte sessie op');
  }
  for (const org of Object.keys(NEE)) {
    const r = await logIn(org);
    assert.equal(r.status, 401, org + ': ' + r.status + ' ' + r.naar);
    assert.ok(!/bits|curve|sleutel/i.test(r.tekst), 'de bezoeker leest niets over de inrichting: ' + r.tekst);
    await wacht(new RegExp('sso\\.terug mislukt.*"org":"' + org + '".*' + NEE[org].source));
  }
});

test('2. de proef van de eigenaar noemt de sleutels die hier geweigerd worden', async () => {
  for (const org of Object.keys(KLANTEN)) {
    const r = await api('/api/techniek/sso/proef', { org }, tech);
    assert.equal(r.status, 200, r.tekst.slice(0, 200));
    assert.equal(r.body.sleutels, 1);
    if (!NEE[org]) { assert.deepEqual([r.body.geweigerdeSleutels, r.body.let_op], [[], undefined]); continue; }
    assert.equal(r.body.geweigerdeSleutels[0].kid, org);
    assert.match(r.body.geweigerdeSleutels[0].waarom, NEE[org]);
    assert.match(r.body.let_op, /laat hier niemand binnen/);
  }
});

test('3. SAML: een te korte sleutel wordt bij het instellen geweigerd, en een oude laat niemand meer binnen', async () => {
  const kort = {};
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:1024', '-keyout', path.join(map, 'k'), '-out', path.join(map, 'c'),
    '-days', '2', '-nodes', '-subj', '/CN=idp.oud'], { stdio: 'ignore' });
  kort.key = fs.readFileSync(path.join(map, 'k'), 'utf8'); kort.cert = fs.readFileSync(path.join(map, 'c'), 'utf8');
  const goed = samlIdp.sleutelpaar('idp.goed'), entityId = 'https://idp.rsagoed.test/meta';
  const zet = (certificaat) => api('/api/techniek/sso/saml', { org: 'rsagoed', entityId, ssoUrl: 'https://idp.rsagoed.test/sso', certificaat }, tech);
  const rij = async () => (await api('/api/techniek/sso', null, tech, 'GET')).body.koppelingen.find(k => k.org === 'rsagoed');

  const nee = await zet(kort.cert);
  assert.equal(nee.status, 400);
  assert.match(nee.body.error, /RSA-sleutel van 1024 bits.*Vraag de provider om een nieuw certificaat/);
  assert.equal((await zet(goed.cert)).status, 200);
  assert.equal((await rij()).samlBezwaar, null);

  async function samlIn(key) {
    const heen = await fetch(srv.base + '/api/sso/saml/start?org=rsagoed', { redirect: 'manual' });
    const relay = new URL(heen.headers.get('location')).searchParams.get('RelayState');
    const { xml } = samlIdp.geldig({ id: '_a' + crypto.randomBytes(6).toString('hex'), issuer: entityId, sub: 'saml-1', acs: ONS + '/api/sso/saml/acs',
      inResponseTo: relay, publiek: ONS + '/saml/metadata', email: 'pia@rsagoed.test', key });
    const r = await fetch(srv.base + '/api/sso/saml/acs', { method: 'POST', redirect: 'manual',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ SAMLResponse: Buffer.from(xml).toString('base64'), RelayState: relay }) });
    return { status: r.status, tekst: await r.text() };
  }
  assert.equal((await samlIn(goed.key)).status, 302, 'met het goede certificaat komt Pia binnen');

  // zoals een koppeling die al in de database stond voordat deze ondergrens er was
  const db = new DatabaseSync(path.join(map, 'data', 'rtg.db'));
  db.prepare('UPDATE sso_koppelingen SET saml_cert = ? WHERE org = ?').run(kort.cert, 'rsagoed');
  db.close();
  const oud = await samlIn(kort.key);
  assert.equal(oud.status, 401, 'een geldige assertie onder de korte sleutel: ' + oud.tekst);
  assert.ok(!/bits|certificaat/i.test(oud.tekst));
  await wacht(/saml\.acs geweigerd.*RSA-sleutel van 1024 bits/);
  assert.match((await rij()).samlBezwaar, /RSA-sleutel van 1024 bits/, 'de eigenaar ziet in het overzicht waarom');
});
