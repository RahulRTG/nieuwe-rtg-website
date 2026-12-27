/* HET AANTAL BIJ EEN DRAAIBOEK IS DE STAND VAN GISTEREN (MARKETING.md par. 3.3).

   Een zaak ziet elke bon met codenaam binnenkomen. Telde een draaiboek met de aankopen van
   nu, dan versprong het aantal bij Nurture op het moment dat Anna haar tweede bon kreeg:
   van 6 naar 5 als zij zich aanmeldde, en anders niet. Bij een grote zaak net zo goed als
   bij een kleine. Hier tegen een echte server, met genoeg betalende leden aan beide kanten
   van de regel om het aantal open te laten.

   Daarnaast de bron zelf (server/opzet/kanalentoegang-klanten.js): welke bon de zaak aan
   het eind van een dag kende, wie zich kan aanmelden, en wat er dicht blijft als niemand
   iets zegt.
   Draai: node --test test/marketing-telling-gisteren.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, stopNet, maakBetaaldRtgTestaccount } = require('./helper');
const { dagenLater } = require('./lib/zaakdagen');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-telling-'));
process.env.RTG_DATA_DIR = path.join(TMP, 'kern'); // voor de toetsen op de bron, zonder server
const ENV = { NODE_ENV: 'test', RTG_DEMO: '1', RTG_DATA_DIR: path.join(TMP, 'server'), RTG_STORE: 'json', SMTP_URL: '' };
const WACHTWOORD = 'geheim12345', NURTURE = { draaiboek: 'nurture' };
let srv, manager, gerecht;
const leden = [];

async function goed(pad, body, token) {
  const headers = { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) };
  const r = await fetch(srv.base + pad, { method: 'POST', headers, body: JSON.stringify(body || {}) }), uit = await r.json();
  assert.equal(r.status, 200, pad + ' ' + JSON.stringify(uit).slice(0, 300));
  return uit;
}
async function zaakIn() {
  const { staff } = await goed('/api/supplier/roster', { code: 'KIKUNOI' });
  const r = await goed('/api/supplier/login', { code: 'KIKUNOI', staffId: staff.find((x) => x.role === 'manager').id, pin: '1234' });
  manager = r.token;
  return r;
}
async function morgen() {
  await stopNet(srv.child);
  dagenLater(ENV.RTG_DATA_DIR);
  srv = await startServer({ env: ENV });
  await zaakIn();
  for (const l of leden) l.token = (await goed('/api/auth/login', { login: l.email, password: WACHTWOORD, pasApp: 'rtg' })).token;
}
const bestel = async (l) => (await goed('/api/order', { supplierCode: 'KIKUNOI', items: [{ id: gerecht.id, qty: 1 }] }, l.token)).order;
async function koop(l, n) {
  for (let i = 0; i < n; i++) await goed('/api/order/pay', { ref: (await bestel(l)).ref }, l.token);
}
const tel = () => goed('/api/supplier/marketing/draaiboek', NURTURE, manager);
const bonnen = async () => { const r = await goed('/api/supplier/state', {}, manager); return (r.state || r).orders; };
const zin = (n, van) => 'Stand van gisteren: ' + n + ' aangemelde klanten in deze regel; ' + van + ' aangemeld in totaal.';

test.before(async () => {
  for (const map of [ENV.RTG_DATA_DIR, process.env.RTG_DATA_DIR]) fs.mkdirSync(map, { recursive: true });
  srv = await startServer({ env: ENV });
  gerecht = (await zaakIn()).state.menu.find((m) => !m.alcohol && m.station !== 'bar');
  for (let i = 0; i < 12; i++) {
    const email = 'telling-' + i + '@example.test';
    const r = await goed('/api/auth/register', { name: 'Telling ' + i, email, phone: '06123459' + String(10 + i),
      password: WACHTWOORD, geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
    maakBetaaldRtgTestaccount(ENV.RTG_DATA_DIR, email);
    leden.push({ token: r.token, email });
  }
  // Anna (0), Bea (1) en vijf anderen kochten een keer, de laatste vijf twee keer. Bea en de
  // laatste twee meldden zich niet aan.
  for (const [i, l] of leden.entries()) {
    await koop(l, i < 7 ? 1 : 2);
    if (i !== 1 && i < 10) await goed('/api/member/zaakpost/zet', { zaak: 'KIKUNOI', aan: true }, l.token);
  }
  // Anna en Bea zetten er ook een klaar die zij niet betaalden: de zaak ziet die niet
  for (const l of leden.slice(0, 2)) l.onbetaald = (await bestel(l)).ref;
  await goed('/api/supplier/marketing/dossier/zet', { versie: 0, voice: { aanspreekvorm: 'u' }, uitgangen: ['rtmail'] }, manager);
  await morgen();
});
test.after(async () => { if (srv) await stop(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('1. een aangemelde klant bestelt en de zaak ziet haar bon: het aantal verspringt niet', async () => {
  const voor = await tel(), eerder = (await bonnen()).length;
  assert.deepEqual([voor.aantal, voor.aangemeld, voor.tekst], [6, 9, zin(6, 9)]);
  for (const l of leden.slice(0, 2)) { // eerst Anna, dan Bea
    await koop(l, 1);
    assert.deepEqual(await tel(), voor);
  }
  assert.equal((await bonnen()).length, eerder + 2, 'terwijl de zaak allebei de bonnen meteen ziet');
});

/* Annuleert zij vandaag de bestelling van gisteren die zij nooit betaalde, dan leest de zaak
   dat met haar codenaam. Telde die bon vanaf dat moment ineens mee, dan viel Anna uit de regel
   en Bea niet, en zei het aantal wie van de twee zich aanmeldde. */
