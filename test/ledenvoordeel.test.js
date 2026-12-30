/* ============================================================================
   HET LEDENVOORDEEL IS VAN DE ZAAK (server/kern/ledenvoordeel.js).

   De beweringen die ertoe doen:
     - zonder keuze van de zaak is er geen korting, en alleen haar manager kiest;
     - de getoonde prijs is de berekende prijs is het bedrag op de factuur;
     - de korting gaat van het geld van de zaak af: RTG legt niets bij, en de
       commerciele ronde betaalt hem ook later niet alsnog.

   Draai los: node --test test/ledenvoordeel.test.js
   ========================================================================== */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const os = require('os'); const path = require('path');
const lv = require('../server/kern/ledenvoordeel');
const { startServer, stop } = require('./helper');

const zaak = pct => ({ settings: { ledenvoordeelPct: pct } });

test('de som: per stuk op de cent, en nooit een voordeel dat niemand koos', () => {
  assert.equal(lv.prijsVoorLid(zaak(10), 22), 19.8);
  assert.equal(lv.prijsVoorLid(zaak(12.5), 19.03), 16.65);
  for (const s of [null, {}, zaak(0), zaak(-5), zaak(80), zaak('veel')])
    assert.equal(lv.prijsVoorLid(s, 22), 22, JSON.stringify(s));
  for (const leeg of [undefined, null, 0]) assert.equal(lv.prijsVoorLid(zaak(10), leeg), leeg);
  assert.equal(lv.prijsVoorLid(zaak(50), 0.01), 0.01, 'een prijs wordt nooit nul');
  assert.deepEqual(lv.regel(zaak(10), [100, 33.33], 3), { price: 360, ledenvoordeel: { pct: 10, centen: 3999 } });
  assert.deepEqual(lv.regel(zaak(0), [100, undefined], 2), { price: 200 }, 'zonder voordeel geen veld');
});

test('de keuze: 0 tot en met 50, en leeg is geen nul', () => {
  assert.deepEqual([lv.keur(0), lv.keur('12.55'), lv.keur(50)], [{ pct: 0 }, { pct: 12.6 }, { pct: 50 }]);
  for (const fout of ['', ' ', 'tien', -1, 51, Infinity]) assert.ok(lv.keur(fout).error, String(fout));
});

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-lv-'));
let srv, base, sup, office, lid;
const post = (p, b, t) => fetch(base + p, { method: 'POST',
  headers: Object.assign({ 'Content-Type': 'application/json' }, t ? { Authorization: 'Bearer ' + t } : {}),
  body: JSON.stringify(b || {}) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const partner = async code => {
  const staf = (await post('/api/supplier/roster', { code })).body.staff;
  return async rol => (await post('/api/supplier/login', { code, staffId: staf.find(m => (m.role === 'manager') === rol).id, pin: '1234' })).body.token;
};
const kies = (pct, t = sup) => post('/api/supplier/settings', { ledenvoordeelPct: pct }, t);
const goed = r => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };

test.before(async () => {
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } }); base = srv.base;
  sup = (await post('/api/supplier/login', { username: 'rahul', password: 'Imran' })).body.token;
  office = (await post('/api/auth/login', { login: 'roellie.i@gmail.com', password: 'Imran', pasApp: 'business' })).body.token;
  require('./lib/historisch-account')(TMP, { name: 'Lid Voordeel', email: 'lv@voorbeeld.nl', phone: '0612345678', password: 'geheim123', tier: 'rtg' });
  lid = (await post('/api/auth/login', { login: 'lv@voorbeeld.nl', password: 'geheim123', pasApp: 'rtg' })).body.token;
  goed(await post('/api/supplier/menu', { menu: [{ id: 'ramen', name: 'Ramen', price: 22, publiekePrijs: 22, cat: 'Warm', station: 'keuken' }] }, sup));
  assert.ok(sup && office && lid);
});
test.after(() => { stop(srv && srv.child); try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {} });

