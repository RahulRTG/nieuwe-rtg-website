/* De hele weg van een gratis ondernemer over de echte server: een gratis account
   meldt een zaak aan, RTG keurt haar goed, en zij gaat pas online nadat zij de
   verkoopafspraak met 15% commissie heeft aanvaard (PRIJZEN.md par. 9).
   Draai los: node --test test/gratis-ondernemer.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { startServer, stop } = require('./helper');

let srv, eigenaar, office, zaak, code;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-gratis-'));
const api = (pad, body, token) => fetch(srv.base + pad, { method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) })
  .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const goed = async (...a) => { const r = await api(...a); assert.equal(r.status, 200, a[0] + ' ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
const u = Date.now().toString().slice(-7), email = 'gratis' + u + '@rtg.test', password = 'Wachtwoord123';
const stap = (b, id) => b.stappen.find(x => x.id === id);

test.before(async () => {
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP, RTG_COMMERCIE_RONDE_MS: '3600000' } });
  office = (await goed('/api/auth/login', { login: 'roellie.i@gmail.com', password: 'Imran', pasApp: 'business' })).token;
  const r = await goed('/api/auth/register', { name: 'Gratis Ondernemer', email, phone: '+3161' + u, password, geboortedatum: '1988-03-11', tier: 'guest' });
  assert.equal(r.state.user.tier, 'guest');
  eigenaar = r.token;
});
test.after(async () => { await stop(srv && srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('een gratis account meldt een zaak aan en RTG keurt haar goed op de gratis basis', async () => {
  const aanvraag = await goed('/api/partner/apply', { company: 'Gratis Tafel BV', type: 'restaurant', city: 'Rotterdam',
    contactName: 'A. Vragende', email, akkoord: true, bevoegd: true, waarheidsgetrouw: true, kvkNummer: '68750110',
    vestigingsnummer: '000037178598', bewijzen: { nvwa: 'NVWA-ROTTERDAM-' + u } }, eigenaar);
  assert.equal(aanvraag.abonnement, 'gratis', 'de aanvrager hoort meteen welke basis de zaak krijgt');
  const mijn = (await goed('/api/office/state', {}, office)).state.partnerApplications.find(a => a.company === 'Gratis Tafel BV');
  for (const eis of mijn.toelating.eisen) {
    const nvt = eis.id === 'vergunningenscan';
    await goed('/api/office/partner/controle', { id: mijn.id, onderdeel: eis.id, uitkomst: nvt ? 'niet_van_toepassing' : 'geverifieerd',
      referentie: nvt ? 'Geen extra lokale vergunning nodig' : 'Officieel register ' + eis.id }, office);
  }
  const besluit = await goed('/api/office/partner/decide', { id: mijn.id, action: 'goedkeuren' }, office);
  assert.equal(besluit.abonnement, 'gratis');
  code = besluit.code;
});

test('de eigenaar logt in met het eigen account en is manager van de zaak', async () => {
  const r = await goed('/api/supplier/mijn/login', { login: email, password });
  zaak = r.token;
  const b = await goed('/api/supplier/verkoopafspraak', {}, zaak);
  assert.deepEqual([b.verkoper, b.afspraak], ['gratis', null]);
});

test('zonder kassa in het abonnement geen kassastap, en zonder akkoord niet online', async () => {
  let b = await goed('/api/supplier/poort', {}, zaak);
  assert.equal(stap(b, 'kassa'), undefined);
  assert.ok(!b.rondleidingen.some(r => r.id === 'kassa'));
  assert.equal(stap(b, 'afspraak').klaar, false);
  const kassa = await api('/api/supplier/kassa/parkeer', { regels: [] }, zaak);
  assert.equal(kassa.status, 402, 'de kassa hoort bij een betaald abonnement: ' + JSON.stringify(kassa.body));
  await goed('/api/supplier/salon/bio', { bio: 'Een kleine tafel met verse producten uit de streek.',
    foto: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' }, zaak);
  b = await goed('/api/supplier/poort/rondleiding', { id: 'werk' }, zaak);
  assert.deepEqual(b.stappen.filter(x => !x.klaar).map(x => x.id), ['afspraak'], 'alleen het akkoord ontbreekt nog');
  const nee = await api('/api/supplier/poort/online', { online: true }, zaak);
  assert.equal(nee.status, 409);
  assert.match(nee.body.error, /verkoopafspraak aanvaard/);
});

test('na het akkoord gaat de zaak online', async () => {
  const { versie } = await goed('/api/supplier/verkoopafspraak', {}, zaak);
  await goed('/api/supplier/verkoopafspraak/aanvaard', { versie, land: 'NL', akkoord: true }, zaak);
  const b = await goed('/api/supplier/poort/online', { online: true }, zaak);
  assert.deepEqual([b.klaar, b.online], [true, true]);
});

test('een bestaande zaak krijgt geen nieuwe stap', async () => {
  const oud = (await goed('/api/supplier/login', { username: 'rahul', password: 'Imran' })).token;
  const b = await goed('/api/supplier/poort', {}, oud);
  assert.equal(stap(b, 'afspraak'), undefined);
  assert.ok(stap(b, 'kassa'));
});

test('zonder account meldt niemand een zaak aan', async () => {
  const r = await api('/api/partner/apply', { company: 'Niemand BV' });
  assert.equal(r.status, 403);
  assert.match(r.body.error, /eigen RTG-account/);
});
