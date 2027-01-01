/* De zaak ziet op haar schermen een aantal, nooit wie haar post kreeg
   (MARKETING.md par. 3.2; de regel staat in server/kern/rtmail-massa.js, de
   routes in test/marketing-ontvangers-routes.test.js). Twee schermen, in een
   echte browser tegen een echte server:
     - RTMAIL van de zaak: de verzonden map en het geopende bericht;
     - PR Plus: de nieuwsbriefkaart (public/apps/leverancier-pr.js), los gebonden
       zoals leverancier.js dat doet. Daar ook de campagneplanner
       (leverancier-pr-planner.js): een post die de PR-klok tegenhield kan opnieuw,
       zonder dat de tekst kwijtraakt, en komt nooit op twee plekken; dezelfde kaart
       in de echte kantoorkamer op een telefoon.
   Draai: node --test test/marketing-ontvangers.e2e.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, stopNet, letOpFouten, laadPlaywright, browserOpties, geenBrowser, maakBetaaldRtgTestaccount } = require('./helper');
const { dagenLater } = require('./lib/zaakdagen');

const pw = laadPlaywright();
const skip = geenBrowser(pw);
let srv, browser, dataDir, manager, lid;

async function post(pad, body, token) {
  const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify(body || {}) });
  const uit = await r.json();
  assert.equal(r.status, 200, pad + ' ' + JSON.stringify(uit).slice(0, 200));
  return uit;
}

test.before(async () => {
  if (skip) return;
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-ontvangers-scherm-'));
  // de klok staat stil: alleen het overzicht plaatst of houdt tegen, dus nooit ertussendoor
  const env = { NODE_ENV: 'test', RTG_DEMO: '1', RTG_AI_UIT: '1', SMTP_URL: '', RTG_DATA_DIR: dataDir, RTG_STORE: 'json', RTG_PRKLOK_MS: '3600000' };
  srv = await startServer({ env });
  browser = await pw.chromium.launch(browserOpties(pw));
  const r = await post('/api/auth/register', { name: 'Scherm Ontvanger', email: 'schermontvanger@example.test', phone: '0612345799',
    password: 'geheim12345', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
  maakBetaaldRtgTestaccount(dataDir, 'schermontvanger@example.test');
  lid = { token: r.token, naam: (await post('/api/member/rtmail/adres', {}, r.token)).adres.split('@')[0] };
  await post('/api/member/zaakpost/zet', { zaak: 'KIKUNOI', aan: true }, lid.token);
  await stopNet(srv.child); // hij meldde zich gisteren aan: een scherm van de zaak toont de stand van gisteren
  dagenLater(dataDir);
  srv = await startServer({ env });
  lid.token = (await post('/api/auth/login', { login: 'schermontvanger@example.test', password: 'geheim12345', pasApp: 'rtg' })).token;
  const man = (await post('/api/supplier/roster', { code: 'KIKUNOI' })).staff.find((s) => s.role === 'manager');
  manager = (await post('/api/supplier/login', { code: 'KIKUNOI', staffId: man.id, pin: '1234' })).token;
  await post('/api/supplier/marketing/dossier/zet', { versie: 0, voice: { aanspreekvorm: 'u' }, uitgangen: ['rtmail'] }, manager);
  const s = await post('/api/supplier/marketing/draaiboek/start', { draaiboek: 'nurture', onderwerp: 'Winterkaart', kern: 'De kaart staat klaar.' }, manager);
  await post('/api/supplier/marketing/balie/beslis', { id: s.voorstel.id, actie: 'goedkeuren' }, manager);
});
test.after(async () => {
  try { if (browser) await browser.close(); }
  finally { if (srv) await stop(srv.child); if (dataDir) fs.rmSync(dataDir, { recursive: true, force: true }); }
});

// Een omgeleid verzoek kan bij het sluiten nog onderweg zijn. Zonder dit valt zijn afgebroken antwoord buiten de toets.
async function dicht(ctx) {
  for (const page of ctx.pages()) await page.unrouteAll({ behavior: 'ignoreErrors' });
  await ctx.close();
}

async function open(pad, meer) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce', ...meer });
  await ctx.addInitScript((t) => { localStorage.setItem('rtg_sup_token', t); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, manager);
  const page = await ctx.newPage(), fouten = letOpFouten(page, []);
  await page.goto(srv.base + pad, { waitUntil: 'domcontentloaded' });
  return { ctx, page, fouten };
}

test('RTMAIL van de zaak: verzonden toont een mailing met een aantal en zonder ontvanger', { skip }, async () => {
  const { ctx, page, fouten } = await open('/apps/leverancier-rtmail.html');
  try {
    await page.click('#tabUit');
    const rij = page.locator('#main .rij', { hasText: 'Winterkaart' });
    await rij.waitFor();
    assert.equal(await rij.count(), 1);
    assert.match(await rij.innerText(), /POST[\s\S]*Aan minder dan 5 aangemelde klanten/);
    await rij.click();
    await page.waitForSelector('#main .kaart .meta');
    assert.match(await page.locator('#main .kaart .meta').first().innerText(), /^Aan minder dan 5 aangemelde klanten/);
    const alles = (await page.locator('#main').innerText()).toLowerCase();
    /* Een bericht draagt het adres zonder streepjes, het lid ziet het met; vergelijk ze plat. */
    const plat = (x) => String(x).toLowerCase().replace(/[.-]/g, '');
    assert.equal(plat(JSON.stringify(await post('/api/member/rtmail/inbox', {}, lid.token))).includes(plat(lid.naam)), true,
      'meetlat: in zijn eigen exemplaar vindt deze regel hem wel');
    assert.equal(plat(alles).includes(plat(lid.naam)), false, 'het lid staat nergens');
    assert.equal(/\bnull\b|undefined/.test(alles), false, 'geen kale null op het scherm');
    assert.deepEqual(fouten, []);
  } finally { await dicht(ctx); }
});

