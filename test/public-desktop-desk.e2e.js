'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper');
const pw = laadPlaywright();

async function ready(page) {
  await page.waitForSelector('.ds-reisdesk', { state: 'attached' });
  await page.waitForFunction(() => document.documentElement.dataset.websiteTruth === 'actueel');
  await page.locator('.ds-edge-ingang').click();
}
async function typing(page) {
  await page.waitForFunction(() => document.querySelector('#commandDialog').open && document.activeElement.id === 'commandSearch');
}
async function close(page) {
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('#commandDialog').open);
}

test('De desktop-Edge verenigt navigatie, taal, zoeken en een echte app-ingang onderaan',
  { skip: geenBrowser(pw), timeout: 180000 }, async t => {
    const srv = await startServer({ env: { SMTP_URL: '', RTG_AI_UIT: '1' } });
    let browser;
    try {
      browser = await pw.chromium.launch(browserOpties(pw));
      for (const width of [390, 1200, 1440, 1920]) await t.test(width + 'px', async () => {
        const context = await browser.newContext({ viewport: { width, height: 950 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
        await context.addInitScript(() => localStorage.setItem('rtg_lang', 'nl'));
        await context.route('**/api/vertaal/ui', r => r.fulfill({ status: 503, body: 'Deliberate translation outage' }));
        const page = await context.newPage(), errors = [], writes = [];
        letOpFouten(page, errors);
        page.on('request', r => { if (!['GET', 'HEAD'].includes(r.method()) && !['/api/talen', '/api/vertaal/ui'].includes(new URL(r.url()).pathname)) writes.push(r.url()); });
        try {
          for (const route of ['/', '/site/werelden/travelos.html', '/site/werelden/livingos.html', '/site/passen/rtg-pass.html']) {
            await page.goto(srv.base + route, { waitUntil: 'domcontentloaded' }); await ready(page);
            assert.equal(await page.locator('.ds-reisdesk').isVisible(), width >= 1200);
            assert.equal(await page.locator('.pp-header').isVisible(), width < 1200);
            assert.equal(await page.locator('.pp-language').count(), 1, 'de originele taalbediening wordt verplaatst, niet gekopieerd');
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
            if (width < 1200) continue;
            await page.locator('.ds-reisdesk__instellingen').click();
            assert.equal(await page.locator('.ds-reisinstellingen .pp-language').isVisible(), true);
            assert.equal(await page.locator('.ds-reisinstellingen').evaluate(el => el.contains(document.activeElement)), true);
            assert.equal(await page.locator('.ds-reisinstellingen').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(12, 12, 11)');
            assert.match(await page.locator('.ds-reisdesk').evaluate(el => getComputedStyle(el).backgroundImage), /edge-painted/);
            await page.keyboard.press('Escape');
            await page.waitForFunction(() => !document.querySelector('#rtgDesktopSettings').open);
            assert.equal(await page.locator('.ds-reisdesk__instellingen').evaluate(el => el === document.activeElement), true);
            assert.equal(await page.locator('.ds-beleving-edgeverf').isVisible(), false, 'desktop heeft één doorlopende onderrand');
            const boxes = await page.evaluate(() => ['.ds-reisdesk__zoeken', '.rtg-adaptive-bar', '.ds-reisdesk__rechts'].map(s => {
              const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x, right: r.right, bottom: r.bottom };
            }));
            assert.ok(boxes[0].right <= boxes[1].x && boxes[1].right <= boxes[2].x, JSON.stringify(boxes));
            assert.ok(boxes.every(b => b.bottom <= 950));
            assert.ok(await page.locator('.rtg-adaptive-bar button').first().evaluate(e => {
              const r = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
            }), 'de doorlopende achtergrond onderschept de bestaande Edge niet');
            const source = route === '/' ? '[data-room="travel"] [data-app-truth-link]' : '.world-actions a[href*="/apps/"]';
            assert.equal(await page.locator('.ds-reisdesk__app').getAttribute('href'), await page.locator(source).first().evaluate(e => e.href));
            await page.locator('.ds-reisdesk__zoeken').click(); await typing(page);
            await page.locator('#commandSearch').fill('zzzzgeenbestaandonderdeel');
            assert.equal(await page.locator('#commandEmpty').isVisible(), true);
            await close(page);
            await page.waitForFunction(() => document.activeElement.matches('.ds-reisdesk__zoeken'));
            const url = page.url();
            await page.keyboard.press('Control+k'); await typing(page);
            assert.equal(page.url(), url, 'zoeken mag niet naar de oude Rahul-ingang navigeren');
            await page.locator('#commandSearch').fill('reizen');
            assert.ok(await page.locator('#commandResults a').count() > 0);
            await close(page);
          }
          if (width === 1440) {
            await page.goto(srv.base + '/', { waitUntil: 'domcontentloaded' }); await ready(page);
            const r = await page.locator('.rtg-adaptive-bar').boundingBox();
            await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await page.mouse.down();
            await page.mouse.move(r.x + r.width / 2, r.y - 70, { steps: 12 }); await page.mouse.up();
            await typing(page);
            await page.locator('#commandDialog button').click();
            await page.waitForFunction(() => !document.querySelector('#commandDialog').open);
            await page.mouse.move(r.x + 20, r.y + r.height / 2); await page.mouse.wheel(0, 80); await typing(page); await close(page);
            await page.evaluate(() => window.RTGi18n.set('en', false));
            await page.locator('.ds-reisdesk__zoeken').click(); await typing(page);
            assert.equal(await page.locator('#commandTitle').innerText(), 'Where would you like to go?');
            await close(page);
            const worldPhoto = page.locator('.ds-beleving-hoofdstuk[data-world="travel"] .ds-fotoactie');
            assert.match(await worldPhoto.getAttribute('aria-label'), /^Explore this world:/);
            assert.equal(await worldPhoto.locator('.ds-fotoactie__hint > [aria-hidden="true"]').innerText(), '↗', 'de vertaalweg bewaart de pijl');
            await page.setViewportSize({ width: 390, height: 950 });
            await page.locator('.pp-header .pp-language').waitFor({ state: 'visible' });
            assert.equal(await page.locator('.pp-header .pp-language').isVisible(), true);
            await page.setViewportSize({ width: 1440, height: 950 });
            await page.locator('.ds-reisinstellingen .pp-language').waitFor({ state: 'attached' });
            await page.locator('.ds-reisdesk__instellingen').click();
            await page.locator('.ds-reisinstellingen').getByRole('button', { name: 'Find your next step', exact: true }).click();
            await typing(page); await close(page);
            await page.locator('.ds-reisdesk__instellingen').click();
            await page.locator('.ds-reisinstellingen .pp-language').click();
            await page.locator('#rtg-lang-modal[open]').waitFor();
            assert.equal(await page.locator('#rtgDesktopSettings').evaluate(el => el.open), false);
            await page.locator('.rtg-lang-close').click();
            await page.waitForFunction(() => document.activeElement.matches('.ds-reisdesk__instellingen'));
            await page.locator('.ds-reisdesk__instellingen').click();
            if (await page.evaluate(() => document.fullscreenEnabled)) {
              await page.getByRole('button', { name: 'Full screen', exact: true }).click();
              await page.waitForFunction(() => document.fullscreenElement === document.documentElement);
              await page.getByRole('button', { name: 'Exit full screen', exact: true }).click();
              await page.waitForFunction(() => !document.fullscreenElement);
              await page.evaluate(() => { window.originalRequestFullscreen = document.documentElement.requestFullscreen; document.documentElement.requestFullscreen = () => Promise.reject(new Error('Deliberate denial')); });
              await page.getByRole('button', { name: 'Full screen', exact: true }).click();
              await page.waitForFunction(() => document.querySelector('.ds-reisinstellingen__status').textContent.length > 0);
              await page.evaluate(() => { document.documentElement.requestFullscreen = window.originalRequestFullscreen; });
            }
            await page.keyboard.press('Escape');
            await page.waitForFunction(() => !document.querySelector('#rtgDesktopSettings').open);
            await page.locator('[data-public-widget="work"] .ds-beleving-link').click();
            await page.waitForFunction(() => document.querySelector('.ds-reisdesk__app').href === document.querySelector('[data-room="work"] [data-app-truth-link]').href);
            const app = await page.locator('.ds-reisdesk__app').getAttribute('href');
            if(await page.locator('.ds-edge-ingang').isVisible())await page.locator('.ds-edge-ingang').click();
            await context.route(app, r => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>Afgeschermde appbestemming</title>' }));
            await Promise.all([page.waitForURL(app), page.locator('.ds-reisdesk__app').click()]);
            assert.equal(page.url(), app, 'de echte klik opent de app; de app zelf is in deze proef gestubd');
          }
          assert.deepEqual(errors, []); assert.deepEqual(writes, []);
        } finally { await context.close(); }
      });
    } finally { if (browser) await browser.close(); await stop(srv); }
  });
