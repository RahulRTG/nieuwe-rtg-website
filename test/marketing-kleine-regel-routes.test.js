/* Een regel met maar een paar klanten erin of erbuiten noemt nergens een aantal
   (MARKETING.md par. 3.3), tegen een echte server en met echte bestellingen.

   De zaak kent haar klanten uit haar eigen klantenboek. Hier is dat een klant die twee
   keer bestelde en betaalde, naast leden die nooit iets kochten. In de regel "nooit of
   een keer gekocht" valt alleen zij erbuiten, en dan zegt het aantal van de regel naast
   het totaal of zij zich aanmeldde. Daarom hier twee keer dezelfde mailing met evenveel
   aanmeldingen, eerst zonder en dan met die klant: alles wat de zaak te lezen krijgt
   moet gelijk blijven, op elke plek waar het aantal terugkomt.

   OM HAAR HEEN staat wat de groep groter doet LIJKEN: vijf klanten met een gratis account,
   die zich niet kunnen aanmelden, en vier leden die een bestelling begonnen en nooit
   betaalden, zodat de zaak die niet zag. Telt een van beide mee, dan komt het aantal open.
   De zaak ziet de stand van gisteren; `morgen()` maakt van vandaag gisteren.
   De rekenregel zelf staat in test/marketing-draaiboeken.test.js.
   Draai: node --test test/marketing-kleine-regel-routes.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, stopNet, maakBetaaldRtgTestaccount } = require('./helper');
const { dagenLater } = require('./lib/zaakdagen');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-kleine-regel-'));
const ENV = { NODE_ENV: 'test', RTG_DEMO: '1', RTG_DATA_DIR: TMP, RTG_STORE: 'json', SMTP_URL: '' };
const LINK = 'https://kikunoi.example/kaart', WACHTWOORD = 'geheim12345';
const WAAROM = 'er vallen te weinig klanten binnen de regel van dit draaiboek, of juist erbuiten';
const DICHT = 'aangemelde klanten; wij noemen geen aantal, want ' + WAAROM;
const TEL = 'Wij noemen geen aantal, want ' + WAAROM + '. De mail gaat naar wie zich aanmeldde en in de regel valt. Stand van gisteren: 6 aangemeld in totaal.';
let srv, manager, kok, anna, gerecht;
const lezers = [];

async function api(pad, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const r = await fetch(srv.base + pad, { method: 'POST', headers, body: JSON.stringify(body || {}) });
  return { status: r.status, body: await r.json() };
}
const goed = async (pad, body, token) => { const r = await api(pad, body, token); assert.equal(r.status, 200, pad + ' ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
const post = async (l) => (await goed('/api/member/rtmail/inbox', {}, l.token)).berichten.filter((m) => m.soort === 'zaakpost');
const zet = (l, aan) => goed('/api/member/zaakpost/zet', { zaak: 'KIKUNOI', aan }, l.token);

const inlog = async (code, rol, pin) => goed('/api/supplier/login', { code, pin,
  staffId: (await goed('/api/supplier/roster', { code })).staff.find((x) => (rol === 'manager') === (x.role === 'manager')).id });

async function zaakIn() {
  const baas = await inlog('KIKUNOI', 'manager', '1234');
  manager = baas.token;
  kok = (await inlog('KIKUNOI', 'medewerker', '5678')).token;
  return baas;
}
/* Een dag verder: wat er tot nu toe gebeurde, was gisteren. */
async function morgen() {
  await stopNet(srv.child);
  dagenLater(TMP);
  srv = await startServer({ env: ENV });
  await zaakIn();
  for (const l of [anna, ...lezers]) l.token = (await goed('/api/auth/login', { login: l.email, password: WACHTWOORD, pasApp: 'rtg' })).token;
}
/* Twee keer bestellen is een vaste klant. Zonder betaling krijgt de zaak de bon nooit te zien. */
async function bestelTweemaal(token, betaal) {
  for (let i = 0; i < 2; i++) {
    const o = (await goed('/api/order', { supplierCode: 'KIKUNOI', items: [{ id: gerecht.id, qty: 1 }] }, token)).order;
    assert.equal(o.status, 'wacht-op-betaling');
    if (betaal) await goed('/api/order/pay', { ref: o.ref }, token);
  }
}