/* De PR-kamer los op een pagina, met een api die weigert zoals die van leverancier.js. */
const kamer = (page) => page.evaluate((token) => new Promise((ok, nee) => {
  const laad = (src, dan) => { const s = document.createElement('script'); s.src = src; s.onerror = nee; s.onload = dan; document.head.appendChild(s); };
  laad('/apps/leverancier-pr-planner.js', () => laad('/apps/leverancier-pr.js', () => {
    const el = document.createElement('div');
    el.innerHTML = '<div id="prPlusWortel"></div>';
    document.body.appendChild(el);
    window.MELDINGEN = [];
    RTGZaakPR.bind(el, { T: (k, d) => d, S: {}, lang: 'nl', mktData: null, fotos: [], toast: (t) => window.MELDINGEN.push(t),
      esc: (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => '&#' + c.charCodeAt(0) + ';'),
      api: async (p, b) => {
        const r = await fetch('/api' + p, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify(b || {}) });
        const d = await r.json();
        if (!r.ok) throw new Error(d.error);
        return d;
      } });
    ok();
  }));
}), manager);
const rijVan = (page, t) => page.locator('#prPlusWortel .st-row:has([data-prweg])', { hasText: t }); // niet de regel bij het formulier
const planning = async () => (await post('/api/supplier/pr/overzicht', {}, manager)).campagnes.map((c) => c.status + ' ' + c.tekst);

/* Een post die op zijn moment niet mocht: hij was aan de beurt terwijl de Salon-schakelaar uit stond. */
async function tegengehouden(...teksten) {
  for (const tekst of teksten) await post('/api/supplier/pr/plan', { tekst, publiceerOp: new Date(Date.now() - 20000).toISOString() }, manager);
  await post('/api/supplier/zaak/functie', { id: 'salon', aan: false }, manager);
  const nu = await planning();
  await post('/api/supplier/zaak/functie', { id: 'salon', aan: true }, manager);
  for (const tekst of teksten) assert.ok(nu.includes('tegengehouden ' + tekst), JSON.stringify(nu));
}
const straks = (dagen) => new Date(Date.now() + dagen * 86400000).toISOString().slice(0, 11) + '12:00';

/* De echte kantoorkamer, met de stroom die haar ververst. */
async function kantoor(width) {
  const s = await open('/apps/leverancier.html', { viewport: { width, height: 800 },
    storageState: { cookies: [], origins: [{ origin: srv.base, localStorage: [{ name: 'rtg_sup_station', value: 'kantoor' }, { name: 'rtg_lang', value: 'nl' }] }] } });
  await s.page.waitForSelector('[data-ksec="marketing"]', { state: 'visible', timeout: 60000 });
  await s.page.click('[data-ksec="marketing"]');
  await s.page.waitForSelector('#prPlanGo', { timeout: 60000 });
  await s.page.waitForSelector('#mkBio'); // de cijfers van De Salon staan er: de kamer is klaar met opbouwen
  return s;
}

/* VERVERSEN MAAKT GEEN VELD LEEG. De app bouwt de kamer opnieuw op bij alles wat er in de zaak
   gebeurt: een teambericht, een collega die iets plant, een foto erbij. Wie aan een brief
   schreef, was hem dan kwijt. De lijsten gaan wel mee. */
