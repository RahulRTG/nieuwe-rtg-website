/* Veilige mode-bezorgdienst: een modewinkel zet in een tik een bezorgdienst op,
   een lid laat bezorgen, en de koerier rondt veilig af met bezorgcode + foto.
   Veiligheid voor beide kanten: verkeerde code faalt, dure stukken vereisen een
   geverifieerd account (ID aan de deur), retour aan de deur kan. Draai: npm test */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop } = require('./helper');

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

function api(base, pad, body, token) {
  const h = { 'Content-Type': 'application/json' };
  if (token) h.Authorization = 'Bearer ' + token;
  return fetch(base + pad, { method: 'POST', headers: h, body: JSON.stringify(body || {}) })
    .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
}

let srv, base, winkel, lid;
const ADRES = 'Carrer de la Mar 10, Ibiza';

test.before(async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-mb-'));
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP, DEMO_SUPPLIER: 'MAISON' } });
  base = srv.base;
  winkel = (await api(base, '/api/supplier/login', { username: 'rahul', password: 'Imran' })).body.token;
  const u = Date.now().toString().slice(-8);
  lid = (await api(base, '/api/auth/register', { name: 'Mode Lid', email: 'm' + u + '@x.nl',
    phone: '06' + u, password: 'geheim123', geboortedatum: '1990-01-01', tier: 'business', pasApp: 'business' })).body.token;
});
test.after(() => stop(srv && srv.child));

/* Een bezorging bestaat alleen uit stukken die de winkel voor dit lid apart
   heeft gelegd; prijs en voorraad komen daar vandaan (29 december 2026). Dit
   hulpje maakt een artikel met de gevraagde prijs en legt het apart. */
const post = (pad, body, token) => api(base, pad, body, token);
const aanvraag = (body, token) => require('./lib/modebetaal')(post, body, token);
let legApartFn;
const legApart = (naam, prijs) => (legApartFn || (legApartFn = require('./lib/modeapart')({
  post: (pad, body, token) => api(base, pad, body, token), winkelToken: winkel, lidToken: lid })))(naam, prijs);
const voorraadVan = async vsku => (await api(base, '/api/supplier/retail', {}, winkel)).body.retail.artikelen
  .flatMap(a => a.varianten).find(v => v.vsku === vsku).voorraad;

test('1. de winkel heeft de bezorgdienst aan (demo) en kan hem instellen', async () => {
  const st = await api(base, '/api/supplier/mode/bezorg/setup', { aan: true, kosten: 6.5, gratisVanaf: 150, waardegrensId: 250 }, winkel);
  assert.equal(st.status, 200);
  assert.equal(st.body.instellingen.aan, true);
});

test('2. een lid laat bezorgen en krijgt een bezorgcode; onder de drempel kost het geld', async () => {
  const stuk = await legApart('Linnen jurk', 80);
  const r = await aanvraag({ supplierCode: 'MAISON', adres: ADRES,
    items: [{ apartId: stuk.apartId }] }, lid);
  assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 200));
  assert.equal(r.body.bezorging.waarde, 80, 'de waarde is de prijs van het artikel');
  assert.equal(r.body.bezorging.bezorgcode, undefined, 'de aanvraag zelf draagt geen code');
  const c = await api(base, '/api/mode/bezorg/code', { ref: r.body.bezorging.ref }, lid);
  assert.match(String(c.body.bezorgcode), /^\d{4}$/, 'een 4-cijferige bezorgcode, eenmalig getoond');
  assert.equal(r.body.bezorging.kosten, 6.5, 'bezorgkosten onder de gratis-drempel');
  assert.equal(r.body.bezorging.status, 'aangevraagd');
});

test('3. gratis bezorgen boven de drempel', async () => {
  const stuk = await legApart('Wollen jas', 200);
  const r = await aanvraag({ supplierCode: 'MAISON', adres: ADRES,
    items: [{ apartId: stuk.apartId }] }, lid);
  assert.equal(r.body.bezorging.kosten, 0, 'boven € 150 is bezorgen gratis');
});

test('4. dure levering vereist een geverifieerd account (ID aan de deur)', async () => {
  const stuk = await legApart('Designer tas', 900);
  const r = await aanvraag({ supplierCode: 'MAISON', adres: ADRES,
    items: [{ apartId: stuk.apartId }] }, lid);
  assert.equal(r.status, 403, 'boven de waardegrens is een geverifieerd account nodig');
  /* DE PRIJS KOMT NIET UIT DE BROWSER. Hetzelfde stuk met "prijs: 1" erbij ging
     er vroeger wel door: de waarde zakte onder de grens en de ID-controle
     verviel. ZAKT OP: als aanvraag() weer `it.prijs` uit het verzoek leest. */
  const nep = await aanvraag({ supplierCode: 'MAISON', adres: ADRES,
    items: [{ apartId: stuk.apartId, naam: 'Designer tas', prijs: 1, aantal: 1 }] }, lid);
  assert.equal(nep.status, 403, 'een eigen prijs in het verzoek verandert de waarde niet');
});

