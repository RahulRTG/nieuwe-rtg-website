'use strict';

/* Publieke beelden blijven gewone, begrijpelijke ingangen. Deze proef volgt
   de huidige ds-issue magazinebron en de statische wereldpagina's; er is geen
   tweede platform-shellcontract naast gezet. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper');

const pw = laadPlaywright();
const worlds = ['travel', 'living', 'work', 'foundation'];

async function imagesAreReal(page, selector, label) {
  const links = page.locator(selector);
  assert.ok(await links.count() > 0, label + ': er zijn visuele ingangen');
  for (const link of await links.all()) {
    assert.equal(await link.locator('img').count(), 1, label + ': iedere ingang heeft één beeld');
    const image = link.locator('img');
    assert.ok((await image.getAttribute('alt') || '').trim().length > 8, label + ': beeld heeft een inhoudelijk alternatief');
    const href = await link.getAttribute('href');
    assert.ok(href && href !== '#', label + ': beeld heeft een echte bestemming');
    assert.equal(await link.locator('a,button,input,select,textarea,summary').count(), 0,
      label + ': een beeldlink bevat geen tweede bediening');
  }
}

test('Publieke beelden zijn gewone inhoudslinks op magazine en wereldpagina',
  { skip: geenBrowser(pw), timeout: 150000 }, async t => {
    const srv = await startServer({ env: { SMTP_URL: '', RTG_AI_UIT: '1' } });
    let browser;
    try {
      browser = await pw.chromium.launch(browserOpties(pw));
      for (const width of [390, 1440]) await t.test('magazine op ' + width + 'px', async () => {
        const context = await browser.newContext({ viewport: { width, height: 1000 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
        const page = await context.newPage(), errors = [];
        letOpFouten(page, errors, { eigenZeef: true });
        try {
          await page.goto(srv.base + '/', { waitUntil: 'domcontentloaded' });
          await page.locator('#issueTrack').waitFor();
          await imagesAreReal(page, '.ds-cover-art,.ds-issue-visual', 'magazine');
          const world = page.locator('a[href*="/site/werelden/travelos.html"]').first();
          assert.equal(await world.count(), 1, 'het magazine houdt de TravelOS-ingang');
          await Promise.all([page.waitForURL(/\/site\/werelden\/travelos\.html$/), world.click()]);
          assert.equal(await page.locator('h1').count(), 1, 'de wereldpagina heeft één hoofdtitel');
          assert.equal(await page.locator('.world-hero .ds-public-cover img').count(), 1, 'de wereldpagina houdt één coverbeeld');
          assert.equal(await page.locator('.world-hero .world-actions a').count() > 0, true, 'de wereldpagina houdt een inhoudsactie');
          assert.deepEqual(errors, []);
        } finally { await context.close(); }
      });

      await t.test('wereldcovers blijven zonder JavaScript echte documentingangen', async () => {
        const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
        const page = await context.newPage();
        try {
          for (const world of worlds) {
            await page.goto(srv.base + '/site/werelden/' + world + 'os.html', { waitUntil: 'domcontentloaded' });
            assert.equal(await page.locator('figure.ds-public-cover img').count(), 1, world + ': één statische cover');
            const action = page.locator('.world-hero .world-actions a').first();
            assert.equal(await action.count(), 1, world + ': één statische inhoudsactie');
            assert.ok(await action.getAttribute('href'), world + ': inhoudsactie heeft bestemming');
          }
        } finally { await context.close(); }
      });
    } finally {
      if (browser) await browser.close();
      await stop(srv);
    }
  });