test('PR Plus: wat u typt blijft staan als er in de zaak iets gebeurt, en de lijst gaat wel mee', { skip }, async () => {
  const { ctx, page, fouten } = await kantoor(390);
  try {
    const typ = async (velden) => { for (const [id, t] of Object.entries(velden)) await page.fill('#' + id, t); };
    const staat = (...ids) => page.evaluate((x) => x.map((id) => document.getElementById(id).value), ids);
    const collega = async (tekst) => (await post('/api/supplier/pr/plan', { tekst, publiceerOp: new Date(Date.now() + 9 * 86400000).toISOString() }, manager)).campagne;
    await typ({ kSpText: 'Vanavond live muziek.', prNbOnd: 'Nieuws van het huis', prTitel: 'Lunch', prTekst: 'Een post die nog niet af is.', prNbTekst: 'Een brief waar ik al een kwartier aan schrijf.' });
    await page.selectOption('#prSoort', 'deal');

    // een collega plant iets: de lijst toont het, en u typt gewoon door waar u was
    await page.evaluate(() => { const f = document.getElementById('prNbTekst'); f.focus(); f.setSelectionRange(9, 9); });
    const vanCollega = await collega('Post van een collega.');
    await rijVan(page, 'Post van een collega.').waitFor();
    await page.keyboard.type('lange ');
    assert.deepEqual(await staat('kSpText', 'prNbOnd', 'prNbTekst', 'prSoort', 'prTitel', 'prTekst'),
      ['Vanavond live muziek.', 'Nieuws van het huis', 'Een brieflange  waar ik al een kwartier aan schrijf.', 'deal', 'Lunch', 'Een post die nog niet af is.']);
    // en haalt de collega hem weer weg, dan blijft hij hier niet staan met "gaat live"
    await post('/api/supplier/pr/plan/weg', { id: vanCollega.id }, manager);
    await rijVan(page, 'Post van een collega.').waitFor({ state: 'detached' });

    // een foto erbij: dan wordt de hele kamer opnieuw opgebouwd, en ook dan
    await post('/api/supplier/photo/add', { image: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' }, manager);
    await page.waitForSelector('[data-kphd]');
    await page.keyboard.type('hele ');
    assert.deepEqual(await staat('prNbTekst', 'prSoort', 'prTekst'), ['Een brieflange hele  waar ik al een kwartier aan schrijf.', 'deal', 'Een post die nog niet af is.']);

    // zelf inplannen: dat formulier wordt leeg, de brief niet
    await page.fill('#prOp', straks(6));
    await page.click('#prPlanGo');
    await rijVan(page, 'Een post die nog niet af is.').waitFor();
    assert.deepEqual(await staat('prSoort', 'prTitel', 'prTekst', 'prOp', 'prNbOnd'), ['post', '', '', '', 'Nieuws van het huis']);

    // een collega verstuurt de brief van deze week: wat u schreef blijft staan, en de kamer zegt waarom het nu niet kan
    await page.route('**/api/supplier/pr/overzicht', async (route) => {
      const echt = await route.fetch(), d = await echt.json();
      await route.fulfill({ response: echt, json: { ...d, nieuwsbrief: { ...d.nieuwsbrief, magWeer: false } } });
    });
    // bleef de planning gelijk, dan staat ook de vraag van "Haal weg" er nog, met de focus op haar knop
    await rijVan(page, 'Een post die nog niet af is.').getByRole('button', { name: 'Haal weg' }).click();
    await page.evaluate(() => RTGZaakPR.ververs());
    await page.getByText('De volgende brief kan 7 dagen na de vorige.').waitFor();
    assert.equal(await page.evaluate(() => document.activeElement.innerText), 'Laat staan');
    await page.keyboard.press('Enter');
    await collega('Nog een post van een collega.');
    await rijVan(page, 'Nog een post van een collega.').waitFor();
    assert.equal(await page.locator('#prNbTekst').isVisible(), true);
    assert.deepEqual(await staat('prNbOnd'), ['Nieuws van het huis']);
    assert.deepEqual(fouten, []);
  } finally {
    await dicht(ctx);
    for (const c of (await post('/api/supplier/pr/overzicht', {}, manager)).campagnes) if (c.status === 'gepland') await post('/api/supplier/pr/plan/weg', { id: c.id }, manager);
    await post('/api/supplier/photo/remove', { index: 0 }, manager);
  }
});

test('PR Plus: de nieuwsbriefkaart telt in woorden, voor en na het versturen', { skip }, async () => {
  const { ctx, page, fouten } = await open('/apps/leverancier-rtmail.html');
  try {
    await kamer(page);
    await page.waitForSelector('#prNbGo');
    const kaart = page.locator('#prPlusWortel .tkc', { hasText: 'Nieuwsbrief' });
    assert.match(await kaart.innerText(), /minder dan 5 aangemeld \(stand van gisteren\)/);
    assert.equal(await page.locator('#prNbGo').innerText(), 'Verstuur aan aangemelde leden');
    await page.fill('#prNbOnd', 'Lente');
    await page.fill('#prNbTekst', 'De lentekaart komt eraan.');
    await page.click('#prNbGo');
    await page.waitForFunction(() => /minder dan 5 keer bezorgd/.test(document.querySelector('#prPlusWortel').innerText));
    assert.deepEqual(await page.evaluate(() => window.MELDINGEN), ['Verstuurd aan minder dan 5 aangemelde leden.']);
    assert.equal(/\bnull\b|undefined/.test(await kaart.innerText()), false);
    assert.deepEqual(fouten, []);
  } finally { await dicht(ctx); }
});

test('PR Plus: een tegengehouden post kan opnieuw; die van de balie gaat daar terug', { skip }, async () => {
  const schakel = (aan) => post('/api/supplier/zaak/functie', { id: 'salon', aan }, manager);
  await post('/api/supplier/pr/plan', { soort: 'deal', titel: 'Lunch voor leden', tekst: 'Drie gangen op vrijdag.', publiceerOp: new Date(Date.now() + 1200).toISOString() }, manager);
  await schakel(false);
  await new Promise((r) => setTimeout(r, 1400));
  const { ctx, page, fouten } = await open('/apps/leverancier-rtmail.html');
  try {
    // een post van de balie kan pas over een minuut op de klok; de regel zelf staat in prplus-klok.test.js
    await page.route('**/api/supplier/pr/overzicht', async (route) => {
      const echt = await route.fetch(), d = await echt.json();
      await route.fulfill({ response: echt, json: { ...d, campagnes: [...d.campagnes, { id: 'b1', balie: 'v1', soort: 'post', tekst: 'Een post van de balie.', status: 'tegengehouden', reden: 'De Salon staat uit.' }] } });
    });
    await kamer(page);
    const rij = (t) => page.locator('#prPlusWortel .st-row', { hasText: t });
    await rij('Een post van de balie.').waitFor();
    assert.match(await rij('Een post van de balie.').innerText(), /niet geplaatst: [\s\S]*neem hem terug op de marketingbalie/);
    assert.equal(await rij('Een post van de balie.').locator('[data-prweer]').count(), 0, 'geen tweede plek voor dezelfde post');

    await rij('Drie gangen op vrijdag.').getByRole('button', { name: 'Plan opnieuw' }).click();
    assert.deepEqual(await page.evaluate(() => ['prSoort', 'prTitel', 'prTekst', 'prOp'].map((i) => document.getElementById(i).value)),
      ['deal', 'Lunch voor leden', 'Drie gangen op vrijdag.', '']);
    const morgen = new Date(Date.now() + 86400000).toISOString().slice(0, 11) + '12:00';
    await page.fill('#prOp', morgen);
    await page.click('#prPlanGo');
    await page.waitForFunction(() => window.MELDINGEN.length === 1);
    assert.equal(await rij('Drie gangen op vrijdag.').locator('[data-prweer]').count(), 1, 'de Salon staat uit: niet ingepland, en de oude regel staat er nog');

    await schakel(true);
    await page.click('#prPlanGo');
    await page.waitForFunction(() => !document.querySelector('[data-prweer]') && /Lunch voor leden[\s\S]*gaat live/.test(document.querySelector('#prPlusWortel').innerText));
    const over = (await post('/api/supplier/pr/overzicht', {}, manager)).campagnes.filter((c) => c.soort === 'deal');
    assert.deepEqual(over.map((c) => [c.titel, c.tekst, c.status]), [['Lunch voor leden', 'Drie gangen op vrijdag.', 'gepland']]);
    assert.deepEqual(fouten.filter((f) => !/40[39]/.test(f)), []);
  } finally { await dicht(ctx); }
});

/* DE KLOK VAN DE MANAGER, NIET DIE VAN DE SERVER. Lima loopt met geen enkele server in huis
   gelijk en kent geen zomertijd: tien uur daar is altijd drie uur 's middags UTC. */
test('PR Plus: wie tien uur kiest krijgt tien uur, waar de server ook staat', { skip }, async () => {
  const { ctx, page, fouten } = await open('/apps/leverancier-rtmail.html', { timezoneId: 'America/Lima' });
  try {
    // 15 juni van dit jaar en van het volgende; het moment zelf doet er hier niet toe
    const jaar = Number(new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: 'America/Lima' }).format(new Date()));   // het jaar van de manager
    await page.route('**/api/supplier/pr/overzicht', async (route) => {
      const echt = await route.fetch(), d = await echt.json();
      const feest = (j) => ({ id: 'feest' + j, soort: 'post', tekst: 'Zomerfeest ' + (j - jaar), status: 'gepland', publiceerOp: j + '-06-15T15:00:00.000Z' });
      await route.fulfill({ response: echt, json: { ...d, campagnes: [...d.campagnes, feest(jaar), feest(jaar + 1)] } });
    });
    await kamer(page);
    await rijVan(page, 'Zomerfeest 0').waitFor();
    assert.match(await rijVan(page, 'Zomerfeest 0').innerText(), /gaat live 15 jun, 10:00/);
    assert.match(await rijVan(page, 'Zomerfeest 1').innerText(), new RegExp('gaat live 15 jun ' + (jaar + 1) + ', 10:00'), 'een ander jaar staat erbij');
    await page.waitForSelector('#prPlanGo');
    const dag = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
    await page.fill('#prTekst', 'Om tien uur gaan de luiken open.');
    await page.fill('#prOp', dag + 'T10:00');
    await page.click('#prPlanGo');
    const rij = page.locator('#prPlusWortel .st-row', { hasText: 'Om tien uur gaan de luiken open.' });
    await rij.waitFor();
    assert.match(await rij.innerText(), /gaat live[\s\S]*10:00/);
    const c = (await post('/api/supplier/pr/overzicht', {}, manager)).campagnes.find((x) => x.tekst === 'Om tien uur gaan de luiken open.');
    assert.equal(c.publiceerOp, dag + 'T15:00:00.000Z');
    await post('/api/supplier/pr/plan/weg', { id: c.id }, manager);
    assert.deepEqual(fouten, []);
  } finally { await dicht(ctx); }
});