test('4b. alleen wat apart ligt kan bezorgd worden, en een stuk maar een keer', async () => {
  const los = await aanvraag({ supplierCode: 'MAISON', adres: ADRES,
    items: [{ naam: 'Horloge', prijs: 1, aantal: 1 }] }, lid);
  assert.equal(los.status, 400, 'een vrij ingevuld artikel bestaat niet');
  const vreemd = await aanvraag({ supplierCode: 'MAISON', adres: ADRES,
    items: [{ apartId: 'bestaat-niet' }] }, lid);
  assert.equal(vreemd.status, 409);
  const stuk = await legApart('Zomerjurk', 60);
  const body = { supplierCode: 'MAISON', adres: ADRES, items: [{ apartId: stuk.apartId }] };
  assert.equal((await aanvraag(body, lid)).status, 200);
  // ZAKT OP: zonder de bezorgRef-grendel (dubbele klik = twee koeriers voor een stuk)
  assert.equal((await aanvraag(body, lid)).status, 409, 'hetzelfde stuk gaat niet twee keer op pad');
});

test('5. de koerier krijgt de kortste route en neemt een bezorging aan', async () => {
  const rt = await api(base, '/api/supplier/mode/bezorg/route', { lat: 38.907, lng: 1.435 }, winkel);
  assert.ok(rt.body.route.length >= 1, 'open bezorgingen op de route');
  // de route is oplopend in afstand
  const ds = rt.body.route.map(x => x.afstandM).filter(d => d != null);
  for (let i = 1; i < ds.length; i++) assert.ok(ds[i] >= ds[i - 1], 'dichtstbijzijnde eerst');
  const ref = rt.body.route[0].ref;
  const nm = await api(base, '/api/supplier/mode/bezorg/neem', { ref }, winkel);
  assert.equal(nm.body.status, 'onderweg');
  // live positie geeft een ETA aan de klant
  const gp = await api(base, '/api/supplier/mode/bezorg/gps', { ref, lat: 38.905, lng: 1.44 }, winkel);
  assert.equal(gp.status, 200);
});

test('6. veilig afronden: verkeerde bezorgcode faalt, juiste code levert af', async () => {
  const mijn = await api(base, '/api/mode/bezorg/mijn', {}, lid);
  const b = mijn.body.bezorgingen.find(x => x.status === 'onderweg') || mijn.body.bezorgingen[0];
  assert.equal(b.bezorgcode, undefined, 'het overzicht draagt de code niet: hij staat alleen in het antwoord op een uitgifte');
  const c = await api(base, '/api/mode/bezorg/code', { ref: b.ref }, lid);
  assert.equal(c.status, 200);
  assert.match(c.body.bezorgcode, /^\d{4}$/);
  const mis = String((Number(c.body.bezorgcode) + 1) % 10000).padStart(4, '0');
  const fout = await api(base, '/api/supplier/mode/bezorg/overhandig', { ref: b.ref, bezorgcode: mis }, winkel);
  assert.equal(fout.status, 403, 'verkeerde bezorgcode wordt geweigerd');
  assert.equal(fout.body.resterend, 4, 'en de fout telt');
  const goed = await api(base, '/api/supplier/mode/bezorg/overhandig', { ref: b.ref, bezorgcode: c.body.bezorgcode, foto: PNG }, winkel);
  assert.equal(goed.status, 200);
  assert.equal(goed.body.status, 'afgeleverd');
});

test('7. retour aan de deur (past niet)', async () => {
  const stuk = await legApart('Zijden blouse', 90);
  const voor = await voorraadVan(stuk.vsku);
  const nieuw = await aanvraag({ supplierCode: 'MAISON', adres: ADRES,
    items: [{ apartId: stuk.apartId }] }, lid);
  const ref = nieuw.body.bezorging.ref;
  await api(base, '/api/supplier/mode/bezorg/neem', { ref }, winkel);
  const r = await api(base, '/api/supplier/mode/bezorg/retour', { ref, reden: 'Past niet' }, winkel);
  assert.equal(r.status, 200);
  const mijn = await api(base, '/api/mode/bezorg/mijn', {}, lid);
  assert.equal(mijn.body.bezorgingen.find(x => x.ref === ref).status, 'retour');
  // ZAKT OP: zonder de voorraadregel in retour() blijft het stuk voor altijd weg
  assert.equal(await voorraadVan(stuk.vsku), voor + 1, 'het retourstuk staat weer in de verkoop');
  const apart = (await api(base, '/api/retail/mijn', {}, lid)).body.apart;
  assert.ok(!apart.some(a => a.id === stuk.apartId), 'en ligt niet meer apart');
});