test.before(async () => {
  srv = await startServer({ env: ENV });
  const baas = await zaakIn();
  gerecht = baas.state.menu.find((m) => !m.alcohol && m.station !== 'bar');
  const nieuw = async (i, tier) => {
    const email = 'kleine-regel-' + i + '@example.test';
    const r = await goed('/api/auth/register', { name: 'Regel ' + i, email, phone: '06123458' + String(10 + i),
      password: WACHTWOORD, geboortedatum: '1990-01-01', tier, pasApp: 'rtg' });
    if (tier === 'guest') return { token: r.token };
    maakBetaaldRtgTestaccount(TMP, email);
    return { token: r.token, email };
  };
  anna = await nieuw(0, 'rtg');
  for (let i = 1; i < 7; i++) lezers.push(await nieuw(i, 'rtg'));
  await bestelTweemaal(anna.token, true);
  for (let i = 7; i < 12; i++) await bestelTweemaal((await nieuw(i, 'guest')).token, true);
  for (const l of lezers.slice(0, 4)) await bestelTweemaal(l.token, false);
  for (const l of lezers) await zet(l, true);
  await goed('/api/supplier/marketing/dossier/zet', { versie: 0, voice: { aanspreekvorm: 'u' }, uitgangen: ['rtmail'] }, manager);
  await morgen();
});
test.after(async () => { if (srv) await stop(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

/* Start, keur goed, laat een ontvanger twee keer klikken, en lees alles wat de zaak over
   deze mailing te zien krijgt. Zonder nummers en tijden, zodat twee mailings te
   vergelijken zijn. */
async function mailing(regel, onderwerp) {
  const s = await goed('/api/supplier/marketing/draaiboek/start', { ...regel, onderwerp, kern: 'Lees de kaart op ' + LINK }, manager);
  const v = (await goed('/api/supplier/marketing/balie/beslis', { id: s.voorstel.id, actie: 'goedkeuren' }, manager)).voorstel;
  assert.equal(v.uitgevoerd, true, JSON.stringify(v).slice(0, 300));
  const b = (await post(lezers[0])).find((m) => m.onderwerp === onderwerp);
  for (let i = 0; i < 2; i++) assert.equal((await goed('/api/member/rtmail/klik', { bericht: b.id, url: LINK }, lezers[0].token)).geteld, true);
  const balie = await goed('/api/supplier/marketing/balie', {}, manager);
  const opBalie = balie.voorstellen.find((x) => x.id === v.id);
  const uitkomst = (x) => ({ uitkomst: x.uitkomst, verwijzing: x.verwijzing });
  const verzonden = async (token) => (await goed('/api/supplier/rtmail/verzonden', {}, token)).berichten.filter((m) => m.onderwerp === onderwerp).map((m) => m.massa);
  const analyse = (await goed('/api/supplier/marketing/analyse', {}, manager)).resultaten.find((x) => x.id === v.id);
  const kliks = (await goed('/api/supplier/marketing/analyse/mailkliks', {}, manager)).mails.find((x) => x.ref === v.id);
  const uit = await goed('/api/supplier/rtmail/export', { reden: 'Jaarstukken van de zaak' }, manager);
  return {
    tel: await goed('/api/supplier/marketing/draaiboek', regel, manager),
    start: { aantal: s.aantal, tekst: s.tekst },
    besluit: uitkomst(v), balie: uitkomst(opBalie),
    analyse: { graad: analyse.graad, bezorgd: analyse.bezorgd, tekst: analyse.tekst },
    kliks: { ontvangers: kliks.ontvangers, kliks: kliks.kliks, perLink: kliks.perLink, tekst: kliks.tekst },
    verzonden: await verzonden(manager), medewerker: await verzonden(kok),
    export: uit.berichten.filter((m) => m.onderwerp === onderwerp).map((m) => m.massa)
  };
}

test('1. of die ene klant aangemeld is, verandert nergens wat de zaak leest', async () => {
  const zonder = await mailing({ draaiboek: 'nurture' }, 'Zonder Anna');
  assert.equal((await post(anna)).length, 0);
  await zet(lezers[5], false);
  await zet(anna, true);
  await morgen();
  const met = await mailing({ draaiboek: 'nurture' }, 'Met Anna');
  assert.deepEqual(met, zonder, 'evenveel aanmeldingen, dus hetzelfde antwoord');
  // zij kreeg hem niet (zij valt buiten de regel), en wie zich afmeldde ook niet
  assert.equal((await post(anna)).length, 0);
  assert.equal((await post(lezers[5])).length, 1);
  assert.equal((await post(lezers[0])).length, 2);

  assert.deepEqual([met.tel.aantal, met.tel.aangemeld], [null, 6]);
  assert.equal(met.tel.tekst, TEL);
  assert.deepEqual(met.start, { aantal: null, tekst: TEL });
  assert.equal(met.balie.uitkomst, 'verstuurd via RTMAIL aan ' + DICHT);
  assert.equal(met.balie.verwijzing.bezorgd, null);
  assert.deepEqual(met.analyse, { graad: 'gemeten', bezorgd: null, tekst: 'Bezorgd aan ' + DICHT + '.' });
  assert.deepEqual([met.kliks.ontvangers, met.kliks.kliks, met.kliks.perLink], [null, null, []]);
  assert.match(met.kliks.tekst, /^kliks blijven dicht: /);
  for (const plek of ['verzonden', 'medewerker', 'export']) assert.deepEqual(met[plek], [{ aantal: null, tekst: DICHT }], plek);
  assert.equal(/minder dan|\b0\b|\b5\b/.test(JSON.stringify(met)), false, 'geen getal, ook niet in woorden');
});

test('2. de nieuwsbrief laat niemand weg: daar is het aantal het totaal, en dat mag', async () => {
  const n = await mailing({ draaiboek: 'nieuwsbrief' }, 'Voor iedereen');
  assert.deepEqual([n.tel.aantal, n.tel.aangemeld], [6, 6]);
  assert.equal(n.start.tekst, 'Stand van gisteren: 6 aangemelde klanten in deze regel; 6 aangemeld in totaal.');
  assert.equal(n.balie.uitkomst, 'verstuurd via RTMAIL aan 6 aangemelde klanten');
  assert.deepEqual([n.analyse.bezorgd, n.kliks.ontvangers, n.kliks.kliks, n.kliks.tekst], [6, 6, null, 'nog geen 5 kliks bij 6 ontvangers'],
    'van de kliks alleen de stand van gisteravond (test/marketing-kliks.test.js)');
  assert.deepEqual(n.verzonden, [{ aantal: 6, tekst: '6 aangemelde klanten' }]);
  // en de mailings van daarnet blijven dicht
  const rijen = (await goed('/api/supplier/rtmail/verzonden', {}, manager)).berichten.filter((m) => /Anna$/.test(m.onderwerp));
  assert.deepEqual(rijen.map((m) => m.massa.tekst), [DICHT, DICHT]);
});

test('3. valt er niemand in, dan gaat er niets weg en zegt de reden niet om wie het gaat', async () => {
  const regel = { draaiboek: 'winback', dagen: 60 };
  const t = await goed('/api/supplier/marketing/draaiboek', regel, manager);
  assert.deepEqual([t.aantal, t.aangemeld], [null, 6], 'geen nul: die zegt dat Anna hier niet in valt of niet aangemeld is');
  assert.equal(t.tekst, TEL);
  const voor = (await post(lezers[0])).length;
  const s = await goed('/api/supplier/marketing/draaiboek/start', { ...regel, onderwerp: 'We missen u', kern: 'Kom eens langs.' }, manager);
  assert.equal(s.tekst, TEL);
  const v = (await goed('/api/supplier/marketing/balie/beslis', { id: s.voorstel.id, actie: 'goedkeuren' }, manager)).voorstel;
  assert.equal(v.uitgevoerd, false);
  assert.equal(v.uitgangReden, 'er is op dit moment niemand om deze mail aan te sturen; er is niets verstuurd');
  assert.equal((await post(lezers[0])).length, voor);
  assert.equal((await post(anna)).length, 1, 'alleen de nieuwsbrief');
  assert.equal((await goed('/api/supplier/rtmail/verzonden', {}, manager)).berichten.some((m) => m.onderwerp === 'We missen u'), false);
});

/* Het klantenboek neemt elke bon mee, ook een spoedbon van een collega en een kaartje aan
   de deur. Die telden als klant: vier collega's naast Anna, en de groep leek groot genoeg
   om het aantal te noemen. Hun bonnen dragen geen pas, dus hier telt het aantal klanten. */
test('4. een collega met een spoedbon of een kaartje aan de deur is geen klant', async () => {
  const team = [manager, kok];
  for (const name of ['Collega Drie', 'Collega Vier']) {
    const n = await goed('/api/supplier/staff/add', { name, role: 'staff' }, manager);
    team.push((await goed('/api/supplier/login', { code: 'KIKUNOI', staffId: n.staff.id, pin: n.pin })).token);
  }
  for (const t of team) for (let i = 0; i < 2; i++) await goed('/api/supplier/order/spoed', { itemId: gerecht.id, qty: 1 }, t);
  await morgen();
  const t = await goed('/api/supplier/marketing/draaiboek', { draaiboek: 'nurture' }, manager);
  assert.deepEqual([t.aantal, t.tekst], [null, TEL]);
  assert.equal((await goed('/api/supplier/marketing/research/publiek', {}, manager)).klanten, 6, 'Anna en vijf klanten zonder pas; geen collega en geen onbetaalde bestelling');

  const club = (await inlog('PONTO', 'manager', '1234')).token;
  const avond = (await goed('/api/supplier/activiteit', { name: 'Vrijdagnacht', prijs: 25, capaciteit: 3, tijden: '23:00' }, club)).activiteiten.find((a) => a.name === 'Vrijdagnacht');
  await goed('/api/supplier/ticket/deurverkoop', { activiteitId: avond.id, tijd: '23:00', personen: 1, method: 'contant' }, club);
  assert.equal((await goed('/api/supplier/marketing/research/publiek', {}, club)).klanten, 0, 'een los kaartje heeft geen klant');
});

test('5. is er niemand aangemeld, dan zegt het scherm dat gewoon', async () => {
  for (const l of [anna, ...lezers]) await zet(l, false);
  assert.equal((await goed('/api/supplier/marketing/draaiboek', { draaiboek: 'nurture' }, manager)).tekst, TEL, 'vandaag staat er nog de stand van gisteren');
  await morgen();
  const NIEMAND = 'Er was gisteren nog niemand aangemeld voor post van uw zaak.';
  const t = await goed('/api/supplier/marketing/draaiboek', { draaiboek: 'nurture' }, manager);
  assert.deepEqual([t.aantal, t.aangemeld, t.tekst], [null, 0, NIEMAND]);
  const s = await goed('/api/supplier/marketing/draaiboek/start', { draaiboek: 'nurture', onderwerp: 'Leeg', kern: 'Leeg.' }, manager);
  assert.equal(s.tekst, NIEMAND);
});
