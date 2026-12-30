/* Twee echte Notities-vensters bewaren afzonderlijke invoer en bronrecords.
   Desktop, mobiel en oude Edge-callbacks gebruiken dezelfde actieve instantie. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper');
const { beeld } = require('./lib/ds-toets');
const pw = laadPlaywright();
test('twee werkstukken behouden hun invoer, hervatten via hun eigen knop en weigeren oude Edge-bediening',
  { skip: geenBrowser(pw) }, async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-widget-work-'));
  const srv = await startServer({ env: { RTG_DATA_DIR: tmp, SMTP_URL: '', RTG_EXTERNE_AI_UIT: '1',
    LOCAL_AI_URL: '', ANTHROPIC_API_KEY: '', OPENAI_API_KEY: '' } });
  let browser;
  try {
    const r = await fetch(srv.base + '/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Widget Werk', email: 'widget-work@example.test', phone: '0612345678',
        password: 'geheim123', geboortedatum: '1980-01-01', tier: 'rtg' }) });
    assert.equal(r.status, 200); const { token } = await r.json(); assert.ok(token);
    const saved = await fetch(srv.base + '/api/notities/bewaar', { method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ soort: 'notitie', titel: 'Widgetproef', tekst: 'Een eigen notitie voor de zoekfunctie.' }) });
    assert.equal(saved.status, 200);
    browser = await pw.chromium.launch(browserOpties(pw));
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
    await ctx.addInitScript(token => { localStorage.setItem('rtg_member_token', token);
      localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, token);
    const page = await ctx.newPage(), errors = []; letOpFouten(page, errors);
    await page.goto(srv.base + '/apps/wonen.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.RTGDesktopHome?.current && document.body.dataset.rtgDesktopState === 'ready');
    await page.locator('.wd-app-controls > summary').click();
    await page.locator('#wdSearch').fill('notities');
    await page.locator('.wd-library [data-widget-open="notities"]').click();
    const first = page.frameLocator('iframe[data-widget-instance="widget-1"]');
    await first.locator('#zoek').fill('Werkstuk Amsterdam');
    await page.evaluate(() => {
      const host = window.RTGDesktopHome.current.frame, doc = host.active().doc;
      const b = doc.createElement('button'); b.dataset.dsActie = 'Widget proef'; b.id = 'widget-proef';
      b.onclick = () => { window.__oldWidgetActionRan = true; }; doc.body.appendChild(b);
      window.__oldWidgetAction = host.actions().find(a => a.id === b.id);
    });
    await page.locator('.wd-focus-tools > summary').click();
    await page.locator('.wd-focus-head').getByRole('button', { name: 'Open een tweede werkstuk' }).click();
    const second = page.frameLocator('iframe[data-widget-instance="widget-2"]');
    await second.locator('#zoek').fill('Werkstuk Rotterdam');
    await page.evaluate(() => window.__oldWidgetAction.doe());
    assert.equal(await page.evaluate(() => !!window.__oldWidgetActionRan), false);
    await page.locator('nav[data-widget-instances] [data-widget-instance="widget-1"]').click();
    assert.equal(await first.locator('#zoek').inputValue(), 'Werkstuk Amsterdam');
    await beeld(page, 'widgetwerkstukken-desktop');
    await page.locator('.wd-focus-head').getByRole('button', { name: 'Terug naar uw overzicht' }).click();
    assert.equal(await page.locator('nav[data-widget-instances]').isVisible(), true);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('nav[data-widget-instances] [data-widget-instance="widget-2"]').click();
    assert.equal(await second.locator('#zoek').inputValue(), 'Werkstuk Rotterdam');
    assert.equal(await page.locator('iframe[data-desktop-app="/apps/notities.html"]').count(), 2);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
    await page.evaluate(() => window.RTGDesktopHome.current.frame.prepare('newList'));
    await second.locator('#ntTitel').fill('Taken Rotterdam');
    await page.locator('nav[data-widget-instances] [data-widget-instance="widget-1"]').click();
    await page.evaluate(() => window.RTGDesktopHome.current.frame.prepare('newList'));
    await first.locator('#ntTitel').fill('Taken Amsterdam');
    await beeld(page, 'widgetwerkstukken-mobiel');
    await first.locator('#ntBewaar').click();
    await first.locator('#ntTitel').waitFor({ state: 'hidden' });
    await page.locator('nav[data-widget-instances] [data-widget-instance="widget-2"]').click();
    assert.equal(await second.locator('#ntTitel').inputValue(), 'Taken Rotterdam');
    await second.locator('#ntBewaar').click();
    await second.locator('#ntTitel').waitFor({ state: 'hidden' });
    const records = await fetch(srv.base + '/api/notities/mijn', { method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: '{}' });
    const own = (await records.json()).eigen;
    assert.equal(own.filter(n => n.titel === 'Taken Amsterdam').length, 1);
    assert.equal(own.filter(n => n.titel === 'Taken Rotterdam').length, 1);
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { if (browser) await browser.close(); await stop(srv.child); fs.rmSync(tmp, { recursive: true, force: true }); }
});
