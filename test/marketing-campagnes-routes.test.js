/* De Call Tracker tegen een echte server (MARKETING.md par. 6.6a): een manager
   maakt een campagnelink; een lid boekt (FUEGO, Mall) of reserveert (KIKUNOI,
   Foodcourt) met die code; de zaak ziet een totaal per campagne. Op de boeking
   of reservering zelf komt niets. Draai: node --test test/marketing-campagnes-routes.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, maakBetaaldRtgTestaccount } = require('./helper');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-campagnes-'));
let srv, base, lid, fuego, fuegoMw, kik;
// De n-de WERKDAG vanaf nu: de agenda van een zaak staat standaard ma t/m vr open.
const dagPlus = (n) => {
  const d = new Date();
  while (n > 0) { d.setUTCDate(d.getUTCDate() + 1); if (d.getUTCDay() % 6) n--; }
  return d.toISOString().slice(0, 10);
};
function api(pad, body, token) {
  const h = { 'Content-Type': 'application/json' };
  if (token) h.Authorization = 'Bearer ' + token;
  return fetch(base + pad, { method: 'POST', headers: h, body: JSON.stringify(body || {}) })
    .then(async (r) => ({ status: r.status, body: await r.json().catch(() => ({})) }));
}
async function login(code, rol, pin) {
  const roster = (await api('/api/supplier/roster', { code })).body.staff;
  const m = roster.find((x) => (rol === 'manager' ? x.role === 'manager' : x.role !== 'manager'));
  return (await api('/api/supplier/login', { code, staffId: m.id, pin })).body.token;
}

test.before(async () => {
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP, RTG_ENC_KEY: 'test-encryptiesleutel-1234567890' } });
  base = srv.base;
  const reg = await api('/api/auth/register', { name: 'Campagne Lid', email: 'campagne@x.nl', phone: '0699887755',
    password: 'geheim123', geboortedatum: '1990-03-03', tier: 'rtg', pasApp: 'rtg' });
  maakBetaaldRtgTestaccount(TMP, 'campagne@x.nl');
  lid = reg.body.token;
  fuego = await login('FUEGO', 'manager', '1234');
  fuegoMw = await login('FUEGO', 'medewerker', '5678');
  kik = await login('KIKUNOI', 'manager', '1234');
  assert.ok(lid && fuego && kik);
});
test.after(() => { stop(srv && srv.child); try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {} });

test('1. een campagnelink telt een boeking in de Mall, alleen als totaal', async () => {
  assert.equal((await api('/api/supplier/marketing/analyse/campagnes', {}, fuegoMw)).status, 403);
  assert.equal((await api('/api/supplier/marketing/analyse/campagnes/maak', { naam: 'x' }, fuegoMw)).status, 403);
  const leeg = await api('/api/supplier/marketing/analyse/campagnes', {}, fuego);
  assert.equal(leeg.status, 200);
  assert.equal(leeg.body.waar, 'mall');
  assert.equal((await api('/api/supplier/marketing/analyse/campagnes/maak', { naam: ' ' }, fuego)).status, 400);
  const m = await api('/api/supplier/marketing/analyse/campagnes/maak', { naam: 'Najaarsactie' }, fuego);
  assert.equal(m.status, 200, JSON.stringify(m.body));
  const code = m.body.campagne.code;
  assert.equal(m.body.campagne.link, '/apps/mall.html?zaak=FUEGO&campagne=' + code);
  const b = await api('/api/booking/request', { supplierCode: 'FUEGO', serviceId: 's1', date: dagPlus(3), time: '11:00', campagne: code }, lid);
  assert.equal(b.status, 200, JSON.stringify(b.body));
  assert.equal(JSON.stringify(b.body.boeking).includes(code), false, 'op de boeking komt geen campagne');
  await api('/api/booking/request', { supplierCode: 'FUEGO', serviceId: 's1', date: dagPlus(4), time: '11:00' }, lid);
  const l = await api('/api/supplier/marketing/analyse/campagnes', {}, fuego);
  assert.deepEqual(l.body.campagnes.map((c) => [c.naam, c.boeking, c.reservering]), [['Najaarsactie', 1, 0]]);
  assert.match(l.body.nietGemeten, /Wie boekte/);
  assert.equal(/campagne@|Campagne Lid/.test(JSON.stringify(l.body)), false);
});

test('2. een reservering in de Foodcourt telt; een code van een andere zaak niet', async () => {
  const fuegoCode = (await api('/api/supplier/marketing/analyse/campagnes', {}, fuego)).body.campagnes[0].code;
  const m = await api('/api/supplier/marketing/analyse/campagnes/maak', { naam: 'Kerstdiner' }, kik);
  assert.equal(m.status, 200, JSON.stringify(m.body));
  assert.match(m.body.campagne.link, /^\/apps\/foodcourt\.html\?zaak=KIKUNOI&campagne=/);
  const r = await api('/api/reserveer', { supplierCode: 'KIKUNOI', datum: dagPlus(5), tijd: '19:00', personen: 2, campagne: m.body.campagne.code }, lid);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const r2 = await api('/api/reserveer', { supplierCode: 'KIKUNOI', datum: dagPlus(6), tijd: '19:00', personen: 2, campagne: fuegoCode }, lid);
  assert.equal(r2.status, 200, JSON.stringify(r2.body));
  const l = (await api('/api/supplier/marketing/analyse/campagnes', {}, kik)).body;
  assert.deepEqual(l.campagnes.map((c) => [c.naam, c.boeking, c.reservering]), [['Kerstdiner', 0, 1]]);
  assert.equal((await api('/api/supplier/marketing/analyse/campagnes', {}, fuego)).body.campagnes[0].reservering, 0);
});