test('2. wie een nooit betaalde bestelling van gisteren annuleert, laat het aantal ook staan', async () => {
  const voor = await tel();
  assert.deepEqual([voor.aantal, voor.aangemeld], [6, 9]);
  for (const l of leden.slice(0, 2)) {
    assert.equal((await goed('/api/annuleer', { soort: 'order', ref: l.onbetaald }, l.token)).terugbetaald, 0);
    assert.deepEqual(await tel(), voor);
  }
});

test('3. wie zijn aanmelding in de zaak uit en weer aan zet, laat geen enkel aantal verspringen', async () => {
  const volgers = async () => (await goed('/api/supplier/pr/overzicht', {}, manager)).nieuwsbrief.volgers;
  const voor = [await tel(), await volgers()];
  assert.deepEqual([voor[0].aantal, voor[1]], [6, 9]);
  for (const [l, standen] of [[leden[5], [false, true]], [leden[1], [true, false]]]) { // een aangemeld lid, en Bea
    for (const aan of standen) {
      await goed('/api/member/zaakpost/zet', { zaak: 'KIKUNOI', aan }, l.token);
      assert.deepEqual([await tel(), await volgers()], voor);
    }
  }
});

test('4. ook de mail van vandaag gaat naar wie gisteren in de regel viel, en het aantal is hetzelfde', async () => {
  await koop(leden[2], 1); // nu zijn er nog maar vier die een keer kochten: met de stand van nu ging het aantal dicht
  const s = await goed('/api/supplier/marketing/draaiboek/start', { ...NURTURE, onderwerp: 'Tot snel', kern: 'De kaart staat klaar.' }, manager);
  assert.deepEqual([s.aantal, s.tekst], [6, zin(6, 9)]);
  const v = (await goed('/api/supplier/marketing/balie/beslis', { id: s.voorstel.id, actie: 'goedkeuren' }, manager)).voorstel;
  assert.equal(v.uitkomst, 'verstuurd via RTMAIL aan 6 aangemelde klanten', 'vijf zou zeggen dat Anna zich aanmeldde');
  const post = async (l) => (await goed('/api/member/rtmail/inbox', {}, l.token)).berichten.filter((m) => m.soort === 'zaakpost').length;
  assert.deepEqual([await post(leden[0]), await post(leden[1])], [1, 0]);
});

test('5. een dag later telt hun tweede bon mee: er zijn er nog vier die een keer kochten, dus geen aantal meer', async () => {
  await morgen();
  assert.deepEqual((({ aantal, tekst }) => [aantal, tekst])(await tel()), [null,
    'Wij noemen geen aantal, want er vallen te weinig klanten binnen de regel van dit draaiboek, of juist erbuiten. ' +
    'De mail gaat naar wie zich aanmeldde en in de regel valt. Stand van gisteren: 9 aangemeld in totaal.']);
});

