/* ZAKELIJK INKOPEN TOT HET EINDE (kern/groothandel/leverlus.js en
   kern/handelsketen/keuring.js), langs de echte routes: akkoord boven de grens van de
   zaak, annuleren, geheel of deels afkeuren, het antwoord, de creditnota, elke stap twee
   keer, en wat er gebeurt als niemand reageert. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { startServer, stop, wachtOpWaarde } = require('./helper');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-inkooplus-'));
const env = { SMTP_URL: '', RTG_AI_UIT: '1', RTG_DEMO: '1', RTG_DATA_DIR: TMP };
let srv, gh, baas, kok, club, was, P;
const api = async (pad, body, token) => {
  const r = await fetch(srv.base + (pad.startsWith('/') ? pad : '/api/supplier/' + pad), { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
const goed = async (...a) => { const r = await api(...a); assert.equal(r.status, 200, a[0] + ': ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
const seinen = async t => ((await goed('state', {}, t)).state.notifications || []).map(n => n.title + ' | ' + n.body);
const tel = (rij, re) => rij.filter(x => re.test(x)).length;
async function zaakIn(code, manager = true) {
  const wie = (await goed('roster', { code })).staff.find(x => (x.role === 'manager') === manager);
  return (await goed('login', { code, staffId: wie.id, pin: manager ? '1234' : '5678' })).token;
}
async function inloggen() { gh = await zaakIn('MERCABIZA'); baas = await zaakIn('KIKUNOI'); kok = await zaakIn('KIKUNOI', false); club = await zaakIn('VORA'); was = await zaakIn('LAVANDA'); }
const voorraad = async () => (await goed('groothandel/overzicht', {}, gh)).producten.find(p => p.id === P.id).voorraad;
const bestel = async (aantal, idem, t = kok) => (await goed('inkoop/bestel', { groothandelCode: 'MERCABIZA', regels: [{ productId: P.id, aantal }], idem }, t)).order;
const mijn = async ref => (await goed('inkoop/mijn', {}, baas)).bestellingen.find(o => o.ref === ref);
const lever = async ref => { for (const van of ['aangevraagd', 'bevestigd', 'onderweg']) await goed('groothandel/order/status', { ref, actie: 'verder', van }, gh); };
const uur = klaar => wachtOpWaarde(klaar, { ms: 20000, stap: 100, wat: 'de uurronde' });
test.before(async () => { srv = await startServer({ env }); await inloggen();
  P = (await goed('groothandel/product', { naam: 'Lustomaat', eenheid: 'kist', inkoopPrijs: 10, voorraad: 200, minBestel: 1 }, gh)).product; });
test.after(async () => { if (srv) await stop(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('dubbele tik is een bestelling; annuleren geeft de voorraad terug en de groothandel hoort het', async () => {
  const [a, b] = await Promise.all([bestel(3, 'tik-1'), bestel(3, 'tik-1')]);
  assert.equal(a.ref, b.ref); assert.equal(await voorraad(), 197);
  await goed('inkoop/annuleer', { ref: a.ref }, kok); assert.equal((await api('inkoop/annuleer', { ref: a.ref }, kok)).status, 409);
  assert.equal(await voorraad(), 200); assert.equal(tel(await seinen(gh), /Bestelling geannuleerd/), 1);
});

test('boven de grens wacht een bestelling van een medewerker op de manager, en de groothandel weet nog niets', async () => {
  assert.equal((await api('/api/supplier/inkoop/grens', { centen: 5000 }, kok)).status, 403, 'een medewerker zet zijn eigen grens niet');
  await goed('/api/supplier/inkoop/grens', { centen: 5000 }, baas); assert.equal((await api('/api/supplier/inkoop/grens', { centen: -1 }, baas)).status, 400);
  const o = await bestel(6, 'groot-1');
  assert.equal(o.status, 'wacht-akkoord'); assert.equal(await voorraad(), 200);
  const ink = (await goed('groothandel/overzicht', {}, gh)).inkomend;
  assert.equal(ink.open.concat(ink.afgerond).some(x => x.ref === o.ref), false);
  assert.equal((await api('groothandel/order/status', { ref: o.ref, actie: 'weiger' }, gh)).status, 404);
  assert.equal((await api('/api/supplier/inkoop/akkoord', { ref: o.ref, akkoord: true }, kok)).status, 403);
  assert.equal((await api('/api/supplier/inkoop/akkoord', { ref: o.ref, akkoord: true }, club)).status, 404, 'de manager van een andere zaak evenmin');
  await goed('/api/supplier/inkoop/akkoord', { ref: o.ref, akkoord: true }, baas);
  assert.equal((await goed('/api/supplier/inkoop/akkoord', { ref: o.ref, akkoord: true }, baas)).herhaald, true);
  assert.equal(await voorraad(), 194); assert.equal((await mijn(o.ref)).status, 'aangevraagd');
  const nee = await bestel(7, 'groot-2'); await goed('/api/supplier/inkoop/akkoord', { ref: nee.ref, akkoord: false, toelichting: 'Te veel' }, baas);
  assert.equal((await mijn(nee.ref)).status, 'geannuleerd'); assert.equal(await voorraad(), 194);
  assert.equal((await bestel(2, 'klein')).status, 'aangevraagd', 'onder de grens loopt hij gewoon door');
  assert.equal((await bestel(8, 'baas', baas)).status, 'aangevraagd', 'de manager hoeft zichzelf niets te vragen');
});

test('deels afkeuren: de groothandel erkent, de voorraad komt een keer terug, de koper hoort het', async () => {
  const o = await bestel(4, 'keur-1');
  assert.equal((await api('/api/supplier/inkoop/keur', { ref: o.ref, reden: 'Rot' }, kok)).status, 409, 'nog niet geleverd');
  await lever(o.ref);
  assert.equal((await api('/api/supplier/inkoop/keur', { ref: o.ref, reden: 'Rot' }, club)).status, 404, 'een andere zaak keurt deze levering niet');
  assert.equal((await api('/api/supplier/inkoop/keur', { ref: o.ref, regels: [{ regel: 0, aantal: 9 }], reden: 'Rot' }, kok)).status, 400);
  assert.equal((await api('/api/supplier/inkoop/keur', { ref: o.ref, regels: [{ regel: 0, aantal: 1 }] }, kok)).status, 400, 'zonder reden niet');
  const k = (await goed('/api/supplier/inkoop/keur', { ref: o.ref, regels: [{ regel: 0, aantal: 1 }], reden: 'Een kist was rot' }, kok)).keuring;
  assert.equal(k.bedrag, 10); assert.equal((await goed('/api/supplier/inkoop/keur', { ref: o.ref, reden: 'nog eens' }, kok)).herhaald, true);
  assert.equal((await goed('groothandel/overzicht', {}, gh)).inkomend.keuringen[0].ref, o.ref);
  const s = await seinen(gh); assert.equal(tel(s, /Levering afgekeurd/), 1); assert.equal(tel(s, /was rot/), 0);
  const voor = await voorraad(), omzet = (await goed('groothandel/overzicht', {}, gh)).inkomend.omzet;
  assert.equal((await api('/api/supplier/groothandel/keuring', { ref: o.ref, erkend: true }, kok)).status, 403, 'de koper antwoordt niet namens de groothandel');
  await goed('/api/supplier/groothandel/keuring', { ref: o.ref, erkend: true, terugInVoorraad: true }, gh);
  assert.equal((await goed('/api/supplier/groothandel/keuring', { ref: o.ref, erkend: true, terugInVoorraad: true }, gh)).herhaald, true);
  assert.equal((await api('/api/supplier/groothandel/keuring', { ref: o.ref, erkend: false, antwoord: 'toch niet' }, gh)).status, 409);
  assert.equal(await voorraad(), voor + 1); assert.equal((await goed('groothandel/overzicht', {}, gh)).inkomend.omzet, omzet - 10);
  assert.equal(tel(await seinen(baas), /erkent uw afkeuring van € 10/), 1);
});

test('geheel afkeuren, en de groothandel erkent het niet: de koper leest waarom', async () => {
  const o = await bestel(2, 'keur-2'); await lever(o.ref);
  assert.equal((await goed('/api/supplier/inkoop/keur', { ref: o.ref, reden: 'Verkeerd product' }, kok)).keuring.bedrag, 20);
  assert.equal((await api('/api/supplier/groothandel/keuring', { ref: o.ref, erkend: false }, gh)).status, 400);
  await goed('/api/supplier/groothandel/keuring', { ref: o.ref, erkend: false, antwoord: 'De bon is getekend voor akkoord' }, gh);
  assert.equal((await mijn(o.ref)).keuring.antwoord, 'De bon is getekend voor akkoord');
});

async function linnen(prijs, idem) {
  const h = (await goed('handel/bestellen', { leverancierCode: 'LAVANDA', titel: 'Linnen ' + idem, prijs, regels: [{ wat: 'servetten', aantal: 100, eenheid: 'stuk' }], idem }, club)).handel;
  await goed('handel/leveren', { id: h.id, bewijs: 'Portier' }, was); return h.id;
}
test('handelsketen: deels afgekeurd en erkend maakt de factuur lager; geheel afgekeurd sluit zonder factuur', async () => {
  const id = await linnen(100, 'h1');
  assert.equal((await goed('handel/bestellen', { leverancierCode: 'LAVANDA', titel: 'Linnen h1', prijs: 100, regels: [{ wat: 'servetten', aantal: 100, eenheid: 'stuk' }], idem: 'h1' }, club)).handel.id, id);
  await goed('/api/supplier/handel/afkeuren', { id, watMis: 'Vlekken', afkeurBedrag: 30 }, club);
  assert.equal((await api('handel/factureren', { id, bedrag: 100 }, was)).status, 409, 'eerst antwoorden');
  assert.equal((await api('/api/supplier/handel/erkennen', { id }, club)).status, 403, 'de koper antwoordt niet namens de leverancier');
  await goed('/api/supplier/handel/erkennen', { id }, was); assert.equal((await goed('/api/supplier/handel/erkennen', { id }, was)).herhaald, true);
  assert.equal((await api('handel/factureren', { id, bedrag: 100 }, was)).status, 409);
  assert.equal((await goed('handel/factureren', { id, bedrag: 70 }, was)).handel.status, 'gefactureerd');
  const heel = await linnen(50, 'h2'); await goed('/api/supplier/handel/afkeuren', { id: heel, watMis: 'Alles nat' }, club);
  assert.equal((await goed('/api/supplier/handel/erkennen', { id: heel }, was)).handel.status, 'vervallen');
});

test('handelsketen: ligt de factuur er al, dan komt er precies een creditnota', async () => {
  const id = await linnen(80, 'h3'); await goed('handel/factureren', { id, bedrag: 80 }, was);
  await goed('/api/supplier/handel/afkeuren', { id, watMis: 'Te laat ontdekt', afkeurBedrag: 25 }, club);
  await Promise.all([api('/api/supplier/handel/erkennen', { id }, was), api('/api/supplier/handel/erkennen', { id }, was)]);
  const h = (await goed('handel/mijn', {}, club)).alsKoper.find(x => x.id === id);
  assert.equal(h.status, 'gefactureerd'); assert.equal(h.keuring.status, 'erkend'); assert.ok(h.keuring.creditnota.nummer);
  assert.equal((await api('/api/supplier/handel/afkeuren', { id, watMis: 'nog eens' }, club)).body.herhaald, true);
  assert.equal(tel(await seinen(club), /Afkeuring erkend.*Linnen h3/), 1);
  const nee = await linnen(40, 'h4'); await goed('/api/supplier/handel/afkeuren', { id: nee, watMis: 'Kreukels' }, club);
  for (const [wie, wat, code] of [[club, 'Zo afgesproken', 403], [gh, 'Zo afgesproken', 403], [was, '', 400]])
    assert.equal((await api('/api/supplier/handel/betwisten', { id: nee, antwoord: wat }, wie)).status, code);
  assert.equal((await goed('/api/supplier/handel/betwisten', { id: nee, antwoord: 'Zo afgesproken' }, was)).handel.status, 'geleverd');
  await api('/api/supplier/handel/betwisten', { id: nee, antwoord: 'Zo afgesproken' }, was);
  assert.equal(tel(await seinen(club), /Afkeuring niet erkend.*Linnen h4/), 1, 'een dubbele tik meldt niets nieuws');
  await goed('handel/factureren', { id: nee, bedrag: 40 }, was);
});

test('niemand reageert: een herinnering na een week, en een open bestelling vervalt na twee weken', async () => {
  const keur = await bestel(2, 'stil-1'); await lever(keur.ref); await goed('/api/supplier/inkoop/keur', { ref: keur.ref, reden: 'Geplet' }, kok);
  const handel = await linnen(60, 'h5'); await goed('/api/supplier/handel/afkeuren', { id: handel, watMis: 'Scheuren' }, club);
  const open = await bestel(3, 'stil-2'), wacht = await bestel(9, 'stil-3'), voor = await voorraad();
  const vast = (await goed('inkoop/mijn', {}, baas)).bestellingen.filter(o => o.status === 'aangevraagd').reduce((n, o) => n + o.regels.filter(r => r.productId === P.id).reduce((m, r) => m + r.aantal, 0), 0);
  await stop(srv.child); srv = await startServer({ env: { ...env, RTG_KLOK: '+15d' } }); await inloggen();
  await uur(async () => (await mijn(open.ref)).status === 'vervallen');
  assert.equal((await mijn(open.ref)).status, 'vervallen'); assert.equal((await mijn(wacht.ref)).status, 'vervallen');
  assert.equal(await voorraad(), voor + vast, 'wat vastlag is terug, wat op akkoord wachtte nam nooit iets');
  await uur(async () => tel(await seinen(was), /Afkeuring wacht op uw reactie.*Linnen h5/) > 0);
  assert.equal(tel(await seinen(was), /Afkeuring wacht op uw reactie.*Linnen h5/), 1);
  assert.equal(tel(await seinen(gh), /Afkeuring wacht op uw reactie/), 1); assert.equal((await mijn(keur.ref)).keuring.status, 'gemeld', 'herinneren beslist niets');
});
