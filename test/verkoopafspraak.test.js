/* De verkoopafspraak over de echte server: aanvaarden, inhouden na levering en
   teruggeven na een terugbetaling. De rekenregels zelf staan in
   test/verkoopcommissie.test.js. Draai los: node --test test/verkoopafspraak.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { startServer, stop } = require('./helper');

let srv, office, lid, sup, medewerker;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-afspraak-'));
const api = (pad, body, token) => fetch(srv.base + pad, { method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) })
  .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const goed = async (...a) => { const r = await api(...a); assert.equal(r.status, 200, a[0] + ' ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
const ronde = async () => (await goed('/api/office/commercie/ronde', {}, office)).uitslag.commissie;
const maand = async () => (await goed('/api/supplier/verkoopafspraak', {}, sup)).maand;

test.before(async () => {
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP, RTG_COMMERCIE_RONDE_MS: '3600000' } });
  office = (await goed('/api/auth/login', { login: 'roellie.i@gmail.com', password: 'Imran', pasApp: 'business' })).token;
  const u = Date.now().toString().slice(-8), email = 'afspraak' + u + '@x.nl';
  require('./lib/historisch-account')(TMP, { name: 'Koper', email, phone: '06' + u, password: 'geheim123', tier: 'rtg' });
  lid = (await goed('/api/auth/login', { login: email, password: 'geheim123', pasApp: 'rtg' })).token;
  sup = (await goed('/api/supplier/login', { username: 'rahul', password: 'Imran' })).token;
  const staf = (await goed('/api/supplier/roster', { code: 'KIKUNOI' })).staff.find(s => s.role !== 'manager');
  medewerker = (await goed('/api/supplier/login', { code: 'KIKUNOI', staffId: staf.id, pin: '5678' })).token;
  await goed('/api/supplier/menu', { menu: [{ id: 'ramen', name: 'Ramen', price: 110, publiekePrijs: 110, cat: 'Warm', station: 'keuken', sectie: 'warm' }] }, sup);
});
test.after(async () => { await stop(srv && srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

async function koop() {
  const o = (await goed('/api/order', { supplierCode: 'KIKUNOI', items: [{ id: 'ramen', qty: 1 }] }, lid)).order;
  return (await goed('/api/order/pay', { ref: o.ref }, lid)).order;
}
async function lever(ref) {
  for (const status of ['in bereiding', 'klaar', 'geserveerd']) await goed('/api/supplier/order/status', { ref, status }, sup);
}
const lidSaldo = async () => (await goed('/api/pay/overzicht', {}, lid));

test('zonder vastgelegd abonnement kan de zaak niet aanvaarden; een medewerker nooit', async () => {
  const b = await goed('/api/supplier/verkoopafspraak', {}, sup);
  assert.deepEqual([b.verkoper, b.afspraak], [null, null]);
  assert.equal((await api('/api/supplier/verkoopafspraak', {}, medewerker)).status, 403);
  assert.equal((await api('/api/supplier/verkoopafspraak/aanvaard', { versie: b.versie, land: 'NL', akkoord: true }, medewerker)).status, 403);
  assert.equal((await api('/api/supplier/verkoopafspraak/aanvaard', { versie: b.versie, land: 'NL', akkoord: true }, sup)).body.code, 'ABONNEMENT_ONBEKEND');
});

test('een verkoop van voor het akkoord blijft op nul', async () => {
  const o = await koop(); await lever(o.ref);
  assert.equal((await ronde()).gelukt, 0);
  await goed('/api/office/commercie/zaakabonnement/zet', { code: 'KIKUNOI', pas: 'gratis' }, office);
  const b = await goed('/api/supplier/verkoopafspraak', {}, sup);
  assert.equal((await api('/api/supplier/verkoopafspraak/aanvaard', { versie: b.versie, land: 'NL' }, sup)).status, 400, 'zonder vinkje niet');
  assert.equal((await api('/api/supplier/verkoopafspraak/aanvaard', { versie: 'oud', land: 'NL', akkoord: true }, sup)).status, 409);
  const na = await goed('/api/supplier/verkoopafspraak/aanvaard', { versie: b.versie, land: 'NL', akkoord: true }, sup);
  const nog = await goed('/api/supplier/verkoopafspraak/aanvaard', { versie: b.versie, land: 'NL', akkoord: true }, sup);
  assert.deepEqual(nog.afspraak, na.afspraak, 'nog een keer tikken verandert niets');
  assert.equal((await ronde()).gelukt, 0);
  assert.equal((await maand()).aantal, 0);
});

test('na levering houdt RTG 15 procent plus btw in, zichtbaar op de afrekening en in de boekhouding', async () => {
  const o = await koop();
  assert.equal((await ronde()).gelukt, 0, 'betaald maar nog niet geleverd');
  await lever(o.ref);
  assert.deepEqual([(await ronde()).centen, (await ronde()).centen], [1815, 0]);
  const r = (await maand()).rijen[0];
  assert.deepEqual([r.ref, r.pct, r.grondslagCenten, r.commissieCenten, r.btwCenten, r.status], [o.ref, 15, 10000, 1500, 315, 'verrekend']);
  assert.equal((await goed('/api/supplier/finance', {}, sup)).commissie.commissieCenten, 1500);
  const csv = await fetch(srv.base + '/api/supplier/finance/export', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + sup }, body: '{"formaat":"csv"}' }).then(x => x.text());
  assert.match(csv, new RegExp(o.ref));

  // terugstorten: het lid krijgt echt geld, de zaak haar commissie
  const voor = (await lidSaldo()).saldo;
  const t = await goed('/api/supplier/refund', { ref: o.ref }, sup);
  assert.equal(t.order.payTerugCenten, 11000);
  assert.equal((await lidSaldo()).saldo - voor, 11000, 'het geld staat op het saldo van het lid');
  assert.equal((await api('/api/supplier/refund', { ref: o.ref }, sup)).status, 409);
  assert.deepEqual([(await ronde()).terugCenten, (await ronde()).terugCenten], [1815, 0]);
  assert.equal((await maand()).totaalCenten, 0);
});

test('een geweigerde betaalde bestelling geeft het lid zijn geld terug', async () => {
  const o = await koop(), voor = (await lidSaldo()).saldo;
  const r = await goed('/api/supplier/order/status', { ref: o.ref, status: 'geweigerd' }, sup);
  assert.equal(r.order.refunded, true);
  assert.equal((await lidSaldo()).saldo - voor, 11000);
});

test('na de overstap naar een betaald abonnement is een betaald lid gratis', async () => {
  await goed('/api/office/commercie/zaakabonnement/zet', { code: 'KIKUNOI', pas: 'business' }, office);
  const o = await koop(); await lever(o.ref); await ronde();
  const r = (await maand()).rijen.find(x => x.ref === o.ref);
  assert.deepEqual([r.pct, r.inhoudingCenten, r.status], [0, 0, 'geen']);
});

test('het kantoor ziet de afspraak en legt de btw vast, met de boardroom als poort', async () => {
  const k = await goed('/api/office/commissie', {}, office);
  assert.equal(k.afspraken.find(a => a.code === 'KIKUNOI').btwProfiel, 'nl-21');
  assert.equal((await api('/api/office/commissie', {}, lid)).status, 401);
  assert.equal((await api('/api/office/commissie/btw', { zaak: 'KIKUNOI', profiel: 'verzonnen' }, office)).status, 400);
  for (let i = 0; i < 2; i++) assert.equal((await goed('/api/office/commissie/btw', { zaak: 'KIKUNOI', profiel: 'nl-21' }, office)).btwProfiel, 'nl-21');
  assert.equal((await api('/api/office/commissie/besluit', { zaak: 'KIKUNOI', ref: 'BESTAAT-NIET', besluit: 'gratis' }, office)).status, 404);
  assert.equal((await api('/api/office/commissie/besluit', { zaak: 'KIKUNOI', ref: 'X', besluit: 'gratis' }, sup)).status, 401);
});

test('factuurgegevens: alleen de manager, ongeldig wordt geweigerd, twee keer hetzelfde is een keer', async () => {
  const g = { naam: 'Kikunoi BV', adres: 'Kade 1', plaats: '1011 AB Amsterdam', btwNummer: '' };
  assert.equal((await api('/api/supplier/verkoopafspraak/factuurgegevens', g, medewerker)).status, 403);
  assert.equal((await api('/api/supplier/verkoopafspraak/factuurgegevens', { ...g, naam: '' }, sup)).status, 400);
  const een = await goed('/api/supplier/verkoopafspraak/factuurgegevens', g, sup);
  const twee = await goed('/api/supplier/verkoopafspraak/factuurgegevens', g, sup);
  assert.equal(een.factuur.gegevens.naam, 'Kikunoi BV');
  assert.deepEqual(twee.factuur.gegevens, een.factuur.gegevens);
});