/* --- de bron, zonder server --- */
const dbLaag = require('../server/db');
const kanalen = require('../server/opzet/kanalentoegang');
const DAG = '2026-12-21';
const bon = (wie, at, meer) => ({ customerCodename: wie, customerTier: 'rtg', betaalMoment: 'vooraf', status: 'nieuw', paid: true, at, paidAt: at, total: 10, ...meer });
function klanten(orders, boekingen, dag) {
  dbLaag.ordersVanZaak = () => orders; dbLaag.boekingenVanZaak = () => boekingen || [];
  const rij = kanalen({ db: () => ({ data: {} }) }).zaakKanalen.klanten('ZAAK', dag);
  return Object.fromEntries(rij.map((k) => [k.codenaam, [k.aantal, k.laatste, !!k.gast]]));
}

test('6. de bon zoals de zaak hem aan het eind van de dag kende', () => {
  const orders = [
    bon('Middag', '2026-12-21T11:00:00Z'),
    bon('Vandaag', '2026-12-22T09:00:00Z'),
    bon('Nietbetaald', '2026-12-22T09:00:00Z', { betaalMoment: 'achteraf', paidAt: null }),
    // besteld om 23:50, vooraf betaald om 00:10: de zaak zag hem pas vandaag
    bon('Nacht', '2026-12-21T22:50:00Z', { paidAt: '2026-12-21T23:10:00Z' }),
    // achteraf betalen: de zaak zag hem gisteren al, en de betaling van vandaag verandert nog niets
    bon('Achteraf', '2026-12-20T11:00:00Z', { betaalMoment: 'achteraf', paidAt: '2026-12-22T08:00:00Z', finishedAt: '2026-12-22T07:00:00Z' })
  ];
  assert.deepEqual(klanten(orders, [bon('Boeking', '2026-12-22T09:00:00Z')], DAG), { Middag: [1, DAG, false], Achteraf: [1, '2026-12-20', false] });
  const nu = klanten(orders, [bon('Boeking', '2026-12-22T09:00:00Z')]);
  assert.deepEqual(Object.keys(nu).sort(), ['Achteraf', 'Boeking', 'Middag', 'Nacht', 'Nietbetaald', 'Vandaag'], 'zonder dag is het de stand van nu');
  assert.equal(nu.Achteraf[1], '2026-12-22');
  assert.equal(orders[4].paidAt, '2026-12-22T08:00:00Z', 'de bon zelf blijft zoals hij was');
});

test('7. wie is een klant, en wie van hen kan zich aanmelden', () => {
  const wacht = { status: 'wacht-op-betaling', paid: false, paidAt: null };
  assert.deepEqual(klanten([
    bon('Lid', '2026-12-01T11:00:00Z'), bon('Gast', '2026-12-01T11:00:00Z', { customerTier: 'guest' }),
    bon('Later', '2026-12-01T11:00:00Z', { customerTier: 'guest' }), bon('Later', '2026-12-05T11:00:00Z', { customerTier: 'business' }),
    bon('Onbekend', '2026-12-01T11:00:00Z', { customerTier: null }),
    bon('Nooitbetaald', '2026-12-01T11:00:00Z', wacht), bon('naloop · Kok', '2026-12-01T11:00:00Z', { intern: true }), bon('Deurverkoop', '2026-12-01T11:00:00Z')
  ], [bon('Ookniet', '2026-12-01T11:00:00Z', wacht)], DAG),
  { Lid: [1, '2026-12-01', false], Gast: [1, '2026-12-01', true], Later: [2, '2026-12-05', false], Onbekend: [1, '2026-12-01', true] });
});

/* Vooraf betalen: de bon komt met de betaling bij de zaak binnen. Of hij ooit betaald is, zegt
   zijn stand van nu niet: een geannuleerde boeking staat weer op onbetaald (kern/ervaring/
   leden/annuleren.js), en een nooit betaalde bestelling heet na annuleren "geweigerd". */
