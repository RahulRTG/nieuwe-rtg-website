'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper');
const pw = laadPlaywright();
const worlds = ['travel', 'living', 'work', 'foundation'];

async function ready(page) {
  await page.waitForSelector('.pp-shell .ds-beleving-intro__beeld.ds-fotoactie');
  await page.waitForFunction(() => document.documentElement.dataset.websiteTruth === 'actueel');
}

async function photoAction(action, kind = 'link') {
  assert.equal(await action.count(), 1, 'ieder inhoudelijk beeld heeft één eigen actie');
  assert.equal(await action.getAttribute('data-photo-action'), kind);
  assert.equal(await action.evaluate(el => el.tagName), kind === 'link' ? 'A' : 'BUTTON');
  assert.equal(await action.locator('a,button,input,select,textarea,summary').count(), 0,
    'een fotoactie bevat geen tweede interactief element');
  assert.ok(await action.evaluate(el => Boolean((el.getAttribute('aria-label') || el.textContent).trim())),
    'de fotoactie heeft een toegankelijke naam');
  await action.scrollIntoViewIfNeeded();
  assert.equal(await action.locator('.ds-fotoactie__hint').isVisible(), true,
    'de bestemming is zonder hover herkenbaar');
  await action.focus();
  assert.ok(await action.evaluate(el => parseFloat(getComputedStyle(el).outlineWidth) >= 2),
    'toetsenbordfocus is zichtbaar op de fotoactie');
}

async function noNestedActions(page) {
  assert.equal(await page.locator('.ds-fotoactie .ds-fotoactie').count(), 0,
    'herhaald activeren nestelt geen wrappers');
  assert.equal(await page.locator('.ds-fotoactie a,.ds-fotoactie button,.ds-fotoactie summary').count(), 0);
}