/* DE OUDE POST GAAT ALLEEN WEG ALS HET FORMULIER ZEGT DAT U HEM VERVANGT. Het scherm onthield
   "Opnieuw" ook nog als het formulier intussen leeg was: wie dan iets anders inplande, was de
   oude post met tekst en al kwijt. */
test('PR Plus: een tegengehouden post verdwijnt alleen als het formulier zegt dat u hem vervangt', { skip }, async () => {
  await tegengehouden('Post A die niet kwijt mag.', 'Post C mag weg.');
  const { ctx, page, fouten } = await open('/apps/leverancier-rtmail.html');
  try {
    await kamer(page);
    const versie = page.locator('#prVervangt'), opnieuw = rijVan(page, 'Post A die niet kwijt mag.').getByRole('button', { name: 'Plan opnieuw' });
    const planIn = async (tekst, dagen) => {
      if (tekst) await page.fill('#prTekst', tekst);
      await page.fill('#prOp', straks(dagen));
      await page.evaluate(() => { window.MELDINGEN.length = 0; });
      await page.click('#prPlanGo');
      await page.waitForFunction(() => window.MELDINGEN.length && !document.getElementById('prTekst').value);
    };

    // 1. er wordt iets anders weggehaald: het formulier blijft staan en zegt nog steeds wat het vervangt
    await opnieuw.click();
    assert.match(await versie.innerText(), /^Dit is de nieuwe versie van .Post A die niet kwijt mag.\. Plant u hem in, dan gaat de oude uit de lijst\./);
    await rijVan(page, 'Post C mag weg.').getByRole('button', { name: 'Haal weg' }).click();
    await page.getByRole('button', { name: 'Ja, haal weg' }).click();
    await rijVan(page, 'Post C mag weg.').waitFor({ state: 'detached' });
    assert.deepEqual([await page.inputValue('#prTekst'), /nieuwe versie van .Post A/.test(await versie.innerText())], ['Post A die niet kwijt mag.', true]);
    await page.getByRole('button', { name: 'Laat de oude staan' }).click();
    await planIn('Heel andere post B.', 2);
    assert.deepEqual((await planning()).filter((t) => /Post [AC]|post B/.test(t)).sort(), ['gepland Heel andere post B.', 'tegengehouden Post A die niet kwijt mag.']);

    // 2. losgelaten: de tekst blijft in het formulier staan, en de oude in de lijst
    await opnieuw.click();
    await page.getByRole('button', { name: 'Laat de oude staan' }).click();
    assert.deepEqual([await page.inputValue('#prTekst'), await versie.innerText()], ['Post A die niet kwijt mag.', '']);
    await planIn('Post A, maar dan voor de lunch.', 3);
    assert.ok((await planning()).includes('tegengehouden Post A die niet kwijt mag.'));

    // 3. en vervangen: dan gaat de oude weg, en dat wordt gezegd
    await opnieuw.click();
    await planIn('Post A, met de tekst van nu.', 4);
    await opnieuw.waitFor({ state: 'detached' });
    await page.waitForFunction(() => window.MELDINGEN.length === 2);
    assert.equal(await page.evaluate(() => window.MELDINGEN[1]), 'Ingepland; de oude versie is uit de lijst.');
    assert.deepEqual((await planning()).filter((t) => /Post A/.test(t)).sort(), ['gepland Post A, maar dan voor de lunch.', 'gepland Post A, met de tekst van nu.']);
    assert.deepEqual([await page.inputValue('#prTekst'), await versie.innerText()], ['', ''], 'een verstuurd formulier is leeg en vervangt niets');

    // 4. haalt een collega de oude intussen weg, dan valt er niets meer te vervangen; uw tekst blijft
    await tegengehouden('Post D van vorige week.');
    await page.evaluate(() => RTGZaakPR.ververs());
    await rijVan(page, 'Post D van vorige week.').getByRole('button', { name: 'Plan opnieuw' }).click();
    const d = (await post('/api/supplier/pr/overzicht', {}, manager)).campagnes.find((c) => c.tekst === 'Post D van vorige week.');
    await post('/api/supplier/pr/plan/weg', { id: d.id }, manager);
    await page.evaluate(() => RTGZaakPR.ververs());
    await rijVan(page, 'Post D van vorige week.').waitFor({ state: 'detached' });
    assert.deepEqual([await page.inputValue('#prTekst'), await versie.innerText()], ['Post D van vorige week.', '']);
    assert.deepEqual(fouten, []);
  } finally { await dicht(ctx); }
});

