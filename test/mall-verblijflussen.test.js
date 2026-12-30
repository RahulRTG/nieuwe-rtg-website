/* HOTEL EN RTG THUIS TOT HET EINDE (kern/verblijf/afzeggen.js, kern/thuis/seinen.js en
   hostannuleer.js), langs de echte routes: afzeggen met reden door het huis, dezelfde
   tik twee keer, wie wat hoort, en wat er gebeurt als niemand antwoordt. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { startServer, stop, maakBetaaldRtgTestaccount } = require('./helper');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-verblijflus-'));
const env = { SMTP_URL: '', RTG_AI_UIT: '1', RTG_DEMO: '1', RTG_DATA_DIR: TMP };
let srv, gast, host, derde, hotel, kamers, zaakHuis, zaakRef;
const { datumIn, plusDagen } = require('../server/kern/tijdzone');
const dag = n => plusDagen(datumIn(), n);
const api = async (pad, body, token) => {
  const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
const goed = async (...a) => { const r = await api(...a); assert.equal(r.status, 200, a[0] + ': ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
const post = async t => ((await goed('/api/privacy/export', {}, t)).notifications || []).map(n => n.body);
const zaakpost = async () => ((await goed('/api/supplier/state', {}, hotel)).state.notifications || []).map(n => n.title + ' ' + n.body);
const tel = (rij, re) => rij.filter(x => re.test(x)).length;
async function inloggen() {
  const maak = async (naam, nr) => {
    const login = { login: naam + '@example.test', password: 'geheim12345', pasApp: 'rtg' };
    let t = (await api('/api/auth/login', login)).body.token;
    if (!t) { t = (await api('/api/auth/register', { name: 'Echte ' + naam, email: login.login, phone: nr, password: login.password, geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' })).body.token; maakBetaaldRtgTestaccount(TMP, login.login); }
    return t;
  };
  gast = await maak('slaper', '0612345631'); host = await maak('verhuur', '0612345632'); derde = await maak('buur', '0612345633');
  const wie = (await goed('/api/supplier/roster', { code: 'HOSHI' })).staff.find(x => x.role === 'manager');
  hotel = (await goed('/api/supplier/login', { code: 'HOSHI', staffId: wie.id, pin: '1234' })).token;
  kamers = (await goed('/api/supplier/state', {}, hotel)).state.rooms;
}
const boekKamer = async (van, tot, k = 0) => (await goed('/api/verblijf', { supplierCode: 'HOSHI', roomId: kamers[k].id, aankomst: dag(van), vertrek: dag(tot), personen: 2 }, gast)).verblijf;
const verblijf = async id => (await goed('/api/verblijf/mijn', {}, gast)).verblijven.find(v => v.id === id);
const huis = async (titel, instant) => (await goed('/api/thuis/huis', { huis: { titel, plaats: 'Haarlem', type: 'appartement', prijs: 90, maxGasten: 2, instant } }, host)).huis.id;
const boekHuis = (id, van, tot, t = gast) => api('/api/thuis/boek', { id, van: dag(van), tot: dag(tot), gasten: 1 }, t);
// sinds 30 december 2026 betaalt de gast vooraf via RTG Pay; pas daarna is het verblijf bevestigd
const betaal = (b, t = gast) => goed('/api/thuis/betaal', { ref: b.ref, totaal: b.prijsopbouw.totaal }, t);
test.before(async () => { srv = await startServer({ env }); await inloggen(); });
test.after(async () => { if (srv) await stop(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('hotel zegt een bevestigd verblijf af: reden verplicht, een melding, kamer weer vrij', async () => {
  const v = await boekKamer(30, 33);
  assert.equal((await api('/api/supplier/verblijf/annuleer', { id: v.id, reden: 'Lekkage' }, hotel)).status, 409, 'een aanvraag weiger je');
  await goed('/api/supplier/verblijf/beslis', { id: v.id, actie: 'bevestig' }, hotel);
  assert.equal((await api('/api/supplier/verblijf/annuleer', { id: v.id }, hotel)).status, 400);
  await goed('/api/supplier/verblijf/annuleer', { id: v.id, reden: 'Lekkage op de verdieping' }, hotel);
  assert.equal((await goed('/api/supplier/verblijf/annuleer', { id: v.id, reden: 'nog eens' }, hotel)).herhaald, true);
  const na = await verblijf(v.id);
  assert.equal(na.status, 'geannuleerd'); assert.equal(na.doorHuis, true); assert.equal(na.reden, 'Lekkage op de verdieping');
  assert.equal(tel(await post(gast), /geannuleerd.*Lekkage/), 1);
  await boekKamer(30, 33);
});

test('gast annuleert een bevestigd verblijf: het hotel hoort het een keer', async () => {
  const v = await boekKamer(50, 52); await goed('/api/supplier/verblijf/beslis', { id: v.id, actie: 'bevestig' }, hotel);
  const voor = tel(await zaakpost(), /Verblijf geannuleerd/);
  await goed('/api/verblijf/annuleer', { id: v.id }, gast);
  assert.equal((await goed('/api/verblijf/annuleer', { id: v.id }, gast)).herhaald, true);
  assert.equal(tel(await zaakpost(), /Verblijf geannuleerd/), voor + 1);
});

test('no-show: de gast hoort het', async () => {
  const v = await boekKamer(0, 1, 1); await goed('/api/supplier/verblijf/beslis', { id: v.id, actie: 'bevestig' }, hotel);
  await goed('/api/supplier/verblijf/noshow', { id: v.id }, hotel);
  assert.equal((await verblijf(v.id)).status, 'no-show'); assert.equal(tel(await post(gast), /niet gezien op/), 1);
});

test('Thuis: beide kanten horen elke stap, en de verhuurder kan afzeggen', async () => {
  const id = await huis('Tuinhuis', false);
  const b = (await boekHuis(id, 40, 43)).body.boeking;
  assert.equal(tel(await post(host), /vraagt je huis aan/), 1);
  assert.equal((await boekHuis(id, 41, 42, derde)).status, 409, 'de dagen zijn bezet');
  await goed('/api/thuis/beslis', { ref: b.ref, akkoord: true }, host);
  assert.equal(tel(await post(gast), /De verhuurder zegt ja.*Betaal voor/), 1);
  await betaal(b); await betaal(b);
  assert.equal(tel(await post(gast), /is betaald en gaat door/), 1); assert.equal(tel(await post(host), /heeft betaald/), 1);
  await goed('/api/thuis/bericht', { ref: b.ref, tekst: 'Geheim kloppen op de achterdeur' }, gast);
  const hp = await post(host); assert.equal(tel(hp, /Nieuw bericht/), 1); assert.equal(tel(hp, /achterdeur/), 0, 'de tekst zelf reist niet mee');
  assert.equal(tel(hp.concat(await post(gast)), /Echte |example\.test/), 0);
  assert.equal((await api('/api/thuis/host/annuleer', { ref: b.ref, reden: 'Mag niet' }, derde)).status, 404);
  assert.equal((await api('/api/thuis/host/annuleer', { ref: b.ref }, host)).status, 400);
  await goed('/api/thuis/host/annuleer', { ref: b.ref, reden: 'De ketel is stuk' }, host);
  assert.equal((await goed('/api/thuis/host/annuleer', { ref: b.ref, reden: 'De ketel is stuk' }, host)).herhaald, true);
  assert.equal(tel(await post(gast), /De ketel is stuk.*alles terug/), 1);
  assert.equal((await boekHuis(id, 41, 42, derde)).status, 200, 'de dagen zijn weer vrij');
});

test('Thuis: annuleert de gast, dan hoort de verhuurder dat; niets belooft een betaling', async () => {
  const id = await huis('Zolder', true), b = (await boekHuis(id, 60, 62)).body.boeking;
  assert.doesNotMatch(b.betaling, /factuur volgt|uitbetal/i); await betaal(b);
  assert.equal((await api('/api/thuis/host/rondaf', { ref: b.ref }, host)).status, 409, 'nog niet voorbij');
  await goed('/api/thuis/annuleer', { ref: b.ref, terug: b.prijsopbouw.totaal }, gast);
  assert.equal(tel(await post(host), /heeft geannuleerd/), 1);
});

test('Thuis via de zaak: de manager zegt af en rondt af, een medewerker of een andere zaak niet', async () => {
  const ploeg = (await goed('/api/supplier/roster', { code: 'HOSHI' })).staff.find(x => x.role !== 'manager');
  const mens = (await goed('/api/supplier/login', { code: 'HOSHI', staffId: ploeg.id, pin: '5678' })).token;
  const wie = (await goed('/api/supplier/roster', { code: 'KIKUNOI' })).staff.find(x => x.role === 'manager');
  const vreemd = (await goed('/api/supplier/login', { code: 'KIKUNOI', staffId: wie.id, pin: '1234' })).token;
  zaakHuis = (await goed('/api/supplier/thuis/huis', { huis: { titel: 'Zaakhuis', plaats: 'Haarlem', type: 'appartement', prijs: 120, maxGasten: 2, instant: true } }, hotel)).huis.id;
  const b = (await boekHuis(zaakHuis, 40, 42)).body.boeking, kort = { ref: b.ref, reden: 'De verwarming is stuk' };
  const af = (body, t = hotel) => api('/api/supplier/thuis/annuleer', body, t);
  assert.equal((await af(kort, mens)).status, 403); assert.equal((await af(kort, vreemd)).status, 404);
  assert.equal((await af({ ref: b.ref })).status, 400, 'zonder reden niet');
  assert.equal((await af(kort)).body.boeking.status, 'geannuleerd');
  assert.equal((await af(kort)).body.herhaald, true);
  assert.equal(tel(await post(gast), /De verwarming is stuk/), 1, 'de gast leest de reden, een keer');
  assert.equal((await boekHuis(zaakHuis, 40, 42, derde)).status, 200, 'de dagen zijn weer vrij');
  const kortbij = (await boekHuis(zaakHuis, 2, 4)).body.boeking; await betaal(kortbij); zaakRef = kortbij.ref;
  const rond = t => api('/api/supplier/thuis/rondaf', { ref: zaakRef }, t);
  assert.equal((await rond(hotel)).status, 409, 'nog niet voorbij');
  assert.equal((await rond(mens)).status, 403); assert.equal((await rond(vreemd)).status, 404);
});

test('niemand antwoordt: na een week vervalt de aanvraag, een keer gemeld, en is alles weer vrij', async () => {
  const id = await huis('Boothuis', false), open = (await boekHuis(id, 80, 82)).body.boeking;
  const kort = (await boekHuis(await huis('Schuur', true), 2, 4)).body.boeking; await betaal(kort);
  const v = await boekKamer(80, 82, 1);
  await stop(srv.child); srv = await startServer({ env: { ...env, RTG_KLOK: '+8d' } }); await inloggen();
  for (let i = 0; i < 40 && (await verblijf(v.id)).status === 'aangevraagd'; i++) await new Promise(r => setTimeout(r, 500));
  const na = await verblijf(v.id); assert.equal(na.status, 'geweigerd'); assert.equal(na.verlopen, true);
  const th = () => goed('/api/thuis/mijn', {}, gast);
  const lijst = (await th()).reizen;
  assert.equal(lijst.find(x => x.ref === open.ref).status, 'afgewezen');
  const g = await post(gast), h = await post(host);
  assert.equal(tel(g, new RegExp('reageerde niet op uw aanvraag.*' + dag(80))), 1); assert.equal(tel(g, /reageerde niet op je aanvraag/), 1); assert.equal(tel(h, new RegExp('reageerde niet op tijd.*' + dag(80))), 1);
  assert.equal(tel(await zaakpost(), new RegExp('Verblijfsaanvraag vervallen.*' + dag(80))), 1);
  assert.equal((await boekHuis(id, 80, 82, derde)).status, 200);
  // een bevestigd verblijf dat voorbij is maar nooit incheckte, rondt de verhuurder af
  await goed('/api/thuis/host/rondaf', { ref: kort.ref }, host);
  assert.equal((await goed('/api/thuis/host/rondaf', { ref: kort.ref }, host)).herhaald, true);
  assert.equal((await th()).reizen.find(x => x.ref === kort.ref).status, 'uitgecheckt');
  // en de zaak doet hetzelfde aan haar eigen deur
  assert.equal((await goed('/api/supplier/thuis/rondaf', { ref: zaakRef }, hotel)).herhaald, undefined);
  assert.equal((await goed('/api/supplier/thuis/rondaf', { ref: zaakRef }, hotel)).herhaald, true);
  assert.equal((await th()).reizen.find(x => x.ref === zaakRef).status, 'uitgecheckt');
});
