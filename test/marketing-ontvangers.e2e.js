/* De zaak ziet op haar schermen een aantal, nooit wie haar post kreeg
   (MARKETING.md par. 3.2; de regel staat in server/kern/rtmail-massa.js, de
   routes in test/marketing-ontvangers-routes.test.js). Twee schermen, in een
   echte browser tegen een echte server:
     - RTMAIL van de zaak: de verzonden map en het geopende bericht;
     - PR Plus: de nieuwsbriefkaart (public/apps/leverancier-pr.js), los gebonden
       zoals leverancier.js dat doet. Daar ook: een post die de PR-klok tegenhield
       kan opnieuw, zonder dat de tekst kwijtraakt, en komt nooit op twee plekken.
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
  const env = { NODE_ENV: 'test', RTG_DEMO: '1', RTG_AI_UIT: '1', SMTP_URL: '', RTG_DATA_DIR: dataDir, RTG_STORE: 'json' };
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
  } finally { await ctx.close(); }
});

/* De PR-kamer los op een pagina, met een api die weigert zoals die van leverancier.js. */
const kamer = (page) => page.evaluate((token) => new Promise((ok, nee) => {
  const s = document.createElement('script');
  s.src = '/apps/leverancier-pr.js'; s.onerror = nee;
  s.onload = () => {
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
  };
  document.head.appendChild(s);
}), manager);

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
  } finally { await ctx.close(); }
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
  } finally { await ctx.close(); }
});

/* DE KLOK VAN DE MANAGER, NIET DIE VAN DE SERVER. Lima loopt met geen enkele server in huis
   gelijk en kent geen zomertijd: tien uur daar is altijd drie uur 's middags UTC. */
test('PR Plus: wie tien uur kiest krijgt tien uur, waar de server ook staat', { skip }, async () => {
  const { ctx, page, fouten } = await open('/apps/leverancier-rtmail.html', { timezoneId: 'America/Lima' });
  try {
    await kamer(page);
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
  } finally { await ctx.close(); }
});
