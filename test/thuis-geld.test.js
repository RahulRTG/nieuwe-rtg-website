/* RTG THUIS VIA RTG PAY (besluit 30 december 2026): de gast betaalt nadat de host ja zei,
   de host krijgt het geld 1 dag na vertrek, en een open klacht houdt dat tegen tot een
   medewerker beslist. Langs de echte routes met het echte grootboek; de dagen verstrijken
   met de huisklok (RTG_KLOK) en een herstart. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const h = require('./helper');
/* Wacht tot fn() een waarde geeft die klopt. h.wachtOpWaarde wacht op waar, dus de waarde gaat
   in een lijst: een saldo van nul of een lege lijst is ook een antwoord. */
const tot = async (fn, klopt, opties) => (await h.wachtOpWaarde(async () => { const x = await fn(); return klopt(x) ? [x] : null; }, opties))[0];
const { datumIn, plusDagen } = require('../server/kern/tijdzone');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-thuisgeld-'));
const env = { SMTP_URL: '', RTG_AI_UIT: '1', RTG_EXTERNE_AI_UIT: '1', RTG_DATA_DIR: TMP, OFFICE_CODE: 'RTG-OFFICE' };
const START = datumIn(), dag = n => plusDagen(START, n);
let srv, gast, host, ander, zaak, balie;
const api = async (pad, body, token) => {
  const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
const goed = async (...a) => { const r = await api(...a); assert.equal(r.status, 200, a[0] + ': ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
const saldo = async t => (await goed('/api/pay/overzicht', {}, t)).saldo;
const saldoZaak = async () => (await goed('/api/supplier/pay/overzicht', {}, zaak)).saldo;
const reis = async ref => (await goed('/api/thuis/mijn', {}, gast)).reizen.find(r => r.ref === ref);
const berichten = async t => ((await goed('/api/privacy/export', {}, t)).notifications || []).map(n => n.body);
const tel = (rij, re) => rij.filter(x => re.test(x)).length;
async function inloggen() {
  const maak = async (naam, phone) => {
    const wie = { login: naam + '@example.test', password: 'geheim12345', pasApp: 'rtg' };
    let t = (await api('/api/auth/login', wie)).body.token;
    if (!t) { t = (await goed('/api/auth/register', { name: 'Echte ' + naam, email: wie.login, phone, password: wie.password, geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' })).token; h.maakBetaaldRtgTestaccount(TMP, wie.login); }
    return t;
  };
  gast = await maak('slaper', '0612345641'); host = await maak('verhuur', '0612345642'); ander = await maak('buur', '0612345643');
  const m = (await goed('/api/supplier/roster', { code: 'HOSHI' })).staff.find(x => x.role === 'manager');
  zaak = (await goed('/api/supplier/login', { code: 'HOSHI', staffId: m.id, pin: '1234' })).token;
  balie = await h.kantoorAlsPersoon(srv.base);
}
async function naar(klok) { await h.stop(srv.child); srv = await h.startServer({ env: { ...env, RTG_KLOK: klok } }); await inloggen(); }
let nr = 0;
const huis = async (extra) => (await goed('/api/thuis/huis', { huis: { titel: 'Huis ' + ++nr, plaats: 'Haarlem', type: 'appartement', prijs: 100, maxGasten: 2, instant: true, annulering: 'gemiddeld', ...extra } }, host)).huis.id;
const boek = async (id, van, tot) => (await goed('/api/thuis/boek', { id, van: dag(van), tot: dag(tot), gasten: 1 }, gast)).boeking;
const betaal = (b, t = gast, totaal = b.prijsopbouw.totaal) => api('/api/thuis/betaal', { ref: b.ref, totaal }, t);
const betaald = async (id, van, tot) => { const b = await boek(id, van, tot); assert.equal((await betaal(b)).status, 200); return b; };
const klaag = async (ref) => (await goed('/api/service/klacht', { soort: 'verblijf', ref, tekst: 'De douche was kapot en niemand kwam.' }, gast)).klacht;

test.before(async () => { srv = await h.startServer({ env }); await inloggen(); });
test.after(async () => { if (srv) await h.stop(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

const r = {}; // de boekingen die de dagen doorstaan
test('eerst zegt de host ja, dan ziet de gast het bedrag, en een dubbele tik betaalt een keer', async () => {
  const id = await huis({ instant: false }), b = await boek(id, 1, 3);
  assert.equal((await betaal(b)).status, 409, 'voor het antwoord valt er niets te betalen');
  await goed('/api/thuis/beslis', { ref: b.ref, akkoord: true }, host);
  assert.equal((await reis(b.ref)).geld.stand, 'te-betalen'); assert.equal((await reis(b.ref)).geld.totaal, 200);
  for (const t of [undefined, 1, 199.99]) {
    const x = await api('/api/thuis/betaal', { ref: b.ref, totaal: t }, gast);
    // ZAKT OP: zonder de toets op het bedrag betaalt de gast iets wat hij niet zag
    assert.deepEqual([x.status, x.body.code, x.body.totaal], [409, 'BEVESTIG_BEDRAG', 200]);
  }
  assert.equal((await betaal(b, ander)).status, 404, 'niet het verblijf van een ander'); assert.equal((await betaal(b, null)).status, 401);
  const hostVoor = await saldo(host);
  for (const x of await Promise.all([betaal(b), betaal(b)])) assert.equal(x.status, 200, x.body.error);
  assert.equal((await betaal(b)).body.herhaald, true);
  const na = await reis(b.ref);
  assert.deepEqual([na.status, na.geld.stand, na.geld.vast, na.geld.vrijVanaf], ['bevestigd', 'vast', 200, dag(4)]);
  assert.equal(await saldo(host), hostVoor, 'de host heeft het nog niet');
  const bord = await goed('/api/thuis/bord', {}, host);
  assert.equal(bord.vast, 200, 'maar hij ziet dat het vaststaat'); assert.equal(bord.komend[0].geld.vast, 200);
  assert.equal(tel(await berichten(host), /heeft betaald/), 1);
  const db = JSON.parse(JSON.stringify((await goed('/api/thuis/bord', {}, host)))); assert.ok(!/Echte |example\.test/.test(JSON.stringify(db)));
  r.gewoon = b;
});

test('annuleren: de voorwaarden van het huis, het bedrag vooraf, en een keer terug', async () => {
  const id = await huis(), ver = await betaald(id, 30, 32), dichtbij = await betaald(id, 2, 4);
  assert.equal((await api('/api/thuis/annuleer', { ref: ver.ref, terug: 200 }, ander)).status, 404);
  const vraag = await api('/api/thuis/annuleer', { ref: dichtbij.ref }, gast);
  assert.deepEqual([vraag.status, vraag.body.code, vraag.body.terug], [409, 'BEVESTIG_TERUG', 100], 'eerst zien wat je terugkrijgt');
  const g = await saldo(gast), v = await saldo(host);
  for (const x of await Promise.all([1, 2].map(() => api('/api/thuis/annuleer', { ref: ver.ref, terug: 200 }, gast)))) assert.ok([200, 409].includes(x.status));
  assert.equal(await saldo(gast) - g, 20000, 'ruim op tijd: alles terug, een keer'); assert.equal(await saldo(host), v);
  await goed('/api/thuis/annuleer', { ref: dichtbij.ref, terug: 100 }, gast);
  assert.equal((await goed('/api/thuis/annuleer', { ref: dichtbij.ref, terug: 100 }, gast)).herhaald, true);
  assert.equal(await saldo(gast) - g, 30000, 'kort van tevoren: de helft'); assert.equal(await saldo(host) - v, 10000, 'en de andere helft is voor de host');
  assert.equal((await reis(dichtbij.ref)).geld.stand, 'klaar');
});

test('de host annuleert: de gast krijgt alles terug, een keer', async () => {
  const b = await betaald(await huis({ annulering: 'streng' }), 1, 3), g = await saldo(gast), v = await saldo(host);
  await Promise.all([1, 2].map(() => api('/api/thuis/host/annuleer', { ref: b.ref, reden: 'De ketel is stuk' }, host)));
  assert.equal(await saldo(gast) - g, 20000); assert.equal(await saldo(host), v);
  assert.deepEqual([(await reis(b.ref)).status, (await reis(b.ref)).terugPct], ['geannuleerd', 100]);
  assert.equal(tel(await berichten(gast), /ketel is stuk.*alles terug/), 1);
});

test('onbetaald vervalt, en de dagen komen vrij; de rest gaat een dag na vertrek naar de verhuurder', async () => {
  const id = await huis();
  r.open = await boek(id, 20, 22);
  assert.equal((await api('/api/thuis/boek', { id, van: dag(20), tot: dag(22), gasten: 1 }, ander)).status, 409, 'tot dan houdt de boeking de dagen vast');
  r.klacht = await betaald(await huis(), 1, 3); r.vrijgeven = await betaald(await huis(), 1, 3); r.lang = await betaald(await huis(), 1, 9);
  const zh = (await goed('/api/supplier/thuis/huis', { huis: { titel: 'Zaakhuis', plaats: 'Haarlem', type: 'appartement', prijs: 150, maxGasten: 2, instant: true } }, zaak)).huis.id;
  r.zaak = await betaald(zh, 1, 3);
  r.k1 = await klaag(r.klacht.ref); r.k2 = await klaag(r.vrijgeven.ref);
  r.voor = { host: await saldo(host), gast: await saldo(gast), zaak: await saldoZaak() };
  await naar('+3d'); // de dag van vertrek
  await tot(async () => (await reis(r.open.ref)).status, x => x === 'geannuleerd', { wat: 'de onbetaalde boeking vervalt' });
  assert.equal((await betaal(r.open)).status, 409, 'te laat is te laat');
  assert.equal((await api('/api/thuis/boek', { id, van: dag(20), tot: dag(22), gasten: 1 }, ander)).status, 200);
  assert.equal(tel(await berichten(gast), /niet op tijd betaald/), 1);
  // ZAKT OP: een vrijgave op de dag van vertrek zelf
  assert.equal(await saldo(host), r.voor.host); assert.equal((await reis(r.gewoon.ref)).geld.stand, 'vast');

  await naar('+4d');
  await tot(async () => (await reis(r.gewoon.ref)).geld.stand, x => x === 'klaar', { wat: 'het geld gaat naar de verhuurder' });
  await tot(async () => (await reis(r.zaak.ref)).geld.stand, x => x === 'klaar', { wat: 'het geld gaat naar de zaak' });
  // ZAKT OP: een vrijgave die niet naar de klachten kijkt (dan is het 600)
  assert.equal(await saldo(host) - r.voor.host, 20000, 'alleen het verblijf zonder klacht dat voorbij is');
  assert.equal(await saldoZaak() - r.voor.zaak, 30000);
  assert.equal((await goed('/api/facturen/mijn', {}, gast)).facturen.filter(f => f.ref === r.zaak.ref).length, 1, 'een zaak schrijft een factuur');
  assert.equal(tel(await berichten(host), /staat op je RTG-saldo/), 1);
  for (const b of [r.klacht, r.vrijgeven]) assert.deepEqual([(await reis(b.ref)).geld.vast, (await reis(b.ref)).geld.klacht], [200, true]);
});

test('een klacht: de balie ziet het bedrag en beslist; een deel terug, de rest vrij', async () => {
  const rij = (await goed('/api/office/service/klachten', {}, balie)).klachten, k = rij.find(x => x.id === r.k1.id);
  assert.deepEqual(k.geld, { betaald: 200, vast: 200, terug: 0, naarHost: 0, hooguit: 200 });
  const besluit = (terug, t = balie, uitleg = 'De douche deed het niet; een deel terug.') => api('/api/office/service/klacht/geld', { klachtId: r.k1.id, terug, uitleg }, t);
  assert.equal((await besluit(75, gast)).status, 401); assert.equal((await besluit(75, balie, '')).status, 400, 'zonder uitleg geen besluit');
  for (const fout of [-1, 'veel', null, 200.01]) assert.ok((await besluit(fout)).status >= 400, String(fout));
  const g = await saldo(gast), v = await saldo(host);
  await Promise.all([besluit(75), besluit(75)]);
  assert.equal((await besluit(75)).body.herhaald, true);
  assert.equal(await saldo(gast) - g, 7500, 'een keer terug');
  const mijn = (await goed('/api/service/klachten', {}, gast)).klachten.find(x => x.id === r.k1.id);
  assert.match(mijn.besluit.uitleg, /U krijgt €\u00a075,00 terug\. De douche/);
  // de tweede klacht wordt gewoon afgewezen: dan gaat alles naar de verhuurder
  await goed('/api/office/balie/klacht/status', { klachtId: r.k2.id, status: 'gesloten', uitleg: 'De verhuurder loste het dezelfde dag op.' }, balie);
  await naar('+5d');
  await tot(async () => await saldo(host) - v, x => x === 32500, { wat: '125 en 200 naar de verhuurder' });
  const na = (await reis(r.klacht.ref)).geld;
  assert.deepEqual([na.stand, na.terug, na.naarHost], ['klaar', 75, 125]);
  assert.equal(tel(await berichten(host), /RTG besliste over een klacht/), 1);
});

test('wie zijn account wist krijgt niets kwijtgemaakt: de verhuurder houdt zijn deel', async () => {
  assert.equal((await reis(r.lang.ref)).geld.stand, 'vast');
  const v = await saldo(host);
  // sinds 30 december 2026 hoort het lid eerst dat er nog geld vaststaat (thuis-geldrest.test.js)
  assert.equal((await api('/api/privacy/delete', { geldGezien: true }, gast)).status, 200);
  await naar('+10d');
  await tot(async () => await saldo(host) - v, x => x === 80000, { wat: 'het verblijf van de vertrokken gast wordt betaald' });
});

/* ---------- wat er misgaat, met een kassa die de proef bestuurt ---------- */
function proef() {
  const data = {}, kas = { weiger: null, boek: null, log: [] };
  // de eigen poort voor geld dat vaststaat: hier open (beide standen: thuis-geldpoort.test.js)
  const pay = { vrijgavePoort: { verblijfVasthouden: () => null }, rekLid: c => 'lid:' + c, rekPartner: c => 'partner:' + c, ontvangstZaak: () => null,
    betaalZaak: async o => { kas.log.push(['in', o.centen]); if (kas.tijdens) kas.tijdens(); return kas.weiger || { ok: true }; },
    terugZaak: async o => { if (kas.terug) return kas.terug; kas.log.push(['terug', o.centen, o.idem]); return { ok: true }; },
    boekAsync: async o => { if (kas.boek) return kas.boek; kas.log.push(['vrij', o.centen, o.naar]); return { ok: true }; } };
  const { thuis } = require('../server/kern/thuis')({ db: { data }, save: () => {}, crypto, schoon: (v, n) => String(v == null ? '' : v).trim().slice(0, n || 200),
    reiswijzer: null, landVind: () => null, findSupplier: () => null, LANDEN: {}, payVan: () => pay, facturatieVan: () => null, klachtVan: () => { if (kas.klachtStuk) throw new Error('stuk'); return false; },
    seinen: { notify: () => {}, notifySupplier: () => {}, keyVan: async c => ({ key: c }) } });
  const id = thuis.thuisHuisZet('Host', { titel: 'Proefhuis', plaats: 'Ibiza', prijs: 100, maxGasten: 2, instant: true }, null).huis.id;
  const boeking = async (van = 5, tot = 7) => { const x = await thuis.thuisBoek('Gast', { id, van: dag(van), tot: dag(tot), gasten: 1 }); assert.ok(x.ok, x.error); return data.thuisBoekingen.find(b => b.ref === x.boeking.ref); };
  return { thuis, kas, boeking };
}

test('onvoldoende saldo: niets gebeurd, de boeking wacht nog', async () => {
  const { thuis, kas, boeking } = proef(), b = await boeking();
  kas.weiger = { status: 402, error: 'Er staat te weinig op uw RTG Pay.' };
  assert.equal((await thuis.thuisBetaal('Gast', { ref: b.ref, totaal: 200 })).status, 402);
  assert.deepEqual([b.status, b.geld], ['wacht-op-betaling', undefined]);
  kas.weiger = null; assert.ok((await thuis.thuisBetaal('Gast', { ref: b.ref, totaal: 200 })).ok); assert.equal(b.status, 'bevestigd');
});

test('een terugbetaling die mislukt laat alles staan; een betaling na het annuleren gaat meteen terug', async () => {
  const { thuis, kas, boeking } = proef(), b = await boeking();
  await thuis.thuisBetaal('Gast', { ref: b.ref, totaal: 200 });
  kas.terug = { status: 503, error: 'dicht' };
  // ZAKT OP: eerst de stand en dan het geld
  assert.equal((await thuis.thuisHostAnnuleer('Host', b.ref, 'Het dak lekt')).status, 503); assert.equal(b.status, 'bevestigd');
  kas.terug = null; assert.ok((await thuis.thuisHostAnnuleer('Host', b.ref, 'Het dak lekt')).ok);
  const c = await boeking(10, 12); kas.tijdens = () => { c.status = 'geannuleerd'; };
  assert.equal((await thuis.thuisBetaal('Gast', { ref: c.ref, totaal: 200 })).status, 409);
  assert.deepEqual(kas.log.slice(-1)[0], ['terug', 20000, 'thuis-terug:' + c.ref + ':laat']);
});

test('een volle wallet of een onleesbare klachtenlijst: het geld blijft staan en komt later', async () => {
  const { thuis, kas, boeking } = proef(), b = await boeking();
  await thuis.thuisBetaal('Gast', { ref: b.ref, totaal: 200 });
  Object.assign(b, { van: dag(-4), tot: dag(-2) });
  kas.klachtStuk = true; await thuis.thuisVerloop(); assert.equal(b.geld.vrij, undefined, 'niet kunnen lezen is niet "geen klacht"');
  kas.klachtStuk = false; kas.boek = { status: 409, error: 'Dit past niet in de wallet.' };
  await thuis.thuisVerloop(); assert.equal(thuis.thuisHostBord('Host').komend[0].geld.wacht, 'Dit past niet in de wallet.');
  kas.boek = null; await Promise.all([thuis.thuisVerloop(), thuis.thuisVerloop()]); await thuis.thuisVerloop();
  assert.deepEqual(kas.log.filter(x => x[0] === 'vrij'), [['vrij', 20000, 'lid:Host']]);
  assert.equal((await thuis.thuisAnnuleer('Gast', b.ref, 100)).status, 409, 'na aankomst is annuleren voorbij');
});

test('boven 50.000 euro, of zonder RTG Pay, blijft het zoals het was', async () => {
  const { thuis } = proef(), id = thuis.thuisHuisZet('Host', { titel: 'Kasteel', plaats: 'Ibiza', prijs: 30000, maxGasten: 2, instant: true }, null).huis.id;
  const x = (await thuis.thuisBoek('Gast', { id, van: dag(1), tot: dag(3), gasten: 1 })).boeking;
  assert.equal(x.status, 'bevestigd'); assert.equal(x.geld, null); assert.match(x.betaling, /Spreek de betaling af/);
});
