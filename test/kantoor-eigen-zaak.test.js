/* NIEMAND OP KANTOOR BESLIST OVER ZIJN EIGEN GELD, en wie geld teruggeeft doet dat op naam.
   Een retour of weigering bij het eigen merk, een klacht bij de balie en de loonrun, langs
   de echte routes. Draai los: node --test test/kantoor-eigen-zaak.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const lusFixture = require('./lib/lus-fixture');
const { maakBetaaldRtgTestaccount, kantoorKoppelBody } = require('./helper');

let f, gedeeld, koper, koperKantoor;
test.before(async () => {
  f = await lusFixture('eigenzaak');
  gedeeld = (await f.ok('/api/office/login', { code: 'RTG-OFFICE' })).token;
  // een medewerker die zelf ook lid is en bij het eigen merk koopt
  koper = await f.lid('Kantoor Koper');
  maakBetaaldRtgTestaccount(f.map, koper.email);
  await f.ok('/api/account/koppel', await kantoorKoppelBody(f.base, koper.token), koper.token);
  koperKantoor = (await f.ok('/api/account/start', { rol: 'kantoor' }, koper.token)).token;
});
test.after(() => f && f.klaar());

const saldo = async () => (await f.ok('/api/pay/overzicht', {}, koper.token)).saldo;
const log = async () => (await f.ok('/api/office/boardroom', {}, f.een)).audit;
async function koop(sleutel) {
  const keus = { slug: 'rtg-pda', aantal: 1, sleutel }, { totaal } = (await f.post('/api/mall/bestel', keus, koper.token)).body;
  return (await f.ok('/api/mall/bestel', { ...keus, totaal }, koper.token)).bestelling.id;
}

test('een bestelling weigeren betaalt terug: niet met de gedeelde code en niet voor uzelf', async () => {
  const id = await koop('w1'), voor = await saldo(), weiger = t => f.post('/api/office/mall/bestelling', { id, actie: 'weiger', reden: 'Niet op voorraad' }, t);
  const zonder = await weiger(gedeeld);
  assert.deepEqual([zonder.status, zonder.body.watNu], [403, 'inloggen-op-naam']);
  const zelf = await weiger(koperKantoor);
  assert.equal(zelf.status, 403); assert.match(zelf.body.error, /eigen aankoop/);
  assert.equal(await saldo(), voor, 'er is niets teruggegaan');
  assert.equal((await weiger(f.een)).status, 200);
  assert.ok(await saldo() > voor);
  assert.equal((await weiger(f.een)).body.herhaald, true);
});

test('een retour: elke stap op naam, nooit van uzelf, en in het logboek staat wie het deed', async () => {
  const id = await koop('r1');
  for (const actie of ['aanvaard', 'klaar', 'afrond']) await f.ok('/api/office/mall/bestelling', { id, actie }, gedeeld);   // hier beweegt geen geld
  const k = (await f.ok('/api/commerce/retour/bestellingen', {}, koper.token)).bestellingen.find(x => x.orderRef === id);
  const rid = (await f.ok('/api/commerce/retour/vraag', { orderRef: id, koopbaarId: k.koopbaarId, grond: 'defect' }, koper.token)).retour.id;
  const zet = (b, t) => f.post('/api/office/mall/retour', { id: rid, ...b }, t);
  assert.equal((await zet({ naar: 'aanvaard' }, gedeeld)).status, 403);
  assert.equal((await zet({ naar: 'aanvaard' }, koper.token)).status, 401);
  const zelf = await zet({ naar: 'aanvaard' }, koperKantoor);
  assert.equal(zelf.status, 403); assert.match(zelf.body.error, /eigen aankoop/);
  assert.equal((await zet({ naar: 'aanvaard' }, f.een)).status, 200);
  await f.ok('/api/commerce/retour/verstuurd', { id: rid }, koper.token);
  assert.equal((await zet({ naar: 'beoordeeld', staat: 'beschadigd' }, f.een)).status, 200);
  assert.equal((await zet({ naar: 'afgehandeld', uitkomst: 'geld-terug' }, f.een)).status, 200);
  const voor = await saldo();
  assert.equal((await zet({ naar: 'terugbetaald' }, koperKantoor)).status, 403);
  assert.equal((await zet({ naar: 'terugbetaald' }, gedeeld)).status, 403);
  assert.equal(await saldo(), voor);
  for (const _ of [1, 2]) assert.equal((await zet({ naar: 'terugbetaald' }, f.een)).status, 200);
  assert.equal(await saldo() - voor, k.centen);
  const regels = (await log()).filter(r => r.wat.includes(rid) && /terugbetaald/.test(r.wat));
  assert.equal(regels.length, 1, 'een keer, ook bij een dubbele klik');
  assert.match(regels[0].wie, /^user-\d+$/);
  const mijn = (await f.ok('/api/commerce/retour/mijn', {}, koper.token)).retouren.find(r => r.id === rid);
  assert.doesNotMatch(JSON.stringify(mijn), /user-/, 'het lid leest niet wie het deed');
});

test('een tweede account van dezelfde mens is geen collega', async () => {
  const routes = {}, stil = () => {}, gezet = [];
  require('../server/routes/office/mall')({ kern: { app: { post: (p, ...h) => { routes[p] = h.pop(); } }, officeAuth: stil, kluisAuth: (req, res, door) => door(),
    accounts: { zelfdeMens: (a, b) => (a === 'user-7' && b === 'user-8' ? 'zelfde' : 'onbekend') }, sseToOffice: stil, keyVanCodenaam: async () => ({ key: 'user-7' }),
    afdelingen: { audit: async () => {} },
    mall: { winkelOrders: { voorVerkoper: () => ({ open: [{ id: 'o', codenaam: 'VOS' }], klaar: [] }), verkoperStap: async () => { gezet.push('o'); return { herhaald: true }; } }, mallAanvragen: { kantoorbeeld: () => [] } },
    commerce: { retourVanKantoor: () => [{ id: 'r', orderRef: 'o' }], retourKoper: () => 'user-7', retourZet: () => { gezet.push('r'); return { herhaald: true }; } } } });
  const doe = async (pad, officeKey, body) => { let code = 200; await routes[pad]({ officeKey, body }, { status(c) { code = c; return this; }, json() {} }); return code; };
  for (const [pad, body] of [['/api/office/mall/retour', { id: 'r', naar: 'aanvaard' }], ['/api/office/mall/bestelling', { id: 'o', actie: 'weiger', reden: 'nee nee' }]]) {
    assert.equal(await doe(pad, 'user-8', body), 403, pad);
    assert.equal(await doe(pad, 'user-9', body), 200, pad);
  }
  assert.deepEqual(gezet, ['r', 'o']);
});

test('de balie beslist niet over haar eigen klacht', async () => {
  const id = (await f.ok('/api/office/balie/zoek', { codenaam: koper.codenaam }, f.een)).treffers[0].id;
  await f.ok('/api/office/balie/zetel', { key: 'user-' + id }, f.een);
  const ref = await (async () => { const { menu } = await f.ok('/api/supplier/menu/get', { code: 'KIKUNOI' }, koper.token);
    return (await f.ok('/api/order', { supplierCode: 'KIKUNOI', items: [{ id: menu.find(x => !x.uitverkocht && x.station !== 'bar').id, qty: 1 }], naarKassa: true }, koper.token)).order.ref; })();
  const klacht = (await f.ok('/api/service/klacht', { soort: 'order', ref, tekst: 'De soep was koud en niemand kwam kijken.' }, koper.token)).klacht;
  const zet = t => f.post('/api/office/balie/klacht/status', { klachtId: klacht.id, status: 'opgelost', uitleg: 'Het lid heeft helemaal gelijk hierin.' }, t);
  const zelf = await zet(koperKantoor);
  assert.equal(zelf.status, 403); assert.match(zelf.body.error, /eigen klacht/);
  assert.equal((await zet(f.een)).status, 200);
});

test('de loonrun: vervallen op naam, en wie erin staat of al tekende zet de tweede handtekening niet', async () => {
  const ZAAK = 'MERIDIAAN', mgr = (await f.ok('/api/supplier/login', { code: ZAAK, staffId: 99, pin: '1234' })).token;
  const open = async periode => (await f.ok('/api/office/payroll/run/open', { code: ZAAK, periode }, f.een)).run.id;
  const plek = async (role) => {
    const n = await f.ok('/api/supplier/staff/add', { name: 'Dubbelrol ' + role, role }, mgr);
    await f.ok('/api/account/koppel', { soort: 'personeel', code: ZAAK, staffId: n.staff.id, pin: n.pin }, koper.token);
    return n.staff.id;
  };
  const contract = staffId => f.ok('/api/office/payroll/contract', { code: ZAAK, staffId, vanaf: '2026-01-01', soort: 'vast', uurloonCenten: 1800, urenPerWeek: 32 }, f.een);
  // iemand anders heeft loon; de medewerker van kantoor is daar ook manager
  await contract((await f.ok('/api/supplier/staff/add', { name: 'Zora' }, mgr)).staff.id);
  // de enige manager boekt zijn eigen uren zelf; wie de run nakijkt ziet dat staan
  const uur = n => new Date(Date.now() + n * 3600000).toISOString(), maand = uur(-60).slice(0, 7);
  await f.ok('/api/staff/klok/correctie', { staffId: 99, in: uur(-62), uit: uur(-60) }, mgr);
  const nu = await f.ok('/api/office/payroll/run/open', { code: ZAAK, periode: maand }, f.een);
  assert.ok(nu.bevindingen.some(x => x.soort === 'eigen_uren_vastgesteld' && x.staffId === 99), JSON.stringify(nu.bevindingen));
  const id = await plek('manager'), alsManager = (await f.ok('/api/account/start', { rol: 'personeel', code: ZAAK, staffId: id }, koper.token)).token;
  const keurKantoor = (runId, t) => f.post('/api/office/payroll/run/keur', { runId }, t), keurZaak = (runId, t) => f.post('/api/supplier/payroll/keur', { runId }, t);

  const a = await open('2026-02');
  assert.equal((await keurZaak(a, alsManager)).status, 200);
  const dubbel = await keurKantoor(a, koperKantoor);
  assert.equal(dubbel.status, 403); assert.match(dubbel.body.error, /iemand anders/);
  assert.equal((await keurKantoor(a, f.twee)).status, 200, 'een ander mens tekent wel');
  const b = await open('2026-03');
  assert.equal((await keurKantoor(b, koperKantoor)).status, 200);
  assert.equal((await keurZaak(b, alsManager)).status, 403, 'ook andersom');
  assert.equal((await keurZaak(b, mgr)).status, 200);

  await contract(id);
  const c = await open('2026-04'), eigen = await keurKantoor(c, koperKantoor);
  assert.equal(eigen.status, 403); assert.match(eigen.body.error, /zelf in deze loonrun/);

  const weg = t => f.post('/api/office/payroll/run/vervallen', { runId: c, reden: 'Er mist een dienst.' }, t);
  assert.equal((await weg(gedeeld)).status, 403);
  assert.equal((await weg(f.twee)).status, 200); assert.equal((await weg(f.twee)).status, 409);
  const run = (await f.ok('/api/office/payroll/run/een', { runId: c }, f.een)).run;
  assert.notEqual(run.vervallen.door, 'onbekend'); assert.notEqual(run.geopendDoor, 'onbekend');
});
