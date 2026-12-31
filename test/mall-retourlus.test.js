/* DE MAND DIE WEET WAT BESTELD IS (kern/commerce/besteld.js) EN DE WEG TERUG
   (kern/commerce/retourlus.js), langs de echte routes: kiezen uit eigen
   bestellingen, elke stap een melding, voorraad en creditnota precies een keer, en
   het einde als niemand iets doet. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { startServer, stop, kantoorAlsPersoon, maakBetaaldRtgTestaccount } = require('./helper');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-retourlus-'));
const env = { SMTP_URL: '', RTG_AI_UIT: '1', RTG_DATA_DIR: TMP, OFFICE_CODE: 'KANTOOR-RL-1' };
let srv, lid, ander, boer, winkel, office, winkelcode, codenaam;
const api = async (pad, body, token) => {
  const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
const goed = async (...a) => { const r = await api(...a); assert.equal(r.status, 200, a[0] + ': ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
const lidpost = async (t = lid) => ((await goed('/api/privacy/export', {}, t)).notifications || []).map(n => n.body);
const zaakpost = async t => ((await goed('/api/supplier/state', {}, t)).state.notifications || []).map(n => n.title);
const tel = (rij, re) => rij.filter(x => re.test(x)).length;
const product = async () => (await goed('/api/mall/land', { code: 'CANFERRER' }, lid)).producten.find(p => p.naam === 'Vijgenjam');
const kiesbaar = async (t = lid) => (await goed('/api/commerce/retour/bestellingen', {}, t)).bestellingen;
async function zaakIn(code) {
  const wie = ((await api('/api/supplier/roster', { code })).body.staff || []).find(x => x.role === 'manager');
  return (await api('/api/supplier/login', { code, staffId: wie.id, pin: '1234' })).body.token;
}
async function inloggen() {
  const maak = async (naam, tel) => {
    const login = { login: naam + '@example.test', password: 'geheim12345', pasApp: 'rtg' };
    let t = (await api('/api/auth/login', login)).body.token;
    if (!t) { t = (await api('/api/auth/register', { name: 'Echte ' + naam, email: login.login, phone: tel, password: login.password, geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' })).body.token; maakBetaaldRtgTestaccount(TMP, login.login); }
    return t;
  };
  lid = await maak('terug', '0612345621'); ander = await maak('buur', '0612345622');
  office = await kantoorAlsPersoon(srv.base);   // op naam: een retour bij het eigen merk is geld, en dat gaat niet met de gedeelde code
  boer = await zaakIn('CANFERRER');
}
async function oogst(sleutel, tot = ['aanvaard', 'klaar', 'afrond']) {
  const p = await product();
  const id = (await goed('/api/mall/land-bestel', { code: 'CANFERRER', productId: p.id, aantal: 2, sleutel, totaal: Math.round(p.prijs * 200) / 100 }, lid)).bestelling.id;
  for (const actie of tot) await goed('/api/supplier/boerderij/bestelling', { id, actie }, boer);
  return { id, p };
}
const vraag = (k, extra, t = lid) => api('/api/commerce/retour/vraag', { orderRef: k.orderRef, koopbaarId: k.koopbaarId, grond: 'defect', centen: 9999999, ...extra }, t);
test.before(async () => { srv = await startServer({ env }); await inloggen();
  await goed('/api/supplier/boerderij/product', { naam: 'Vijgenjam', eenheid: 'pot', voorraad: 20, prijs: 7.5 }, boer); });
test.after(async () => { if (srv) await stop(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('mand: na bestellen staat de regel onder besteld, met de bestelling erbij; na annuleren weer open', async () => {
  const p = await product(), koopbaarId = 'oogst:CANFERRER:' + p.id;
  await goed('/api/commerce/mand/zet', { koopbaarId, aantal: 2 }, lid);
  const voor = await goed('/api/commerce/mand', {}, lid);
  assert.equal(voor.afrekeningen.length, 1); assert.deepEqual(voor.besteld, []);
  const { id } = await oogst('m1', []);
  const na = await goed('/api/commerce/mand', {}, lid);
  assert.equal(na.afrekeningen.length, 0, 'wat besteld is, staat niet meer te bevestigen'); assert.equal(na.toonTotaalCenten, 0); assert.equal(na.leeg, false);
  assert.equal(na.besteld[0].ref, id); assert.equal(na.besteld[0].pagina, '/apps/mijnmall.html#bestellingen');
  // dezelfde keuze nog eens is een nieuwe keuze, en telt niet op bij de oude
  const opnieuw = await goed('/api/commerce/mand/zet', { koopbaarId, aantal: 1 }, lid);
  assert.equal(opnieuw.afrekeningen[0].regels[0].aantal, 1); assert.equal(opnieuw.besteld.length, 0);
  await goed('/api/commerce/mand/leeg', {}, lid);
  await goed('/api/commerce/mand/zet', { koopbaarId, aantal: 1 }, lid);
  const tweede = await oogst('m2', []);
  assert.equal((await goed('/api/commerce/mand', {}, lid)).besteld.length, 1);
  await goed('/api/mall/bestelling/annuleer', { id: tweede.id }, lid);
  assert.equal((await goed('/api/commerce/mand', {}, lid)).besteld.length, 0, 'geannuleerd: de regel staat weer open');
  await goed('/api/mall/bestelling/annuleer', { id }, lid); await goed('/api/commerce/mand/leeg', {}, lid);
});

test('retour bij de boer: kiezen, elke stap een melding, voorraad en geldmelding een keer', async () => {
  const { id, p } = await oogst('r1');
  assert.equal((await kiesbaar(ander)).length, 0);
  const k = (await kiesbaar()).find(x => x.orderRef === id);
  assert.equal(k.centen, 1500); assert.equal(k.titel, 'Vijgenjam');
  assert.equal((await vraag({ orderRef: 'verzonnen', koopbaarId: k.koopbaarId })).status, 404);
  assert.equal((await vraag(k, {}, ander)).status, 404, 'niet de bestelling van een ander');
  const a = await vraag(k, { toelichting: 'GEHEIMZINNIG' }), b = await vraag(k);
  assert.equal(a.status, 200, a.body.error); assert.equal(b.body.retour.id, a.body.retour.id, 'dubbele tik is een aanvraag');
  assert.equal(a.body.retour.centen, 1500, 'het bedrag komt van de server'); assert.equal(a.body.retour.orderGecontroleerd, true);
  assert.equal((await kiesbaar()).some(x => x.orderRef === id), false);
  assert.equal(tel(await zaakpost(boer), /Retour aangevraagd/), 1);

  const rid = a.body.retour.id, zet = (body, t = boer) => api('/api/supplier/retour/zet', { id: rid, ...body }, t);
  for (let i = 0; i < 2; i++) assert.equal((await zet({ naar: 'aanvaard' })).status, 200);
  await goed('/api/commerce/retour/verstuurd', { id: rid }, lid);
  assert.equal(tel(await zaakpost(boer), /Retour onderweg/), 1);
  for (let i = 0; i < 2; i++) assert.equal((await zet({ naar: 'beoordeeld', staat: 'ongebruikt', voorraadTerug: true })).status, 200);
  assert.equal((await product()).voorraad, p.voorraad, 'twee eraf, en precies twee terug');
  assert.equal((await zet({ naar: 'afgehandeld', uitkomst: 'geld-terug' })).status, 200);
  for (let i = 0; i < 2; i++) assert.equal((await api('/api/supplier/retour/uitvoeren', { id: rid, buitenom: true }, boer)).status, 200);
  const post = await lidpost();
  for (const re of [/neemt Vijgenjam terug/, /ontvangen en bekeken/, /krijgt u € 15,00 terug/, /terug heeft, buiten RTG Pay om/]) assert.equal(tel(post, re), 1, String(re));
  assert.doesNotMatch(JSON.stringify(post), /GEHEIMZINNIG/);
  const r = (await goed('/api/commerce/retour/mijn', {}, lid)).retouren[0];
  assert.equal(r.besluit.uitgevoerd, true); assert.equal(r.voorraadGeboekt, true);
});

test('retour van de winkelvloer: de factuur krijgt een creditnota, en maar een', async () => {
  codenaam = (await goed('/api/state', {}, lid)).state.user.codename; winkelcode = 'MAISON';
  winkel = await zaakIn(winkelcode);
  const staat = async () => (await goed('/api/supplier/retail', {}, winkel)).retail;
  const a = (await staat()).artikelen.find(x => x.varianten.some(v => v.voorraad > 1)), v = a.varianten.find(x => x.voorraad > 1);
  await goed('/api/retail/wishlist', { supplierCode: winkelcode, artikelId: a.id }, lid);
  const klant = (await staat()).klanten.find(k => k.codenaam === codenaam);
  const koop = await goed('/api/supplier/retail/verkoop', { klantKey: klant.key, codenaam, method: 'contant', regels: [{ vsku: v.vsku, aantal: 1 }] }, winkel);
  const k = (await kiesbaar()).find(x => x.orderRef === koop.sale.id);
  assert.ok(k, 'de aankoop aan de kassa staat in zijn lijst'); assert.equal(k.centen, Math.round(koop.sale.total * 100));
  const rid = (await vraag(k)).body.retour.id, zet = b => goed('/api/supplier/retour/zet', { id: rid, ...b }, winkel);
  await zet({ naar: 'aanvaard' }); await goed('/api/commerce/retour/verstuurd', { id: rid }, lid);
  await zet({ naar: 'beoordeeld', staat: 'ongebruikt', voorraadTerug: true });
  assert.equal((await staat()).artikelen.find(x => x.id === a.id).varianten.find(x => x.vsku === v.vsku).voorraad, v.voorraad);
  await zet({ naar: 'afgehandeld', uitkomst: 'geld-terug' });
  const uit = await goed('/api/supplier/retour/uitvoeren', { id: rid, buitenom: true }, winkel);
  assert.ok(uit.retour.besluit.creditnota, JSON.stringify(uit.retour.besluit));
  await goed('/api/supplier/retour/uitvoeren', { id: rid, buitenom: true }, winkel);
  const stukken = (await goed('/api/supplier/facturen/mijn', {}, winkel).then(r => r.facturen || r.verkoop || r.verkopen || Object.values(r).find(Array.isArray))).filter(f => f.ref === koop.sale.id);
  assert.equal(stukken.filter(f => f.documentSoort === 'creditnota').length, 1);
  assert.equal(stukken.reduce((n, f) => n + Math.round(f.totaal * 100), 0), 0, 'factuur en creditnota samen zijn nul');
});

test('afwijzen kost een reden, en daarna mag het lid het opnieuw vragen', async () => {
  const { id } = await oogst('r2'), k = (await kiesbaar()).find(x => x.orderRef === id);
  const rid = (await vraag(k)).body.retour.id;
  assert.equal((await api('/api/supplier/retour/zet', { id: rid, naar: 'afgewezen' }, boer)).status, 400);
  await goed('/api/supplier/retour/zet', { id: rid, naar: 'afgewezen', reden: 'De pot is open' }, boer);
  assert.equal(tel(await lidpost(), /niet terug: De pot is open/), 1);
  assert.ok((await kiesbaar()).some(x => x.orderRef === id));
});

test('het eigen merk: het kantoor neemt de retour in behandeling', async () => {
  const slug = (await goed('/api/commerce/aanbod', {}, lid)).koopbaren.find(k => k.bron === 'eigen-merk' && k.werkwoorden.includes('bevestig')).id.slice(6);
  const keus = { product: slug, slug, aantal: 1, sleutel: 'e1' }, { totaal } = (await api('/api/mall/bestel', keus, lid)).body;
  const r0 = await goed('/api/mall/bestel', { ...keus, totaal }, lid);
  for (const actie of ['aanvaard', 'klaar', 'afrond']) await goed('/api/office/mall/bestelling', { id: r0.bestelling.id, actie }, office);
  const k = (await kiesbaar()).find(x => x.orderRef === r0.bestelling.id);
  const rid = (await vraag(k)).body.retour.id, zet = b => goed('/api/office/mall/retour', { id: rid, ...b }, office);
  assert.equal((await api('/api/supplier/retour/zet', { id: rid, naar: 'aanvaard' }, boer)).status, 403);
  await zet({ naar: 'aanvaard' }); await goed('/api/commerce/retour/verstuurd', { id: rid }, lid);
  await zet({ naar: 'beoordeeld', staat: 'beschadigd' });
  const na = await zet({ naar: 'afgehandeld', uitkomst: 'vervanging' });
  assert.equal(na.retouren.find(x => x.id === rid).stand, 'afgehandeld');
  assert.equal(tel(await lidpost(), /stuurt u een nieuw exemplaar/), 1);
});

test('niemand doet iets: na twee weken een seintje, na zestig dagen vervallen en horen beide het', async () => {
  const { id } = await oogst('r3'), k = (await kiesbaar()).find(x => x.orderRef === id);
  const rid = (await vraag(k)).body.retour.id;
  for (const klok of ['+15d', '+15d', '+76d']) { await stop(srv.child); srv = await startServer({ env: { ...env, RTG_KLOK: klok } }); }
  await inloggen();
  assert.equal(tel(await zaakpost(boer), /Retour wacht op u/), 1, 'een seintje, ook na twee rondes');
  assert.equal(tel(await zaakpost(boer), /Retour vervallen/), 1);
  assert.equal(tel(await lidpost(), /is vervallen: er gebeurde zestig dagen niets/), 1);
  assert.equal((await goed('/api/commerce/retour/mijn', {}, lid)).retouren.find(r => r.id === rid).stand, 'vervallen');
});
