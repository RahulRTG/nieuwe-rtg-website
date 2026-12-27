/* De Edge als tweede scherm (EDGE.md par. 15), op /ds/edge-voorbeeld.html.

   Wat deze toets eist, in een echte browser:
   1. drie standen op een Edge: dicht (alleen de lippen), balk en open, met de
      lippen als trap en Escape als weg terug;
   2. het paneel volgt de SCROLL: een ander deel in beeld geeft een andere
      titel, een andere hoofdactie en een andere "nog nodig";
   3. de Edge voert niets zelf uit: de hoofdactie in het paneel en de slimme
      knop boven de balk klikken de knop van het scherm aan, en de status komt van
      het scherm terug;
   4. vegen: de drie pagina's staan naast elkaar, de tab volgt de pagina, en
      "Hele app" opent een functie in een ingebed kader terwijl het grote
      scherm blijft staan;
   5. de drie weergaven verzetten de grond werkelijk en blijven bewaard. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper');

const pw = laadPlaywright(), skip = geenBrowser(pw);
const ROUTE = '/ds/edge-voorbeeld.html';
let srv, browser;

test.before(async () => {
  if (skip) return;
  srv = await startServer({ env: { SMTP_URL: '', RTG_AI_UIT: '1' } });
  browser = await pw.chromium.launch(browserOpties(pw));
});
test.after(async () => { if (browser) await browser.close(); if (srv) await stop(srv.child); });

const stand = (page) => page.getAttribute('.ds-edge', 'data-ds-edge-stand');
async function open() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  const fouten = letOpFouten(page, []);
  await page.goto(srv.base + ROUTE, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.ds-edge[data-ds-edge-stand="dicht"]');
  return { ctx, page, fouten };
}

test('drie standen: de lippen klappen uit, Escape klapt in', { skip }, async () => {
  const { ctx, page, fouten } = await open();
  assert.equal(await page.locator('.ds-edge').count(), 1, 'precies een Edge');
  assert.equal(await page.locator('.ds-edge__balk').isVisible(), false, 'een scherm rust op de lippen, zonder balk');
  assert.equal(await page.locator('.ds-edge__mond').isVisible(), true);
  assert.deepEqual(await page.evaluate(() => { const e = document.querySelector('.ds-edge'), m = e.querySelector('.ds-edge__mond'), k = n => getComputedStyle(n); return [getComputedStyle(e, '::before').content, k(e).backgroundColor, k(m).backgroundColor, k(m).borderTopWidth, k(m).boxShadow]; }),
    ['none', 'rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0)', '0px', 'none'], 'er staat iets achter of om de lippen');
  await page.click('.ds-edge__mond');
  assert.equal(await page.locator('.ds-edge__balk [data-ds-edge="menu"]').isVisible(), true, 'een tik toont de balk');
  /* Een druk op Escape is een stap: eerst het blad, dan de balk. */
  await page.click('.ds-edge__balk [data-ds-edge="menu"]');
  await page.keyboard.press('Escape');
  assert.equal(await stand(page), 'balk');
  await page.keyboard.press('Escape');
  assert.equal(await stand(page), 'dicht');
  await page.click('.ds-edge__mond');
  await page.evaluate(() => document.activeElement.blur());
  await page.mouse.move(200, 300);
  await page.mouse.wheel(0, 40);
  await page.waitForSelector('.ds-edge[data-ds-edge-stand="dicht"]');
  /* Tijdens het scrollen wijken de lippen, daarna staan ze er weer. De
     dekking wordt in de pagina gelezen, want het venster is kort. */
  await page.evaluate(() => {
    window.__dekking = 1;
    const mond = document.querySelector('.ds-edge__mond'), kijk = () => { window.__dekking = Math.min(window.__dekking, +getComputedStyle(mond).opacity); requestAnimationFrame(kijk); };
    kijk();
  });
  await page.mouse.wheel(0, 120);
  await page.waitForFunction(() => window.__dekking <= 0.06);
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.ds-edge__mond')).opacity === '1');
  await page.mouse.wheel(0, -20);
  assert.equal(await stand(page), 'dicht', 'lezen brengt de balk niet uit zichzelf terug');
  assert.equal(await page.getAttribute('.ds-edge__mond', 'data-ds-edge-nodig'), '2', 'de lippen tellen wat het deel in beeld nog nodig heeft');
  await page.click('.ds-edge__mond');
  assert.equal(await stand(page), 'balk');
  assert.equal(await page.locator('.ds-edge__balk [data-ds-edge="home"]').isVisible(), true);
  await page.click('.ds-edge__balk [data-ds-edge="rahul"]');
  assert.equal(await stand(page), 'open');
  assert.equal(await page.locator('#dsEdgeScherm').isVisible(), true);
  assert.equal(await page.getAttribute('#dsEdgeTabapp', 'aria-selected'), 'true', 'open begint op Hele app');
  await page.waitForSelector('#dsEdgePaginaapp .ds-edge__rij');
  await page.keyboard.press('Escape');
  assert.equal(await stand(page), 'dicht', 'Escape uit het paneel gaat terug naar de lippen');
  assert.equal(await page.evaluate(() => document.activeElement.classList.contains('ds-edge__mond')), true, 'met de focus op de lippen');
  assert.deepEqual(fouten, []);
  await ctx.close();
});

