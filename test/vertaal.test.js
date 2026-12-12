/* RTG Vertaler: een dunne route op de bestaande vertaalmotor. Zonder
   AI-sleutel vertaalt het huiswoordenboek (nl<->en) en is de app eerlijk
   over wat niet lukt (vertaald:false), nooit kapot. Dicht zonder token.
   Draai los: node --test test/vertaal.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop } = require('./helper');

let srv, base, token;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-vertaal-'));

function api(pad, body, tok) {
  return fetch(base + (pad.startsWith('/api/') ? pad : '/api/vertaal' + pad), { method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (tok || token) },
    body: JSON.stringify(body || {}) })
    .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
}

test.before(async () => {
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP, RTG_AI_UIT: '1', ANTHROPIC_API_KEY: '', RTG_DEMO: '1' } });
  base = srv.base;
  const u = Date.now().toString().slice(-8);
  const r = await fetch(base + '/api/auth/register', { method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Taallid', email: 'vt' + u + '@x.nl', phone: '06' + u,
      password: 'geheim123', geboortedatum: '1990-03-03', geslacht: 'v', tier: 'rtg', pasApp: 'rtg' }) });
  token = (await r.json()).token;
  /* Nieuwe registraties zijn bewust altijd gratis. Office test hier de
     betaalde lid-ingang; gebruik daarvoor de bestaande modelvrije demo-pas,
     zodat de test niet de registratiegrens hoeft te omzeilen. */
  const demo = await fetch(base + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tier: 'rtg', pasApp: 'rtg' }) });
  token = (await demo.json()).token;
});
test.after(() => {
  stop(srv && srv.child);
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
});

test('1. de talenlijst staat klaar en de route is dicht zonder token', async () => {
  const t = await api('/api/vertaal/talen', {});
  assert.equal(t.status, 200);
  assert.ok(t.body.talen.length >= 10, 'een ruime lijst talen');
  assert.ok(t.body.talen.some(x => x[0] === 'nl') && t.body.talen.some(x => x[0] === 'ja'));
  const dicht = await api('/api/vertaal', { tekst: 'hallo', naar: 'en' }, 'nep');
  assert.equal(dicht.status, 401, 'zonder geldig token geen vertaling');
});

test('2. zonder AI-sleutel vertaalt het huiswoordenboek nl->en echt', async () => {
  const r = await api('/api/vertaal', { tekst: 'hallo', naar: 'en', van: 'nl' });
  assert.equal(r.status, 200);
  assert.equal(r.body.tekst.toLowerCase(), 'hello', 'het huiswoordenboek vertaalt echt');
  assert.equal(r.body.vertaald, true);
});

test('3. eerlijk bij wat niet kan: lege tekst is een nette fout, een verre taal geen neptaal', async () => {
  const leeg = await api('/api/vertaal', { tekst: '   ', naar: 'en' });
  assert.equal(leeg.status, 400);
  // een taal buiten het huiswoordenboek: de motor mag terugvallen, maar moet
  // dat via vertaald:false eerlijk zeggen in plaats van onzin te verzinnen
  const ver = await api('/api/vertaal', { tekst: 'goedemorgen', naar: 'ja', van: 'nl' });
  assert.equal(ver.status, 200, 'nooit kapot');
  assert.ok(typeof ver.body.vertaald === 'boolean', 'de eerlijkheidsvlag reist mee');
});

test('4. vaste boodschappen worden volledig vertaald, een onbekende regel blijft geheel intact', async () => {
  const tekst = 'Hallo!\nBedankt!';
  const r = await api('/api/vertaal', { tekst, naar: 'en', van: 'nl' });
  assert.equal(r.status, 200); assert.equal(r.body.tekst, 'Hello!\nThanks!');
  assert.equal(r.body.ai, false); assert.equal(r.body.handmatig, false);
  const onbekend = tekst + '\nEen afspraak die niet in het woordenboek staat.';
  const u = await api('/api/vertaal', { tekst: onbekend, naar: 'en', van: 'nl' });
  assert.equal(u.body.tekst, onbekend); assert.equal(u.body.vertaald, false);
  assert.equal(u.body.handmatig, true);
});

test('5. Office gebruikt dezelfde vaste vertaling voor een strikt document, met bewaren en heropenen', async () => {
  const gemaakt = await api('/api/kantoorpakket/maak', { soort: 'tekst', titel: 'Vaste boodschappen' });
  assert.equal(gemaakt.status, 200);
  const id = gemaakt.body.id, tekst = '<p>Hallo!</p><p>Bedankt!</p>';
  assert.equal((await api('/api/kantoorpakket/bewaar', { id, inhoud: { tekst } })).status, 200);
  assert.equal((await api('/api/kantoorpakket/beheer', { id, classificatie: 'strikt' })).status, 200);
  const r = await api('/api/kantoorpakket/ai', { id, opdracht: 'engels' });
  assert.equal(r.status, 200); assert.equal(r.body.ai, false);
  assert.equal(r.body.voorstel, 'Hello!\nThanks!');
  assert.equal((await api('/api/kantoorpakket/open', { id })).body.inhoud.tekst, tekst);
  assert.equal((await api('/api/kantoorpakket/bewaar', { id, inhoud: { tekst: r.body.voorstel } })).status, 200);
  assert.equal((await api('/api/kantoorpakket/open', { id })).body.inhoud.tekst, r.body.voorstel);
  assert.equal((await api('/api/kantoorpakket/ai', { id, opdracht: 'engels' }, 'ongeldig')).status, 401);
});