test('8. vooraf betalen telt alleen als er ooit betaald is, hoe de bon nu ook staat', () => {
  const toen = '2026-12-10T11:00:00Z', nooit = { paid: false, paidAt: null };
  const wie = (meer, later) => klanten([bon('Order', toen, meer), bon('Order', toen, later)], [bon('Boeking', toen, meer), bon('Boeking', toen, later)], DAG);
  for (const status of ['wacht-op-betaling', 'geweigerd', 'geannuleerd', 'nieuw']) {
    assert.deepEqual(wie({ ...nooit, status }, { ...nooit, status, geannuleerdDoor: 'lid' }), {}, status);
  }
  // betaald en daarna geannuleerd: de zaak heeft hem gezien, dus er verandert niets aan het verleden
  const terug = { status: 'terugbetaald', refunded: true, refundedAt: '2026-12-22T09:00:00Z' };
  assert.deepEqual(wie(terug, { ...terug, status: 'geweigerd', paid: false }), { Order: [2, '2026-12-10', false], Boeking: [2, '2026-12-10', false] });
  // een oude bon zonder betaalmoment of zonder betaaldatum telt zoals hij telde
  assert.deepEqual(wie({ ...nooit, betaalMoment: undefined, status: 'afgerond' }, { paidAt: undefined }), { Order: [2, '2026-12-10', false], Boeking: [2, '2026-12-10', false] });
  // achteraf betalen: de zaak zag hem meteen, ook als hij nooit betaald is
  assert.deepEqual(wie({ ...nooit, betaalMoment: 'achteraf' }, { ...nooit, betaalMoment: 'achteraf', status: 'geweigerd' }), { Order: [2, '2026-12-10', false], Boeking: [2, '2026-12-10', false] });
});

/* "Gisteren kwam binnen" in de marketingochtend (par. 0.7) telde elke rij van die dag, ook de bestelling van iemand die
   voor het betalen afhaakte. Die heeft de zaak nooit gekregen (tot 27 december 2026). */
test('8b. gisteren kwam binnen: wat de zaak die dag echt kreeg, ook als er pas na middernacht vooraf betaald is', () => {
  const nooit = { paid: false, paidAt: null };
  const op = (orders, boekingen) => {
    dbLaag.ordersVanZaak = () => orders; dbLaag.boekingenVanZaak = () => boekingen || [];
    const { binnen, omzet } = kanalen({ db: () => ({ data: {} }), webmaker: () => null }).zaakKanalen.dagcijfers('ZAAK', DAG);
    return [binnen, omzet];
  };
  const toen = '2026-12-21T11:00:00Z';
  for (const status of ['wacht-op-betaling', 'geweigerd', 'geannuleerd']) {
    assert.deepEqual(op([bon('Afgehaakt', toen, { ...nooit, status })], [bon('Afgehaakt', toen, { ...nooit, status })]), [0, 0], status);
  }
  assert.deepEqual(op([bon('Nacht', '2026-12-21T22:50:00Z', { paidAt: '2026-12-21T23:10:00Z' })]), [0, 0], 'betaald na middernacht: die telt morgen');
  assert.deepEqual(op([bon('Nacht', '2026-12-20T22:50:00Z', { paidAt: '2026-12-20T23:10:00Z' })]), [1, 10], 'en die van een nacht eerder telt nu, met zijn geld');
  assert.deepEqual(op([bon('naloop · Kok', toen, { intern: true, total: 0, betaalMoment: undefined })]), [0, 0], 'een spoedbon van het eigen team');
  // wat bleef: achteraf betalen telt meteen, een geannuleerde betaalde boeking kwam wel binnen, en een kaartje aan de deur ook
  assert.deepEqual(op([bon('Achteraf', toen, { ...nooit, betaalMoment: 'achteraf' }), bon('Oud', toen, { betaalMoment: undefined, paidAt: undefined })],
    [bon('Terug', toen, { ...nooit, paidAt: toen, refunded: true, status: 'geweigerd' }), bon('Deurverkoop', toen, { betaalMoment: 'deur', paidAt: undefined, total: undefined, price: 25 })]), [4, 35]);
  assert.deepEqual(op([], [bon('Deurverkoop', toen, { ...nooit, betaalMoment: 'deur', status: 'geweigerd' })]), [0, 0], 'aan de deur, en de betaling lukte niet');
});

test('9. wat niemand zegt blijft dicht: geen opslag is geen leeg klantenboek, en een mailing zonder merk toont geen aantal', () => {
  assert.equal(kanalen({ db: () => null }).zaakKanalen.klanten('ZAAK', DAG), null);
  const brieven = [];
  const ingang = kanalen({ db: () => null, rtmail: () => ({ mailing: (b) => { brieven.push(b.aantalDicht); return { ok: true, zending: 'z1', bezorgd: 7 }; } }) }).zaakKanalen;
  for (const extra of [{}, { aantalDicht: true }, { aantalDicht: false }]) {
    assert.equal(ingang.zaakpost('KIKUNOI', { onderwerp: 'x', tekst: 'y', codenamen: ['A'], ...extra }).bezorgd, 7);
  }
  assert.deepEqual(brieven, [true, true, false]);
});
