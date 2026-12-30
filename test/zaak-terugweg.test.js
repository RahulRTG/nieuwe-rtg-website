/* DE ZAAK GEEFT GELD TERUG -- en niet alleen een vlag.

   WAAROM DEZE TOETS ER IS

   Tot 29 december 2026 deden drie handelingen van de zaak alsof ze geld
   teruggaven: een betaalde bestelling terugstorten, een betaalde bestelling
   weigeren en een betaalde rit weigeren. Ze zetten `refunded` of 'geweigerd',
   stuurden het lid "U ontvangt EUR x retour", en boekten niets. De zaak hield
   het geld; het lid kon daarna zelf niet meer annuleren, want de bon stond al
   dicht. De annulering door het LID deed het wel goed (pay.terugZaak); de zaak
   had een eigen, lege terugweg.

   Nu loopt alles langs die ene terugweg (kern/ervaring/leden/annuleren.js,
   stortTerugNaarLid), en de volgorde is: eerst het geld, dan de stand.

   WAT HIER WORDT NAGETROKKEN, met echte saldi aan beide kanten

   1. Terugstorten boekt het bedrag terug: lid erbij, zaak eraf.
   2. Twee keer terugstorten is een keer terugbetalen.
   3. Een betaalde bestelling weigeren is ook een terugbetaling.
   4. Een betaalde rit weigeren is ook een terugbetaling.
   5. Een onbetaalde bestelling weigeren boekt niets. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { startServer, stop, maakBetaaldRtgTestaccount } = require('./helper');

let BASE, child, KIKU, MKKX;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-zaakterug-'));
const post = (pad, body, token) => fetch(BASE + pad, {
  method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
  body: JSON.stringify(body || {})
}).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));

async function maakLid(naam, betaald) {
  const u = String(Date.now()) + Math.floor(Math.random() * 1000);
  const email = 'zt' + u + '@voorbeeld.nl';
  const reg = await post('/api/auth/register', { name: naam, email,
    phone: '06' + u.slice(-8), password: 'geheim123', geboortedatum: '1990-05-05', geslacht: 'v', tier: 'rtg', pasApp: 'rtg' });
  assert.ok(reg.body.token, 'lid aangemaakt: ' + JSON.stringify(reg.body).slice(0, 160));
  if (!betaald) return reg.body.token;
  // een rit vraagt een betaald lidmaatschap; de fixture zet dat alleen in deze testdatamap
  maakBetaaldRtgTestaccount(TMP, email);
  const login = await post('/api/auth/login', { email, password: 'geheim123' });
  return login.body.token || reg.body.token;
}
async function manager(code) {
  const roster = (await post('/api/supplier/roster', { code })).body;
  const mgr = roster.staff.find(x => x.role === 'manager') || roster.staff[0];
  const t = (await post('/api/supplier/login', { code, staffId: mgr.id, pin: '1234' })).body.token;
  assert.ok(t, code + ' is ingelogd');
  return t;
}
const saldoLid = async lid => (await post('/api/pay/overzicht', {}, lid)).body.saldo;
const saldoZaak = async sup => (await post('/api/supplier/pay/overzicht', {}, sup)).body.saldo;

test.before(async () => {
  ({ child, base: BASE } = await startServer({ env: { RTG_DATA_DIR: TMP, SMTP_URL: '' } }));
  KIKU = await manager('KIKUNOI'); MKKX = await manager('MKKX');
  assert.equal((await post('/api/supplier/bezorg/product', { name: 'Omakase-box', price: 48.5 }, KIKU)).status, 200);
  await post('/api/supplier/bezorg/instellingen', { aan: true, bezorgen: true }, KIKU);
});
test.after(() => { stop(child); try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {} });

async function betaaldeBestelling(lid) {
  const p = (await post('/api/bezorg/partners', {}, lid)).body.partners.find(x => x.code === 'KIKUNOI');
  const b = await post('/api/bezorg/bestel', { supplierCode: 'KIKUNOI', levering: 'bezorgen',
    items: [{ id: p.producten[0].id, qty: 1 }], adres: 'Carrer de la Mar 10' }, lid);
  assert.equal(b.status, 200, JSON.stringify(b.body).slice(0, 200));
  return b.body.order;
}

test('terugstorten boekt het geld echt terug, en precies een keer', async () => {
  const lid = await maakLid('Terug een');
  const o = await betaaldeBestelling(lid);
  const lid0 = await saldoLid(lid), zaak0 = await saldoZaak(KIKU);
  assert.equal((await post('/api/order/pay', { ref: o.ref }, lid)).status, 200);
  const lid1 = await saldoLid(lid), zaak1 = await saldoZaak(KIKU);
  const betaald = zaak1 - zaak0;
  assert.ok(betaald > 0, 'de zaak ontving geld bij het betalen');

  const r = await post('/api/supplier/refund', { ref: o.ref }, KIKU);
  assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 200));
  assert.equal(r.body.viaPay, true);
  // ZAKT OP: zonder stortTerug in /api/supplier/refund (de oude vlag-zonder-geld)
  assert.equal(await saldoZaak(KIKU), zaak0, 'de zaak heeft het bedrag niet meer');
  assert.equal(await saldoLid(lid), lid1 + betaald, 'het lid heeft het bedrag terug');

  const nog = await post('/api/supplier/refund', { ref: o.ref }, KIKU);
  assert.equal(nog.status, 409, 'een tweede terugstorting wordt geweigerd');
  assert.equal(await saldoZaak(KIKU), zaak0, 'en boekt niet nogmaals');
  assert.equal(await saldoLid(lid), lid1 + betaald);
  void lid0;
});

test('een betaalde bestelling weigeren is een terugbetaling', async () => {
  const lid = await maakLid('Terug twee');
  const o = await betaaldeBestelling(lid);
  const zaak0 = await saldoZaak(KIKU);
  assert.equal((await post('/api/order/pay', { ref: o.ref }, lid)).status, 200);
  const lid1 = await saldoLid(lid), betaald = (await saldoZaak(KIKU)) - zaak0;
  const r = await post('/api/supplier/order/status', { ref: o.ref, status: 'geweigerd' }, KIKU);
  assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 200));
  // ZAKT OP: zonder de terugbetaling in de geweigerd-tak van order/status
  assert.equal(await saldoZaak(KIKU), zaak0, 'de zaak houdt het geld van een geweigerde bon niet');
  assert.equal(await saldoLid(lid), lid1 + betaald);
  assert.equal(r.body.order.refunded, true);
  // en daarna nog terugstorten kan niet dubbel
  assert.equal((await post('/api/supplier/refund', { ref: o.ref }, KIKU)).status, 409);
  assert.equal(await saldoZaak(KIKU), zaak0);
});

test('een onbetaalde bestelling weigeren boekt niets', async () => {
  const lid = await maakLid('Terug drie');
  const o = await betaaldeBestelling(lid);
  const zaak0 = await saldoZaak(KIKU), lid0 = await saldoLid(lid);
  const r = await post('/api/supplier/order/status', { ref: o.ref, status: 'geweigerd' }, KIKU);
  assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 200));
  assert.equal(await saldoZaak(KIKU), zaak0); assert.equal(await saldoLid(lid), lid0);
  assert.ok(!r.body.order.refunded, 'niets betaald is niets terugbetaald');
});

test('een betaalde rit weigeren is een terugbetaling', async () => {
  const lid = await maakLid('Terug rit', true);
  const rit = await post('/api/ride/request', { supplierCode: 'MKKX', toCode: 'KIKUNOI', passengers: 1 }, lid);
  assert.equal(rit.status, 200, JSON.stringify(rit.body).slice(0, 200));
  const ref = rit.body.ride.ref;
  const zaak0 = await saldoZaak(MKKX);
  assert.equal((await post('/api/ride/pay', { ref }, lid)).status, 200);
  const lid1 = await saldoLid(lid), betaald = (await saldoZaak(MKKX)) - zaak0;
  assert.ok(betaald > 0, 'de vervoerder ontving geld');
  const r = await post('/api/supplier/ride/status', { ref, status: 'geweigerd' }, MKKX);
  assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 200));
  // ZAKT OP: zonder de terugbetaling in /api/supplier/ride/status
  assert.equal(await saldoZaak(MKKX), zaak0, 'de vervoerder houdt het geld van een geweigerde rit niet');
  assert.equal(await saldoLid(lid), lid1 + betaald);
});