/* ---- vooraf betalen via RTG Pay (besluit eigenaar, 29 december 2026) ---- */
const saldoLid = async () => (await post('/api/pay/overzicht', {}, lid)).body.saldo;
const saldoWinkel = async () => (await post('/api/supplier/pay/overzicht', {}, winkel)).body.saldo;
const bord = async ref => { const b = (await post('/api/supplier/mode/bezorg/overzicht', {}, winkel)).body;
  return [...b.open, ...b.afgerond].find(x => x.ref === ref); };

test('8. zonder bevestigd bedrag geen betaling en geen bezorging', async () => {
  const stuk = await legApart('Vest', 70);
  const body = { supplierCode: 'MAISON', adres: ADRES, items: [{ apartId: stuk.apartId }] };
  const voor = await saldoWinkel(), open = (await post('/api/supplier/mode/bezorg/overzicht', {}, winkel)).body.open.length;
  const r = await post('/api/mode/bezorg/aanvraag', body, lid);
  assert.equal(r.status, 409); assert.equal(r.body.code, 'BEVESTIG_BEDRAG'); assert.equal(r.body.totaal, 76.5);
  // ZAKT OP: zonder de vergelijking in teller.toets() betaalt het lid een bedrag dat hij niet zag
  assert.equal((await post('/api/mode/bezorg/aanvraag', { ...body, totaal: 1 }, lid)).status, 409);
  assert.equal(await saldoWinkel(), voor);
  assert.equal((await post('/api/supplier/mode/bezorg/overzicht', {}, winkel)).body.open.length, open);
});

test('9. het lid betaalt vooraf, en een retour geeft precies dat bedrag een keer terug', async () => {
  const stuk = await legApart('Rok', 90);
  const winkelVoor = await saldoWinkel();
  const r = await aanvraag({ supplierCode: 'MAISON', adres: ADRES, items: [{ apartId: stuk.apartId }] }, lid);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.bezorging.betaald, true);
  assert.equal(await saldoWinkel() - winkelVoor, 9650, 'stuk en bezorgkosten staan bij de winkel');
  const lidNa = await saldoLid(), ref = r.body.bezorging.ref;
  const twee = await Promise.all([1, 2].map(() => post('/api/supplier/mode/bezorg/retour', { ref, reden: 'Past niet' }, winkel)));
  assert.deepEqual(twee.map(x => x.status).sort(), [200, 409]);
  assert.equal(twee.find(x => x.status === 200).body.terugCenten, 9650);
  assert.equal(await saldoWinkel(), winkelVoor);
  assert.equal(await saldoLid() - lidNa, 9650);
});

test('10. twee tikken tegelijk betalen een keer', async () => {
  const stuk = await legApart('Broek', 55);
  const voor = await saldoWinkel();
  const body = { supplierCode: 'MAISON', adres: ADRES, items: [{ apartId: stuk.apartId }], totaal: 61.5 };
  const uit = await Promise.all([1, 2].map(() => post('/api/mode/bezorg/aanvraag', body, lid)));
  assert.ok(uit.some(x => x.status === 200), JSON.stringify(uit.map(x => x.body)));
  assert.equal(await saldoWinkel() - voor, 6150);
  assert.equal(new Set(uit.filter(x => x.status === 200).map(x => x.body.bezorging.ref)).size, 1);
});

test('11. na de overhandiging krijgt het lid een factuur van het stuk en de bezorging', async () => {
  const stuk = await legApart('Overhemd', 65);
  const ref = (await aanvraag({ supplierCode: 'MAISON', adres: ADRES, items: [{ apartId: stuk.apartId }] }, lid)).body.bezorging.ref;
  const facturen = async () => ((await post('/api/facturen/mijn', {}, lid)).body.facturen || []).filter(f => f.ref === ref);
  assert.equal((await facturen()).length, 0, 'tot de overhandiging kan het stuk nog terug');
  await post('/api/supplier/mode/bezorg/neem', { ref }, winkel);
  const code = (await post('/api/mode/bezorg/code', { ref }, lid)).body.bezorgcode;
  assert.equal((await post('/api/supplier/mode/bezorg/overhandig', { ref, bezorgcode: code }, winkel)).status, 200);
  let f = []; for (let i = 0; i < 40 && !f.length; i++) f = await facturen();
  assert.equal(f.length, 1); assert.equal(f[0].totaal, 71.5);
  assert.equal((await bord(ref)).status, 'afgeleverd');
  assert.equal((await post('/api/supplier/mode/bezorg/retour', { ref }, winkel)).status, 409);
});

