'use strict';
/* The magazine consolidation keeps these capabilities in the one native Edge.
   No second desktop footer or competing swipe owner is mounted. */
const test = require('node:test'), assert = require('node:assert/strict');
const { startServer, stop, laadPlaywright, startBrowser, geenBrowser, letOpFouten } = require('./helper');
const pw = laadPlaywright();
async function settings(page) {
  const bar = page.locator('.ds-public-edge .rtg-adaptive-bar');
  if (!await bar.isVisible()) await page.locator('.ds-public-edge-toggle').click();
  await bar.locator('[data-rtg-adaptive-action="context"]').click();
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const button = page.locator('[data-public-display-settings]');
  for (let i = 0; i < 30; i++) {
    const reachable = await button.evaluate(el => {
      const r = el.getBoundingClientRect(); return r.width > 0 && el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    });
    if (reachable) { await button.click(); return; }
    const next = page.locator('[data-edge-page="1"]:visible');
    if (await next.count() === 0) { await button.click(); return; } // detailbladen gebruiken native verticale scroll
    if (await next.isDisabled()) {
      await page.screenshot({path:'/tmp/rtg-display-unreachable.png'});
      console.log('unreachable', await button.evaluate(el => { const r=el.getBoundingClientRect();return {rect:r.toJSON(),hit:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.outerHTML,leaf:el.closest('.ds-edge-leaf')?.outerHTML}; }));
    }
    assert.equal(await next.isDisabled(), false);
    const status = await page.locator('.ds-edge-page-status').innerText();
    await next.click();
    await page.waitForFunction(status => document.querySelector('.ds-edge-page-status').textContent !== status, status);
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  }
  assert.fail('weergave-instellingen blijven bereikbaar via de echte Edge');
}
async function typing(page) {
  await page.waitForFunction(() => document.querySelector('#commandDialog').open && document.activeElement.id === 'commandSearch');
}
test('publieke weergave: één Edge, zoeken, taal, fullscreen en echte app-ingangen op vier breedtes',
  { skip: geenBrowser(pw), timeout: 180000 }, async () => {
    const srv = await startServer({ env: { RTG_AI_UIT: '1' } }); let browser;
    try {
      browser = await startBrowser(pw);
      for (const width of [390, 1200, 1440, 1920]) {
        const context = await browser.newContext({ viewport: { width, height: 950 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
        await context.addInitScript(() => localStorage.setItem('rtg_lang', 'nl'));
        await context.route('**/api/vertaal/ui', r => r.fulfill({ status: 503, body: 'Deliberate translation outage' }));
        const page = await context.newPage(), errors = [], writes = [];
        letOpFouten(page, errors);
        page.on('request', r => { if (!['GET', 'HEAD'].includes(r.method()) && !['/api/talen', '/api/vertaal/ui'].includes(new URL(r.url()).pathname)) writes.push(r.url()); });
        for (const route of ['/', '/site/werelden/travelos.html', '/site/werelden/livingos.html', '/site/passen/rtg-pass.html']) {
          console.log('[weergave]', width, route);
          await page.goto(srv.base + route);
          await page.waitForFunction(() => window.RTGCommand && document.querySelector('.ds-public-edge .rtg-adaptive-bar'));
          assert.equal(await page.locator('.ds-public-edge .rtg-adaptive-bar').count(), 1);
          assert.equal(await page.locator('.ds-reisdesk').count(), 0, 'geen tweede permanente bedieningslaag');
          await settings(page);
          const panel = page.locator('#rtgDesktopSettings');
          assert.equal(await panel.isVisible(), true);
          assert.equal(await panel.evaluate(el => el.contains(document.activeElement)), true);
          const rect = await panel.boundingBox(); assert.ok(rect.x >= 0 && rect.x + rect.width <= width + 1);
          await page.keyboard.press('Escape');
          await page.waitForFunction(() => !document.querySelector('#rtgDesktopSettings').open);
          await page.waitForFunction(() => document.activeElement === document.querySelector('.ds-public-edge-toggle'));
          await settings(page);
          await panel.getByRole('button', { name: 'Zoek op deze pagina', exact: true }).click(); await typing(page);
          await page.locator('#commandSearch').fill('zzzzgeenbestaandonderdeel');
          assert.equal(await page.locator('#commandEmpty').isVisible(), true);
          await page.keyboard.press('Escape');
          const url = page.url(); await page.keyboard.press('Control+k'); await typing(page);
          assert.equal(page.url(), url, 'toetsenbordzoeken behoudt de pagina');
          const query = route === '/' ? 'reizen' : route.includes('travel') ? 'reisoverzicht' : route.includes('living') ? 'dag' : 'beschikbaarheid';
          await page.locator('#commandSearch').fill(query);
          assert.ok(await page.locator('#commandResults a').count() > 0, route + ' doorzoekt echte inhoud');
          if (route.includes('travel')) {
            await page.locator('#commandResults a').first().click();
            assert.equal(await page.locator('#overzicht').evaluate(el => el.open && el.closest('.ds-volume-library').open), true, 'zoeken opent de hele bestaande disclosureketen');
          } else await page.keyboard.press('Escape');
          if (width === 1440 && route === '/') {
            await settings(page); await panel.getByRole('button', { name: 'Taal kiezen', exact: true }).click();
            await page.locator('#rtg-lang-modal[open]').waitFor();
            assert.equal(await panel.isVisible(), false);
            await page.locator('.rtg-lang-close').click();
            await page.evaluate(() => window.RTGi18n.set('en', false));
            await settings(page);
            assert.equal(await panel.getByRole('heading', { name: 'Your display' }).count(), 1);
            if (await page.evaluate(() => document.fullscreenEnabled)) {
              await panel.getByRole('button', { name: 'Full screen', exact: true }).click();
              await page.waitForFunction(() => document.fullscreenElement === document.documentElement);
              await panel.getByRole('button', { name: 'Exit full screen', exact: true }).click();
              await page.waitForFunction(() => !document.fullscreenElement);
              await page.evaluate(() => { window.savedFullscreen = document.documentElement.requestFullscreen; document.documentElement.requestFullscreen = () => Promise.reject(new Error('Deliberate denial')); });
              await panel.getByRole('button', { name: 'Full screen', exact: true }).click();
              await page.waitForFunction(() => document.querySelector('.ds-reisinstellingen__status').textContent.length > 0);
              await page.evaluate(() => { document.documentElement.requestFullscreen = window.savedFullscreen; });
            }
            await page.keyboard.press('Escape');
            await page.evaluate(() => window.RTGi18n.set('nl', false));
          }
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
          if (route.includes('travel') && width === 1440) {
            const app = page.locator('.world-actions a[href*="/apps/"]').first(), destination = await app.getAttribute('href');
            await context.route(destination, r => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>Afgeschermde appbestemming</title>' }));
            console.log('[weergave]', width, route);
          await page.goto(srv.base + route); await app.click(); await page.waitForURL(destination);
          }
        }
        assert.deepEqual(errors, []); assert.deepEqual(writes, []); await context.close();
      }
    } finally { if (browser) await browser.close(); await stop(srv); }
  });