test('het paneel volgt de scroll en klikt de knop van het scherm zelf aan', { skip }, async () => {
  const { ctx, page, fouten } = await open();
  await page.evaluate(() => window.RTGDs.edgeScherm.zet('open'));
  const titel = () => page.textContent('#dsEdgeSchermTitel');
  assert.equal(await titel(), 'Verder met uw reis');
  assert.equal(await page.textContent('.ds-edge__hoofd'), 'Verzoek voorbereiden');
  assert.deepEqual(await page.locator('#dsEdgePaginascherm .ds-edge__rij').allTextContents(), ['VertrektijdInvullen', 'ReisgezelschapInvullen']);

  /* Het scherm vult in, de Edge leest het terug. */
  await page.evaluate(() => window.RTGDs.edgeScherm.zet('balk'));
  await page.fill('#gezelschap', 'Twee personen');
  await page.evaluate(() => window.RTGDs.edgeScherm.zet('open'));
  assert.deepEqual(await page.locator('#dsEdgePaginascherm .ds-edge__rij').allTextContents(), ['VertrektijdInvullen', 'ReisgezelschapIngevuld']);

  /* De hoofdactie in het paneel is de knop van het scherm. */
  await page.click('.ds-edge__hoofd');
  assert.equal(await page.textContent('#verzoekStatus'), 'Voorbeeld: klaargezet, niets verstuurd');
  await page.waitForFunction(() => document.querySelector('.ds-edge__noot').textContent === 'Voorbeeld: klaargezet, niets verstuurd');

  /* Een ander deel in beeld: een andere Edge. */
  await page.keyboard.press('Shift'); /* de mens is bezig; een scroll van de software alleen telt niet */
  await page.evaluate(() => { window.RTGDs.edgeScherm.zet('balk'); document.querySelector('#verblijfTitel').scrollIntoView({ block: 'start' }); });
  /* Staat de hoofdknop van het scherm in beeld, dan herhaalt de Edge hem niet. */
  await page.evaluate(() => document.querySelector('#verblijfKnop').scrollIntoView({ block: 'center' }));
  await page.waitForSelector('.ds-edge__verder', { state: 'hidden' });
  await page.evaluate(() => { const t = document.querySelector('[data-ds-edge-context="Maison Rive"]').getBoundingClientRect(); scrollBy(0, t.top - innerHeight * 0.38); });
  await page.waitForFunction(() => { const k = document.querySelector('.ds-edge__verder'); return !k.hidden && k.textContent === 'Neem mee in aanvraag'; });
  assert.equal(await page.textContent('.ds-edge__balk [data-ds-edge="acties"]'), 'Acties', 'de vaste knop houdt zijn betekenis');
  await page.click('.ds-edge__verder');
  assert.equal(await page.textContent('#verblijfStatus'), 'Voorbeeld: in uw concept gezet, niets geboekt', 'de slimme knop klikt de hoofdactie van het deel in beeld');
  await page.evaluate(() => window.RTGDs.edgeScherm.zet('open'));
  assert.equal(await titel(), 'Maison Rive');
  assert.ok((await page.locator('#dsEdgePaginascherm .ds-edge__rij').allTextContents()).includes('Bewaar voor later'), 'de overige handelingen van dit deel staan erbij');
  assert.deepEqual(fouten, []);
  await ctx.close();
});