/* EEN KNOP DOET EEN DING TEGELIJK. Het verzoek wordt hier vastgehouden, zodat de tweede klik
   er echt tijdens valt. */
test('PR Plus: twee keer op Plan in is een verzoek, en na een weigering kan het meteen weer', { skip }, async () => {
  const { ctx, page, fouten } = await open('/apps/leverancier-rtmail.html');
  try {
    let door, verzoeken = 0;
    const vast = new Promise((ok) => { door = ok; });
    await page.route('**/api/supplier/pr/plan', async (route) => { verzoeken++; await vast; await route.continue(); });
    await kamer(page);
    await page.fill('#prTekst', 'Twee keer gedrukt, een keer gepland.');
    await page.fill('#prOp', straks(5));
    await page.locator('#prPlanGo').dblclick();
    assert.equal(await page.isDisabled('#prPlanGo'), true, 'tijdens het verzoek staat de knop uit');
    door();
    await rijVan(page, 'Twee keer gedrukt, een keer gepland.').waitFor();
    assert.equal(verzoeken, 1);
    assert.deepEqual((await planning()).filter((t) => /Twee keer gedrukt/.test(t)), ['gepland Twee keer gedrukt, een keer gepland.']);

    // nog eens hetzelfde: het scherm zegt dat hij er al stond
    await page.fill('#prTekst', 'Twee keer gedrukt, een keer gepland.');
    await page.fill('#prOp', straks(5));
    await page.click('#prPlanGo');
    await page.waitForFunction(() => window.MELDINGEN.length === 2);
    assert.equal(await page.evaluate(() => window.MELDINGEN[1]), 'Deze post stond al op de planning voor dit moment.');
    // de knop blijft uit tot de lijst is bijgewerkt; eerder heeft hij geen focus en doet Enter niets
    await page.waitForFunction(() => !document.getElementById('prTekst').value && !document.getElementById('prPlanGo').disabled);

    // geweigerd: de tekst staat er nog, en de knop doet het weer, ook met het toetsenbord
    await page.fill('#prTekst', 'Gisteren al voorbij.');
    await page.fill('#prOp', straks(-1));
    await page.focus('#prPlanGo');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.MELDINGEN.length === 3 && document.activeElement.id === 'prPlanGo' && !document.activeElement.disabled);
    assert.equal(await page.evaluate(() => window.MELDINGEN[2]), 'Kies een moment in de toekomst.');
    assert.equal(await page.inputValue('#prTekst'), 'Gisteren al voorbij.');

    // wie onder het versturen naar een andere kamer gaat, hoort het nog wel
    await page.fill('#prTekst', 'Gepland terwijl ik al ergens anders was.');
    await page.fill('#prOp', straks(5));
    await page.evaluate(() => { document.getElementById('prPlanGo').click(); document.getElementById('prPlusWortel').remove(); });
    await page.waitForFunction(() => window.MELDINGEN.length === 4);
    assert.equal(await page.evaluate(() => window.MELDINGEN[3]), 'Ingepland; RTG publiceert vanzelf.');
    assert.deepEqual(fouten.filter((f) => !/400/.test(f)), []);
  } finally { await dicht(ctx); }
});