/* Zelf kiezen en bestellen in de Mall (besluit van de eigenaar, 31 december 2026). */
const koop = async (vsku, aantal, wijze, sleutel) => {
  const body = { supplierCode: 'MAISON', adres: ADRES, items: [{ vsku, aantal }], wijze, sleutel };
  return aanvraag(body, lid);
};
let post12;

test('12. online bestellen per post: in de catalogus, betalen, versturen en ontvangen', async () => {
  const stuk = await legApart('Online trui', 30);
  assert.equal((await post('/api/supplier/mode/bezorg/setup', { post: true, postKosten: 6.95 }, winkel)).status, 200);
  const cat = (await post('/api/retail/catalogus', { supplierCode: 'MAISON' }, lid)).body;
  assert.equal(cat.bezorgen.post.kosten, 6.95); assert.equal(cat.bezorgen.koerier.kosten, 6.5);
  assert.ok(cat.artikelen.some(a => (a.beschikbaar || []).some(v => v.vsku === stuk.vsku)));
  const r = await koop(stuk.vsku, 2, 'post', 'k-12');
  assert.equal(r.status, 200, JSON.stringify(r.body)); post12 = { ...stuk, ref: r.body.bezorging.ref };
  assert.equal(await voorraadVan(stuk.vsku), 0);
  const regel = async () => (await post('/api/mall/bestellingen', {}, lid)).body.bestellingen.find(b => b.id === post12.ref);
  assert.equal((await regel()).kanAnnuleren, true);
  assert.equal((await post('/api/supplier/mode/bezorg/verstuur', { ref: post12.ref, vervoerder: 'PostNL', volgcode: '3S99' }, winkel)).status, 200);
  assert.equal((await post('/api/supplier/mode/bezorg/verstuur', { ref: post12.ref, vervoerder: 'Anders' }, winkel)).body.herhaald, true);
  assert.equal((await regel()).levering.zending.volgcode, '3S99');
  assert.equal((await post('/api/supplier/mode/bezorg/verstuur', { ref: 'MODE-onbekend', vervoerder: 'x y' }, winkel)).status, 404);
  const u = (Date.now() + 7).toString().slice(-8), ander = (await post('/api/auth/register', { name: 'Ander Lid', email: 'a' + u + '@x.nl', phone: '06' + u, password: 'geheim123', geboortedatum: '1990-01-01', tier: 'business', pasApp: 'business' })).body.token;
  assert.equal((await post('/api/mode/bezorg/ontvangst', { ref: post12.ref, goed: true }, ander)).status, 404);
  assert.equal((await post('/api/mode/bezorg/ontvangst', { ref: post12.ref, goed: true }, lid)).status, 200);
  assert.equal((await post('/api/mode/bezorg/ontvangst', { ref: post12.ref, goed: true }, lid)).body.herhaald, true);
  assert.equal((await regel()).stand, 'klaar');
});

test('13. een van de twee terugsturen: het lid kiest de maat en het aantal, de server rekent', async () => {
  const k = (await post('/api/commerce/retour/bestellingen', {}, lid)).body.bestellingen.find(b => b.orderRef === post12.ref);
  assert.deepEqual([k.aantal, k.centen, k.vsku], [2, 6000, post12.vsku]);
  const vraag = aantal => post('/api/commerce/retour/vraag', { koopbaarId: k.koopbaarId, orderRef: k.orderRef, vsku: k.vsku, aantal, grond: 'bedenktijd' }, lid);
  assert.equal((await vraag(3)).status, 400);
  const r = await vraag(1);
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.retour.centen, 3000); assert.equal(r.body.retour.aantal, 1);
});

test('14. annuleren in Mijn Mall geeft het geld en de voorraad terug', async () => {
  const stuk = await legApart('Online vest', 25), voor = await voorraadVan(stuk.vsku);
  const r = await koop(stuk.vsku, 1, 'koerier', 'k-14'); assert.equal(r.status, 200, JSON.stringify(r.body));
  const a = await post('/api/mall/bestelling/annuleer', { id: r.body.bezorging.ref }, lid);
  assert.equal(a.status, 200, JSON.stringify(a.body)); assert.equal(a.body.terugCenten, 3150);
  assert.equal(await voorraadVan(stuk.vsku), voor);
  assert.equal((await post('/api/mode/bezorg/code', { ref: r.body.bezorging.ref }, lid)).status, 409);
});