test('Publieke foto’s zijn herkenbare ingangen; kunst geeft uitleg en vegen blijft vegen',
  { skip: geenBrowser(pw), timeout: 150000 }, async t => {
    const srv = await startServer({ env: { SMTP_URL: '', RTG_AI_UIT: '1' } });
    let browser;
    try {
      browser = await pw.chromium.launch(browserOpties(pw));
      for (const width of [390, 1440]) await t.test('fotobediening op ' + width + 'px', async () => {
        const context = await browser.newContext({ viewport: { width, height: 1000 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
        await context.addInitScript(() => localStorage.setItem('rtg_lang', 'nl'));
        await context.route('**/api/vertaal/ui', route => route.fulfill({ status: 503, body: 'Deliberate translation outage' }));
        const page = await context.newPage(), errors = [];
        letOpFouten(page, errors);
        try {
          await page.goto(srv.base + '/', { waitUntil: 'domcontentloaded' });
          await ready(page);
          for (const world of worlds) {
            const action = page.locator('.ds-beleving-hoofdstuk[data-world="' + world + '"] .ds-fotoactie');
            await photoAction(action);
            assert.equal(new URL(await action.getAttribute('href'), page.url()).pathname,
              '/site/werelden/' + world + 'os.html', 'wereldfoto en bestemming horen bij elkaar');
          }
          await noNestedActions(page);

          const hero = page.locator('.pp-shell .ds-beleving-intro__beeld.ds-fotoactie');
          await photoAction(hero);
          const destination = new URL(await hero.getAttribute('href'), page.url()).href;
          assert.equal(new URL(destination).pathname, '/site/werelden/travelos.html');
          // Klik werkelijk op de foto, niet op de hint of op een naburige CTA.
          // De tekstsluier mag de lege rechterkant van het beeld niet blokkeren.
          const box = await hero.boundingBox();
          await Promise.all([
            page.waitForURL(destination),
            page.mouse.click(box.x + box.width * .9, Math.min(box.y + box.height * .55, 820))
          ]);
          assert.equal(page.url(), destination);
          await page.goBack({ waitUntil: 'domcontentloaded' });
          await ready(page);
          assert.equal(new URL(await page.locator('.pp-feature-copy .ds-beleving-app').getAttribute('href'), page.url()).pathname,
            '/apps/app.html', 'de afzonderlijke app-ingang blijft behouden');

          const art = page.locator('.ds-beleving-signatuur button.ds-fotoactie');
          await photoAction(art, 'info');
          await art.focus();
          await page.keyboard.press('Enter');
          await page.waitForSelector('dialog.ds-fotovenster[open]');
          const dialog = page.locator('dialog.ds-fotovenster[open]');
          assert.ok((await dialog.innerText()).trim().length > 40, 'het kunstvenster bevat echte uitleg');
          assert.ok(await dialog.locator('button').count() > 0, 'sluiten kan ook zonder Escape');
          assert.equal(await dialog.evaluate(el => el.contains(document.activeElement)), true,
            'de focus staat in het geopende venster');
          await page.keyboard.press('Escape');
          await page.waitForFunction(() => !document.querySelector('dialog.ds-fotovenster[open]'));
          assert.equal(await art.evaluate(el => document.activeElement === el), true,
            'Escape brengt de focus terug naar het kunstwerk');
          await page.keyboard.press('Enter');
          await page.waitForSelector('dialog.ds-fotovenster[open]');
          await page.locator('dialog.ds-fotovenster[open] button').first().click();
          await page.waitForFunction(() => !document.querySelector('dialog.ds-fotovenster[open]'));
          assert.equal(await art.evaluate(el => document.activeElement === el), true);

          await page.locator('[data-public-widget="travel"] .ds-beleving-link').click();
          await page.waitForSelector('[data-room="travel"]', { state: 'visible' });
          const roomPhoto = page.locator('[data-room="travel"] a.ds-fotoactie');
          await photoAction(roomPhoto);
          assert.equal(new URL(await roomPhoto.getAttribute('href'), page.url()).pathname,
            '/site/werelden/travelos.html');
          const beforePath = new URL(page.url()).pathname;
          const roomBox = await roomPhoto.boundingBox();
          const startX = roomBox.x + Math.min(roomBox.width * .72, roomBox.width - 20);
          const y = Math.max(100, Math.min(roomBox.y + roomBox.height * .4, 760));
          await page.mouse.move(startX, y);
          await page.mouse.down();
          await page.mouse.move(startX - 110, y, { steps: 8 });
          await page.mouse.up();
          await page.waitForFunction(() => window.RTGExperience?.currentWorld() !== 'travel');
          assert.equal(new URL(page.url()).pathname, beforePath, 'een veeg activeert niet de fotolink');
          assert.equal(await page.locator('[data-room="work"]').isVisible(), true,
            'de horizontale veeg blijft de volgende wereld openen');

          await page.goto(srv.base + '/#platform', { waitUntil: 'domcontentloaded' });
          await page.waitForSelector('.pp-detail-content #platform');
          for (const role of ['organisatie', 'partner', 'gebruiker']) {
            await page.locator('.role-switch [data-role-select="' + role + '"]').click();
            const screen = page.locator('[data-app-truth-screen="' + role + '"]');
            const action = screen.locator('a.ds-fotoactie');
            await photoAction(action);
            assert.equal(new URL(await action.getAttribute('href'), page.url()).href,
              new URL(await screen.locator('[data-app-truth-screen-link]').getAttribute('href'), page.url()).href,
              'een echt appbeeld opent precies de bestaande bijbehorende app');
            const original = await action.getAttribute('href');
            await screen.locator('[data-app-truth-screen-link]').evaluate(el => { el.href += '?photo-check=1'; });
            await page.waitForFunction(role => document.querySelector('[data-app-truth-screen="' + role + '"] .ds-fotoactie').href.endsWith('?photo-check=1'), role);
            await screen.locator('[data-app-truth-screen-link]').evaluate((el, href) => { el.href = href; }, original);
          }
          await page.evaluate(() => window.RTGPublicPlatform.activatePhotos(document));
          await noNestedActions(page);
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
          assert.deepEqual(errors, []);
        } finally { await context.close(); }
      });

      await t.test('alle vier covers blijven zonder JavaScript echte informatielinks', async () => {
        const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
        const page = await context.newPage();
        try {
          for (const world of worlds) {
            /* De JavaScript-loze cover meet de fotolink na load; dat voorkomt
               dat een langzaam fallbackbeeld de actieproef vals laat zakken. */
            await page.goto(srv.base + '/site/werelden/' + world + 'os.html', { waitUntil: 'load' });
            const cover = page.locator('a.ds-reiscover__beeld.ds-fotoactie');
            await photoAction(cover);
            const fragment = await cover.getAttribute('href');
            assert.ok(['#verhaal', '#proberen'].includes(fragment), 'een cover leidt naar bestaande uitleg');
            assert.equal(await page.locator(fragment).count(), 1);
            await cover.click();
            assert.equal(new URL(page.url()).hash, fragment);
            assert.equal(await page.locator(fragment).isVisible(), true);
            await noNestedActions(page);
          }
        } finally { await context.close(); }
      });
    } finally {
      if (browser) await browser.close();
      await stop(srv);
    }
  });
