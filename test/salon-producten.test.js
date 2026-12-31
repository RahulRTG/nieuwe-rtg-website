/* Producten aan een Salon-bericht van een zaak (eigenaarsbesluit 30 december 2026): alleen
   eigen producten, hooguit zes, en prijs en voorraad komen bij elke lezing van de server.
   Draai: node --test test/salon-producten.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { startServer, stop, maakBetaaldRtgTestaccount } = require('./helper');

let srv, dir, lid, zaak;
async function post(pad, body, token) {
  const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json',
    ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
  return { status: r.status, body: await r.json() };
}
const inlog = async (code, rol) => { const s = (await post('/api/supplier/roster', { code })).body.staff.find(x => (rol === 'manager') === (x.role === 'manager'));
  return (await post('/api/supplier/login', { code, staffId: s.id, pin: s.role === 'manager' ? '1234' : '0000' })).body.token; };
const inFeed = async id => (await post('/api/salon/feed', {}, lid)).body.posts.find(p => p.id === id);

test.before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-salonprod-'));
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: dir, RTG_AI_UIT: '1' } });
  lid = (await post('/api/auth/register', { name: 'Kijk Lezer', email: 'kijk@example.test', phone: '0612345614', password: 'geheim12345', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' })).body.token;
  maakBetaaldRtgTestaccount(dir, 'kijk@example.test');
  zaak = await inlog('KIKUNOI', 'manager');
  assert.ok(lid && zaak);
});
test.after(async () => { if (srv) await stop(srv.child); fs.rmSync(dir, { recursive: true, force: true }); });

test('de zaak kiest uit haar eigen aanbod; vreemd, te veel en onbekend wordt geweigerd', async () => {
  const r = await post('/api/supplier/salon/producten', {}, zaak);
  assert.equal(r.status, 200);
  assert.equal(r.body.max, 6);
  assert.ok(r.body.producten.length >= 4 && r.body.producten.every(p => p.soort === 'gerecht'), 'de eigen kaart');
  const ref = p => ({ soort: p.soort, id: p.id });
  assert.equal((await post('/api/supplier/salon/post', { text: 'Zeven tegelijk', producten: [...r.body.producten, ...r.body.producten].slice(0, 7).map(ref) }, zaak)).status, 400);
  const buren = (await post('/api/gast/eten/ontdekken', {}, lid)).body, codes = JSON.stringify(buren).match(/"code":"([A-Z0-9]+)"/g).map(x => x.slice(8, -1));
  let vreemd = null;
  for (const code of codes.filter(c => c !== 'KIKUNOI')) vreemd = vreemd || ((await post('/api/gast/bezorg/kaart', { zaak: code }, lid)).body.kaart || []).find(m => !r.body.producten.some(p => p.id === m.id));
  assert.ok(vreemd, 'een echt gerecht van een andere zaak');
  for (const id of [vreemd.id, 'bestaat-niet']) assert.equal((await post('/api/supplier/salon/post', { text: 'Van een ander', producten: [{ soort: 'gerecht', id }] }, zaak)).status, 400);
  assert.equal((await post('/api/supplier/salon/post', { text: 'Geen lijst', producten: 'alles' }, zaak)).status, 400);
  assert.equal((await post('/api/supplier/salon/producten', {}, lid)).status, 401, 'een lid heeft hier niets te kiezen');
  assert.equal((await post('/api/salon/feed', {}, lid)).body.posts.some(p => /Zeven tegelijk|Van een ander|Geen lijst/.test(p.text)), false, 'geweigerd is niet geplaatst');
});

test('de kijker krijgt de prijs van nu, uitverkocht en verdwenen producten zeggen dat', async () => {
  const kaart = (await post('/api/supplier/state', {}, zaak)).body.state.menu, [a, b, c] = kaart;
  const r = await post('/api/supplier/salon/post', { text: 'Onze favorieten van deze week', producten:
    [a, b, c, a].map(m => ({ soort: 'gerecht', id: m.id, centen: 1, naam: 'Verzonnen' })) }, zaak);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  let p = await inFeed(r.body.postId);
  assert.equal(p.partner, true, 'zichtbaar zakelijk');
  assert.deepEqual(p.producten.map(x => [x.id, x.naam, x.centen, x.stand]), [a, b, c].map(m => [m.id, m.name, Math.round(m.price * 100), 'te-koop']), 'dubbel telt een keer, naam en prijs komen van de server');
  assert.equal(p.producten[0].pagina, '/apps/bestellen.html?zaak=KIKUNOI&product=' + encodeURIComponent(a.id));
  const besteld = (await post('/api/gast/bezorg/kaart', { zaak: 'KIKUNOI' }, lid)).body.kaart.find(m => m.id === a.id);
  assert.equal(p.producten[0].centen, besteld.centen, 'dezelfde prijs als op de bestelplek');

  // de zaak verandert haar kaart: het oude bericht verandert mee
  assert.equal((await post('/api/supplier/menu/86', { itemId: b.id, op: true }, zaak)).status, 200);
  const nieuw = (await post('/api/supplier/state', {}, zaak)).body.state.menu.filter(m => m.id !== c.id).map(m => (m.id === a.id ? { ...m, price: 77, publiekePrijs: 77 } : m));
  const opgeslagen = await post('/api/supplier/menu', { menu: nieuw }, zaak);
  assert.equal(opgeslagen.status, 200, JSON.stringify(opgeslagen.body));
  p = await inFeed(r.body.postId);
  const echt = opgeslagen.body.menu.find(m => m.id === a.id);
  assert.deepEqual(p.producten.map(x => [x.id, x.stand, x.centen || null]), [[a.id, 'te-koop', Math.round(echt.price * 100)], [b.id, 'uitverkocht', Math.round(b.price * 100)], [c.id, 'weg', null]]);
  assert.notEqual(echt.price, a.price);
  assert.deepEqual([p.producten[1].pagina, p.producten[2].pagina], [null, null], 'geen knop naar iets dat niet te koop is');
  // de etalage van de zaak toont hetzelfde
  const etalage = (await post('/api/salon/profiel', { code: 'KIKUNOI' }, lid)).body.items.find(i => i.id === r.body.postId);
  assert.deepEqual(etalage.producten, p.producten);
});

test('een gewoon bericht draagt geen producten', async () => {
  const r = await post('/api/supplier/salon/post', { text: 'Gewoon een groet' }, zaak);
  const p = await inFeed(r.body.postId);
  assert.ok(p && p.text.length > 0, 'het bericht staat in de feed');
  assert.deepEqual(p.producten, []);
});

/* De andere soorten: zelfde leeslaag, per soort de eigen bestelplek. */
test('oogst, winkelartikel en dienst wijzen naar hun eigen plek in de Mall', () => {
  const zaken = { B: { caps: ['boerderij'], boerderij: { producten: [{ id: 'h', naam: 'Honing', eenheid: 'pot', prijs: 9, voorraad: 2 }, { id: 'o', naam: 'Olie', prijs: 18, voorraad: 0 }, { id: 'x', naam: 'Niet te koop', prijs: 0, voorraad: 5 }] } },
    W: { caps: ['retail'], artikelen: [{ id: 't', naam: 'Tas', price: 250, varianten: [{ voorraad: 0 }] }] }, D: { caps: ['services'], services: [{ id: 'm', name: 'Massage', price: 0, duurMin: 60 }] },
    V: { caps: ['boerderij'], mall: { verborgen: true }, boerderij: { producten: [{ id: 'h', naam: 'Honing', prijs: 9, voorraad: 2 }] } } };
  const db = { capsVan: s => s.caps }, zaakMet = code => zaken[code] && { code, ...zaken[code] };
  const { zaakProducten } = require('../server/kern/mall/zaakproducten')({ db, zaakMet, isBoer: s => s.caps.includes('boerderij'), isRetail: s => s.caps.includes('retail'),
    verborgen: s => !!(s.mall && s.mall.verborgen), haalZaakKaart: () => [], stand: { voorraad: v => ({ uit: !v.some(x => x.voorraad) }) } });
  const kort = code => zaakProducten(code).map(p => [p.soort, p.naam, p.centen, p.uitverkocht, p.pagina]);
  assert.deepEqual(kort('B'), [['oogst', 'Honing', 900, false, '/apps/mall.html?zaak=B&product=h'], ['oogst', 'Olie', 1800, true, '/apps/mall.html?zaak=B&product=o']]);
  assert.deepEqual(kort('W'), [['artikel', 'Tas', 25000, true, '/apps/mall.html?zaak=W&product=t']]);
  assert.deepEqual(kort('D'), [['dienst', 'Massage', null, false, '/apps/mall.html?zaak=D&product=m']], 'zonder prijs geen verzonnen nul');
  assert.deepEqual([kort('V'), kort('ONBEKEND')], [[], []]);
});