/* EEN WEIGERING ZEGT DAT HET INTUSSEN ANDERS IS: een collega was eerder, of de klok
   (test/prplus.test.js). Dan hoort de lijst mee te gaan; er stond nog "gaat live" bij een post
   die al weg was. Deze kamer staat los en hoort het dus niet van de stroom. */
test('PR Plus: was een ander eerder, dan zegt de kamer dat en klopt haar lijst weer', { skip }, async () => {
  const over9 = new Date(Date.now() + 9 * 86400000).toISOString(), c = (await post('/api/supplier/pr/plan', { tekst: 'Deze haalt een collega weg.', publiceerOp: over9 }, manager)).campagne;
  await post('/api/supplier/pr/plan', { tekst: 'En deze blijft.', publiceerOp: over9 }, manager);
  const { ctx, page, fouten } = await open('/apps/leverancier-rtmail.html');
  try {
    await kamer(page);
    const rij = rijVan(page, 'Deze haalt een collega weg.');
    await rij.getByRole('button', { name: 'Haal weg' }).click();
    await post('/api/supplier/pr/plan/weg', { id: c.id }, manager);
    await page.getByRole('button', { name: 'Ja, haal weg' }).click();
    await rij.waitFor({ state: 'detached' });
    assert.deepEqual(await page.evaluate(() => window.MELDINGEN), ['Geplande campagne niet gevonden.']);

    /* en kwam er geen antwoord, dan staat dat er een keer, niet als "Failed to fetch"; uw tekst en de lijst blijven */
    const rijen = await page.locator('#prPlusWortel .st-row').count();
    await page.route('**/api/supplier/pr/**', (r) => r.abort('connectionreset'));
    await page.fill('#prTekst', 'Een post zonder verbinding.');
    await page.fill('#prOp', straks(5));
    await page.click('#prPlanGo');
    await page.waitForFunction(() => window.MELDINGEN.length > 1 && !document.getElementById('prPlanGo').disabled);
    assert.deepEqual(await page.evaluate(() => window.MELDINGEN.slice(1)),
      ['Er kwam geen antwoord van RTG. Controleer uw verbinding en kijk of het toch gelukt is voordat u het opnieuw doet.']);
    assert.deepEqual([await page.inputValue('#prTekst'), await page.locator('#prPlusWortel .st-row').count()], ['Een post zonder verbinding.', rijen]);
    // de vraag staat er nog, met de focus op dezelfde knop: nog een keer drukken is genoeg
    await rijVan(page, 'En deze blijft.').getByRole('button', { name: 'Haal weg' }).click();
    await page.getByRole('button', { name: 'Ja, haal weg' }).click();
    await page.waitForFunction(() => window.MELDINGEN.length > 2 && document.activeElement.innerText === 'Ja, haal weg' && !document.activeElement.disabled);
    await page.evaluate(() => { document.getElementById('prPlusWortel').remove(); const n = document.createElement('div'); n.innerHTML = '<div id="prPlusWortel"></div>'; document.body.append(n); RTGZaakPR.bind(n); });
    await page.waitForFunction(() => /Er kwam geen antwoord van RTG\. Controleer uw verbinding\.$/.test(document.getElementById('prPlusWortel').innerText));
    assert.deepEqual(fouten.filter((f) => !/404|ERR_CONNECTION_RESET/.test(f)), []);
  } finally { await dicht(ctx); }
});