test('alleen de manager van de zaak kiest, en een onzinbedrag verandert niets', async () => {
  goed(await kies(10));
  assert.equal((await post('/api/supplier/settings', { ledenvoordeelPct: 60, ordersOpen: false }, sup)).status, 400);
  const st = (await post('/api/supplier/state', {}, sup)).body.state.settings;
  assert.equal(st.ledenvoordeelPct, 10);
  assert.notEqual(st.ordersOpen, false, 'een geweigerd verzoek zet ook de rest niet');
  const mw = (await post('/api/supplier/roster', { code: 'KIKUNOI' })).body.staff.find(m => m.role !== 'manager');
  const kok = await post('/api/supplier/login', { code: 'KIKUNOI', staffId: mw.id, pin: '5678' });
  if (kok.body.token) assert.equal((await kies(50, kok.body.token)).status, 403, 'een medewerker geeft geen korting weg');
  assert.ok((await kies(50, lid)).status >= 400, 'een lid ook niet');
});

test('de kaart, de bestelling, het geld en de factuur zijn een en hetzelfde bedrag', async () => {
  const kaart = goed(await post('/api/supplier/menu/get', { code: 'KIKUNOI' }, lid));
  assert.equal(kaart.menu.find(m => m.id === 'ramen').price, 19.8, 'getoond');
  assert.equal(kaart.supplier.ledenvoordeelPct, 10);
  const eigen = (await post('/api/supplier/state', {}, sup)).body.state.menu.find(m => m.id === 'ramen');
  assert.equal(eigen.price, 22, 'de eigen kaart van de zaak blijft haar gewone prijs');

  const saldo = async () => goed(await post('/api/supplier/pay/overzicht', {}, sup)).saldo;
  const voor = await saldo();
  const o = goed(await post('/api/order', { supplierCode: 'KIKUNOI', items: [{ id: 'ramen', qty: 3 }], allergieAkkoord: true }, lid)).order;
  assert.equal(o.total, 59.4, 'besteld');
  assert.deepEqual(o.ledenvoordeel, { pct: 10, centen: 660 });

  // de zaak wijzigt haar voordeel: deze bestelling staat vast
  goed(await kies(0));
  const p = goed(await post('/api/order/pay', { ref: o.ref }, lid));
  assert.deepEqual([p.order.payBetaaldCenten, p.order.payBijgelegdCenten], [5940, 0], 'RTG legt niets bij');
  assert.equal(p.order.voordeelOpbouw, undefined, 'en er ontstaat geen schuld van RTG');
  assert.equal(await saldo() - voor, 5940, 'de zaak ontvangt haar ledenprijs');
  const factuur = goed(await post('/api/facturen/mijn', {}, lid)).facturen.find(f => JSON.stringify(f).includes(o.ref));
  assert.match(JSON.stringify(factuur), /59\.4\b/, 'gefactureerd over wat er betaald is: ' + JSON.stringify(factuur));
  assert.doesNotMatch(JSON.stringify(factuur), /\b66\b/, 'en niet over de prijs zonder korting');

  goed(await post('/api/office/commercie/ronde', {}, office));
  assert.equal(await saldo() - voor, 5940, 'de ronde betaalt de korting niet alsnog');
  const na = goed(await post('/api/order', { supplierCode: 'KIKUNOI', items: [{ id: 'ramen', qty: 1 }], allergieAkkoord: true }, lid)).order;
  assert.deepEqual([na.total, na.ledenvoordeel], [22, undefined], 'uitgezet is uitgezet');
});

/* Elke soort aankoop zijn eigen bouwplek; een vergeten plek is een lid dat een
   lagere prijs zag dan hij betaalt. */
