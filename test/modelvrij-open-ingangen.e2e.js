/* Gerichte echte bediening van de open breedtebevindingen. Geen API-stubs,
   geen force-clicks en geen overname van oude APPWERKT-bewijzen. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { maakWereld, nieuwLid, KANTOORWERELD } = require('../scripts/lib/voltooiwereld');
const { laadPlaywright, browserOpties, geenBrowser, letOpFouten, maakBetaaldRtgTestaccount } = require('./helper');
const pw = laadPlaywright();
async function fixture(naam, run, width = 1440) {
  const w = await maakWereld('modelvrij-' + naam, { ...KANTOORWERELD, RTG_AI_UIT: '1', RTG_EXTERNE_AI_UIT: '1' });
  let browser;
  let laatEdge;
  try {
    const lid = await nieuwLid(w, naam);
    // Registreren geeft een gratis account; deze twee taken vragen een betaalde RTG Pass.
    if (naam === 'bestellen' || naam === 'sitemaker') maakBetaaldRtgTestaccount(w.datamap, lid.email);
    browser = await pw.chromium.launch(browserOpties(pw));
    const page = await browser.newPage({ viewport: { width, height: 1000 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
    const errors = [];
    letOpFouten(page, errors);
    await page.route('**/*', route => {
      const u = new URL(route.request().url());
      return u.origin === w.basis || !/^https?:$/.test(u.protocol) ? route.continue() : route.abort();
    });
    const edgeWacht = new Promise(resolve => { laatEdge = resolve; });
    if (naam === 'bestellen' && width === 390) await page.route('**/shared/rtg-adaptive-edge.js*', async route => {
      await edgeWacht; await route.continue();
    });
    await page.addInitScript(token => {
      localStorage.setItem('rtg_member_token', token);
      localStorage.setItem('rtg_cookieinfo_v1', '1');
      localStorage.setItem('rtg_lang', 'nl');
    }, lid.token);
    const api = async (p, b) => { const r = await w.post(p, b || {}, lid.token); assert.equal(r.status, 200, p + ': ' + JSON.stringify(r.data)); return r.data; };
    await run({ page, api, base: w.basis, laatEdge });
    assert.deepEqual(errors, [], 'geen browserfouten');
  } finally { if (laatEdge) laatEdge(); if (browser) await browser.close(); await w.klaar(); }
}
for (const width of [390, 1440]) test('modelvrij Bestellen '+width+': Bezorgen maakt een echte bestelling, annuleren herstelt haar', { skip: geenBrowser(pw), timeout: 180000 }, () => fixture('bestellen', async ({page, api, base, laatEdge}) => {
  const markt = await api('/api/groothandel/markt');
  const winkel = markt.groothandels.find(g => g.code === 'MERCABIZA');assert.ok(winkel);
  const product = winkel.producten.find(p => p.voorraad >= 10);assert.ok(product);
  await page.goto(base + '/apps/app.html#tab=bestellen', { waitUntil: 'domcontentloaded' });
  await page.locator('#onbIn').fill('Voltooilid');
  await page.locator('#onbConsent').check();
  await page.locator('#onbGo').click();
  await page.locator('#onbGate').waitFor({state:'hidden'});
  await page.locator('.js-boq[data-pid="' + product.id + '"]').fill(String(product.minBestel || 2));
  await page.locator('.js-bobestel[data-code="MERCABIZA"]').evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}));
  const klikruimte = await page.locator('.js-bobestel[data-code="MERCABIZA"]').evaluate(el => {
    const r=el.getBoundingClientRect(),pill=document.querySelector('#osPill').getBoundingClientRect();
    const geraakt = document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
    return { vrij: r.bottom < pill.top && el.contains(geraakt), knop: r.toJSON(), home: pill.toJSON(), geraakt: geraakt && geraakt.outerHTML.slice(0, 300),
      venster: [innerWidth, innerHeight, scrollY], schil: ['body', '#shell', '#app', '.content'].map(s => {
        const e = document.querySelector(s), c = getComputedStyle(e);
        return { selector: s, klas: e.className, rect: e.getBoundingClientRect().toJSON(), scroll: e.scrollTop, hoogte: e.scrollHeight,
          positie: c.position, overloop: c.overflow, hoogteStijl: c.height, uitlijning: c.alignItems };
      }) };
  });
  assert.equal(klikruimte.vrij, true, 'de hele bestelknop past boven de Home-knop en ontvangt een echte tik: ' + JSON.stringify(klikruimte));
  if (width === 390) assert.notEqual(await page.locator('body').getAttribute('data-rtg-adaptive-ready'), 'true', 'klikbaar voordat de vertraagde Edge is geladen');
  const [r] = await Promise.all([page.waitForResponse(r => r.url().endsWith('/api/groothandel/bestel')),
    page.locator('.js-bobestel[data-code="MERCABIZA"]').click({timeout:10000})]);
  assert.equal(r.status(), 200);const order = (await r.json()).order;assert.ok(order.ref);
  laatEdge();
  await page.locator('.js-boann[data-ref="' + order.ref + '"]').waitFor();
  await page.reload();await page.locator('.js-boann[data-ref="' + order.ref + '"]').click();
  await page.locator('.js-boann[data-ref="' + order.ref + '"]').waitFor({ state: 'detached' });
  assert.equal((await api('/api/groothandel/mijn')).bestellingen.find(o => o.ref === order.ref).status, 'geannuleerd');
}, width));
test('modelvrij Magnaat: terug, meer en volledige missie volgen de zichtbare oefening', { skip: geenBrowser(pw), timeout: 180000 }, () => fixture('magnaat', async ({page, api, base}) => {
  const open = async () => {
    await page.goto(base + '/apps/magnaat.html', { waitUntil: 'domcontentloaded' });
    await page.locator('[data-mv-uitdaging="0"]:not([disabled])').waitFor();
    await page.locator('#mvGaVerder').click();
  };
  await open();await page.locator('#mvMissie [data-mv-naar="wereld"]').click();
  await page.locator('#mvGaVerder').click();await page.locator('#mvMissie [data-mv-diep="speelhal"]').click();
  assert.equal(await page.locator('#magnaatVoorzijde').isVisible(), false);
  await open();await page.locator('[data-mv-keuze="0"]').click();await page.locator('#mvVoerKeuzeUit').click();
  await page.locator('#mvResultaat [data-mv-naar="missie"]').click();
  await page.locator('[data-mv-keuze="0"]').click();await page.locator('#mvVoerKeuzeUit').click();
  await page.locator('#mvResultaat [data-mv-diep="home"]').click();
  await open();await page.locator('[data-mv-keuze="0"]').click();await page.locator('#mvVoerKeuzeUit').click();
  const response = page.waitForResponse(r => r.url().endsWith('/taak/start'));
  // De volledige missie moet werkelijk op de server ontstaan, niet alleen het oefenresultaat tonen.
  await page.locator('#mvStartVolledig').click();
  await page.waitForFunction(() => typeof TASK !== 'undefined' && TASK && TASK.id);
  assert.equal(await page.locator('#magnaatVoorzijde').isVisible(), false);
  assert.equal((await response).status(), 200);
}));
test('modelvrij Website: bouwen, bewaren, heropenen, publiceren en offline via het scherm', { skip: geenBrowser(pw), timeout: 180000 }, () => fixture('sitemaker', async ({page, api, base}) => {
  await page.goto(base + '/apps/sitemaker.html', { waitUntil: 'domcontentloaded' });
  await page.locator('#titel').fill('Website zonder model');
  await page.locator('#blokKnop').click();await page.locator('#blokkies button').first().click();
  const saved = page.waitForResponse(r => r.url().endsWith('/api/site/bewaar'));
  await page.locator('#bewaarKnop').click();const s = await saved;assert.equal(s.status(), 200);const design = (await s.json()).design;
  assert.ok(design.blokken.length > 0);
  await page.reload();await page.locator('#openKnop').click();await page.locator('#openSheet .lijstrij').filter({ hasText: 'Website zonder model' }).getByRole('button', { name: 'Open', exact: true }).click();
  await page.locator('#openSheet.open').waitFor({state:'hidden'});
  assert.equal(await page.locator('#titel').inputValue(), 'Website zonder model');
  await page.locator('#onlineKnop').click();await page.locator('#adresIn').fill('modelvrij-' + Date.now());
  const published = page.waitForResponse(r => r.url().endsWith('/api/site/publiceer'));
  await page.locator('#publiceerKnop').click();assert.equal((await published).status(), 200);
  assert.equal((await api('/api/site/haal', { id: design.id })).design.online, true);
  await page.locator('#onlineKnop').click();const offline = page.waitForResponse(r => r.url().endsWith('/api/site/offline'));
  await page.locator('#offlineKnop').click();assert.equal((await offline).status(), 200);
  assert.equal((await api('/api/site/haal', { id: design.id })).design.online, false);
}));