test('naar links vegen: Hele app, Dit scherm, Bezig; een functie opent in de Edge', { skip }, async () => {
  const { ctx, page, fouten } = await open();
  await page.evaluate(() => window.RTGDs.edgeScherm.zet('open'));
  /* De volgorde van de eigenaar: naar links vegen gaat van Hele app naar Dit
     scherm en dan naar waar u mee bezig was. */
  assert.deepEqual(await page.locator('.ds-edge__tab').allTextContents(), ['Hele app', 'Dit scherm', 'Bezig']);
  const veeg = (i) => page.evaluate((n) => { const s = document.querySelector('.ds-edge__paginas'); s.scrollTo({ left: n * s.clientWidth, behavior: 'instant' }); }, i);
  await veeg(0);
  await page.waitForFunction(() => document.querySelector('#dsEdgeTabapp').getAttribute('aria-selected') === 'true');
  await page.waitForSelector('#dsEdgePaginaapp .ds-edge__rij');
  await page.fill('#dsEdgePaginaapp input[type="search"]', 'bank');
  const voor = page.url();
  await page.locator('#dsEdgePaginaapp .ds-edge__rij').first().click();
  const src = await page.getAttribute('#dsEdgePaginaapp .ds-edge__kader', 'src');
  assert.match(src, /^\/apps\/[\w-]+\.html\?embed=1(?:#[\w-]+)?$/, 'de functie opent ingebed in de Edge, met embed voor het anker');
  assert.equal(page.url(), voor, 'het grote scherm blijft staan');
  assert.equal(await page.locator('#dsEdgePaginaapp .ds-edge__kaderkop a').getAttribute('href'), src.replace('?embed=1', ''));
  await veeg(2);
  await page.waitForFunction(() => document.querySelector('#dsEdgeTabbezig').getAttribute('aria-selected') === 'true');
  assert.match(await page.textContent('#dsEdgePaginabezig'), /Nog niets eerder/, 'zonder eerder scherm zegt Bezig dat eerlijk');
  await veeg(1);
  await page.waitForFunction(() => document.querySelector('#dsEdgeTabscherm').getAttribute('aria-selected') === 'true');
  /* De pijltjes zijn het alternatief voor de veeg. */
  await page.focus('#dsEdgeTabscherm');
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.getAttribute('#dsEdgeTabbezig', 'aria-selected'), 'true');
  assert.deepEqual(fouten.filter(f => !/401/.test(String(f))), []);
  await ctx.close();
});

test('de drie weergaven verzetten de grond en blijven bewaard', { skip }, async () => {
  const { ctx, page, fouten } = await open();
  await page.evaluate(() => window.RTGDs.edgeScherm.zet('open'));
  const grond = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const licht = await grond();
  await page.click('[data-ds-weergave-kies="donker"]');
  const donker = await grond();
  await page.click('[data-ds-weergave-kies="rtg"]');
  const rtg = await grond();
  assert.equal(new Set([licht, donker, rtg]).size, 3, 'drie verschillende gronden');
  assert.equal(rtg, 'rgb(74, 15, 31)', 'RTG Bordeaux is de wijn uit tokens.css');
  assert.equal(await page.getAttribute('[data-ds-weergave-kies="rtg"]', 'aria-pressed'), 'true');
  /* De primaire knop houdt contrast: licht op donker wordt donker op goud. */
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#verzoekKnop')).color), 'rgb(12, 12, 11)');
  await page.reload({ waitUntil: 'domcontentloaded' });
  assert.equal(await page.getAttribute('html', 'data-ds-weergave'), 'rtg', 'de keuze overleeft een herlaad');
  assert.deepEqual(fouten, []);
  await ctx.close();
});