/* DE ECHTE KANTOORKAMER OP EEN TELEFOON, met de stijl van dat scherm zelf. */
test('PR Plus op 360 breed: elke knop past, en weghalen vraagt het een keer na', { skip }, async () => {
  /* een webadres is een woord van de halve bladzijde breed; het staat hier op elke plek waar een post kan staan */
  const adres = 'Reserveer op https://www.voorbeeldhuis.nl/reserveren/oudjaarsavond-op-het-terras';
  for (const dagen of [-20 / 86400, 9]) { await post('/api/supplier/pr/plan', { tekst: adres, publiceerOp: new Date(Date.now() + dagen * 86400000).toISOString() }, manager); await planning(); }
  await tegengehouden('Een post die op zijn moment niet mocht en een lange regel tekst heeft.', adres);
  const { ctx, page, fouten } = await open('/apps/leverancier.html', { viewport: { width: 360, height: 800 },
    storageState: { cookies: [], origins: [{ origin: srv.base, localStorage: [{ name: 'rtg_sup_station', value: 'kantoor' }, { name: 'rtg_lang', value: 'nl' }] }] } });
  try {
    await page.waitForSelector('[data-ksec="marketing"]', { state: 'visible', timeout: 60000 });
    await page.click('[data-ksec="marketing"]');
    const rij = rijVan(page, 'Een post die op zijn moment niet mocht'), weg = rij.getByRole('button', { name: 'Haal weg' });
    await rij.waitFor({ timeout: 60000 });
    const maten = (wortel) => page.evaluate((sel) => {
      const kaart = document.querySelector('#prPlusWortel .tkc').getBoundingClientRect();
      const k = [...document.querySelectorAll(sel)].filter((b) => b.offsetParent);
      return { knoppen: k.length, teSmal: k.filter((b) => b.scrollWidth > b.clientWidth).map((b) => b.innerText),
        buiten: k.filter((b) => b.getBoundingClientRect().right > kaart.right).map((b) => b.innerText),
        overElkaar: k.some((a) => k.some((b) => a !== b && a.getBoundingClientRect().left < b.getBoundingClientRect().right && b.getBoundingClientRect().left < a.getBoundingClientRect().right &&
          a.getBoundingClientRect().top < b.getBoundingClientRect().bottom && b.getBoundingClientRect().top < a.getBoundingClientRect().bottom)) };
    }, wortel);
    const heel = { teSmal: [], buiten: [], overElkaar: false };
    /* en wat er in een rij staat, loopt de kaart niet uit */
    const eruit = () => page.evaluate(() => [...document.querySelectorAll('#prPlusWortel .st-row > *')].filter((e) => e.offsetParent && e.getBoundingClientRect().right > e.closest('.tkc').getBoundingClientRect().right).map((e) => e.innerText));
    const metAdres = await page.locator('#prPlusWortel .st-row', { hasText: 'Reserveer op' }).count();
    assert.equal(metAdres, 4, 'meetlat: gepland, niet geplaatst, geplaatst en bij het bereik');
    assert.deepEqual(await eruit(), []);
    const eerst = await maten('#prPlusWortel .tkc:first-child button');
    assert.ok(eerst.knoppen >= 3, 'meetlat: Opnieuw, weg en Plan in');
    assert.deepEqual({ ...eerst, knoppen: 0 }, { ...heel, knoppen: 0 });

    await weg.click();
    const vraag = page.locator('#prPlusWortel', { hasText: 'Weghalen? De tekst komt niet terug.' });
    await vraag.waitFor();
    assert.deepEqual({ ...(await maten('#prPlusWortel .tkc:first-child button')), knoppen: 0 }, { ...heel, knoppen: 0 }, 'ook met de vraag open');
    assert.equal(await page.evaluate(() => document.activeElement.innerText), 'Laat staan', 'Enter doet hier het veilige');
    await page.keyboard.press('Enter');
    assert.equal(await page.getByRole('button', { name: 'Ja, haal weg' }).count(), 0);
    assert.equal(await weg.evaluate((b) => b === document.activeElement), true, 'terug op de knop waar u was');
    assert.ok((await planning()).some((t) => /^tegengehouden Een post die op zijn moment/.test(t)), 'er is nog niets weg');

    await rij.getByRole('button', { name: 'Plan opnieuw' }).click();
    assert.match(await page.locator('#prVervangt').innerText(), /nieuwe versie van/);
    assert.deepEqual({ ...(await maten('#prPlusWortel .tkc:first-child button')), knoppen: 0 }, { ...heel, knoppen: 0 });

    await rijVan(page, 'Reserveer op').getByRole('button', { name: 'Plan opnieuw' }).click();
    assert.match(await page.locator('#prVervangt').innerText(), /nieuwe versie van .Reserveer op/);
    assert.deepEqual(await eruit(), [], 'ook niet in de zin bij het formulier');

    await weg.click();
    await page.getByRole('button', { name: 'Ja, haal weg' }).click();
    await rij.waitFor({ state: 'detached' });
    assert.equal((await planning()).some((t) => /Een post die op zijn moment/.test(t)), false);
    assert.deepEqual(fouten, []);
  } finally { await dicht(ctx); }
});