test('diensten, tickets, verhuur, charter, bezorging en ritten: getoond is berekend', async () => {
  const zaken = goed(await post('/api/suppliers', {}, lid)).suppliers;
  const dag = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const met = async (code, doe) => {
    const t = await (await partner(code))(true); assert.ok(t, code);
    goed(await kies(20, t)); const uit = await doe(t); goed(await kies(0, t)); return uit;
  };
  const klopt = (x, prijs, toon) => { assert.equal(x, prijs, toon); };

  const dienst = zaken.find(s => (s.services || []).some(d => d.price > 0));
  await met(dienst.code, async () => {
    const nu = goed(await post('/api/suppliers', {}, lid)).suppliers.find(s => s.code === dienst.code);
    const d = nu.services.find(x => x.price > 0), oud = dienst.services.find(x => x.id === d.id).price;
    klopt(d.price, Math.round(oud * 80) / 100, 'dienst getoond');
    let r;
    for (let n = 1; n < 8 && !(r && r.status === 200); n++) {
      const tijden = (await post('/api/booking/slots', { supplierCode: dienst.code, serviceId: d.id, date: dag(n) }, lid)).body.tijden || [];
      r = await post('/api/booking/request', { supplierCode: dienst.code, serviceId: d.id, date: dag(n), time: tijden[0] || '14:00' }, lid);
    }
    klopt(goed(r).boeking.price, d.price, 'dienst geboekt');
  });

  const tk = goed(await post('/api/tickets/aanbod', {}, lid)).partners[0], act = tk.activiteiten.find(a => a.prijs > 0);
  await met(tk.code, async () => {
    const a = goed(await post('/api/tickets/aanbod', {}, lid)).partners.find(p => p.code === tk.code).activiteiten.find(x => x.id === act.id);
    klopt(a.prijs, Math.round(act.prijs * 80) / 100, 'ticket getoond');
    const t = goed(await post('/api/ticket/koop', { supplierCode: tk.code, activiteitId: a.id, datum: dag(3), tijd: a.tijden[0], personen: 2 }, lid)).ticket;
    klopt(t.price, a.prijs * 2, 'ticket gekocht'); assert.equal(t.ledenvoordeel.pct, 20);
  });

  for (const [soort, lijst, id, boek, uit] of [['verhuur', 'autos', 'autoId', '/api/huur/boek', 'huur'], ['charter', 'boten', 'bootId', '/api/charter/boek', 'charter']]) {
    const v = goed(await post('/api/' + soort + '/aanbod', {}, lid)).partners[0], ding = v[lijst][0];
    await met(v.code, async () => {
      const nu = goed(await post('/api/' + soort + '/aanbod', {}, lid)).partners.find(p => p.code === v.code)[lijst].find(x => x.id === ding.id);
      klopt(nu.dagprijs, Math.round(ding.dagprijs * 80) / 100, soort + ' getoond');
      const r = await post(boek, { supplierCode: v.code, [id]: nu.id, van: dag(5), tot: dag(7), gasten: 1, metSkipper: true, vaarbewijs: true }, lid);
      klopt(goed(r)[uit].price, (nu.dagprijs + (soort === 'charter' ? nu.skipperPrijsPerDag || 0 : 0)) * 2, soort + ' geboekt');
    });
  }

  goed(await post('/api/supplier/bezorg/product', { name: 'Ramen om mee te nemen', price: 24 }, sup));
  goed(await post('/api/supplier/bezorg/instellingen', { aan: true, ophalen: true }, sup));
  const bz = goed(await post('/api/bezorg/partners', {}, lid)).partners[0], pr = bz.producten.find(p => p.price > 0);
  await met(bz.code, async () => {
    const nu = goed(await post('/api/bezorg/partners', {}, lid)).partners.find(p => p.code === bz.code).producten.find(p => p.id === pr.id);
    klopt(nu.price, Math.round(pr.price * 80) / 100, 'product getoond');
    const r = await post('/api/bezorg/bestel', { supplierCode: bz.code, levering: bz.ophalen ? 'ophalen' : 'bezorgen', adres: 'Proefstraat 1', items: [{ id: nu.id, qty: 2 }] }, lid);
    klopt(goed(r).order.total, Math.round(nu.price * 200) / 100, 'product besteld');
  });

  const taxi = zaken.find(s => s.type === 'taxi');
  const rit = async () => goed(await post('/api/ride/request', { supplierCode: taxi.code, to: 'Haven', toLat: 38.9, toLng: 1.43 }, lid)).ride;
  const gewoon = await rit();
  const minder = await met(taxi.code, rit);
  klopt(minder.quote, Math.round(gewoon.quote * 80) / 100, 'rit');
  assert.equal(minder.ledenvoordeel.centen, Math.round((gewoon.quote - minder.quote) * 100));
});
