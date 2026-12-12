'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { startServer, stop, laadPlaywright, startBrowser, geenBrowser, letOpFouten } = require('./helper');
const pw = laadPlaywright();
test('wereldfoto’s behouden hun eigenaar, thema en originele DOM-node na de publieke projectie', { skip: geenBrowser(pw), timeout: 120000 }, async () => {
  const srv = await startServer({ env: { RTG_AI_UIT: '1' } }); let browser;
  try {
    browser = await startBrowser(pw);
    for (const width of [390, 1440]) {
      const context = await browser.newContext({ viewport: { width, height: 1000 }, reducedMotion: 'reduce' });
      await context.addInitScript(() => {
        localStorage.setItem('rtg_lang', 'nl');
        new MutationObserver(() => {
          const photo = document.querySelector('.world-hero > .ds-public-cover img[src*="worlds/owner-20261114/"], .moment-visual img[src*="worlds/owner-20261114/"]');
          if (photo && !window.originalMomentPhoto) window.originalMomentPhoto = photo;
        }).observe(document, { childList: true, subtree: true });
      });
      const page = await context.newPage(), errors = []; letOpFouten(page, errors);
      for (const world of ['travel', 'living', 'work', 'foundation']) {
        await page.goto(srv.base + '/site/werelden/' + world + 'os.html');
        await page.waitForFunction(() => window.RTGPublicDetail && document.body.dataset.publicEdgeReady === 'true');
        const photo = page.locator('.world-hero > .ds-public-cover img[src*="worlds/owner-20261114/"], .moment-visual img[src*="worlds/owner-20261114/"]');
        await photo.evaluate(async img => {
          let disclosure = img.closest('details');
          while (disclosure) { disclosure.open = true; disclosure = disclosure.parentElement.closest('details'); }
          img.scrollIntoView({ block: 'center' }); await img.decode();
        });
        assert.equal(await photo.count(), 1);
        assert.equal(await photo.evaluate(img => img === window.originalMomentPhoto), true);
        assert.equal(await photo.isVisible(), true);
        assert.match(await photo.getAttribute('src'), new RegExp('/owner-20261114/' + world + '\\.jpg$'));
        assert.deepEqual(await page.locator('body').evaluate(el => [el.dataset.world, el.dataset.rtgWorld, el.dataset.publicWorld]), [world, world, world]);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      }
      await page.goto(srv.base + '/site/passen/rtg-pass.html');
      await page.waitForFunction(() => !!window.RTGPublicDetail);
      assert.match(await page.locator('.ds-public-cover img').getAttribute('src'), /editorial\/living-on-the-way\.webp$/);
      assert.equal(await page.locator('body').getAttribute('data-world'), null);
      assert.deepEqual(errors, []); await context.close();
    }
  } finally { if (browser) await browser.close(); await stop(srv); }
});
