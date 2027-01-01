'use strict';
const { edgeKeuze, openEdgeMenu } = require('./edge-weergave-helper');
const test = require('node:test'), assert = require('node:assert/strict');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const pw = laadPlaywright(), skip = geenBrowser(pw); let srv, browser;
test.before(async () => { if (skip) return; srv = await startServer({ env: { RTG_AI_UIT: '1' } }); browser = await pw.chromium.launch(browserOpties(pw)); });
test.after(async () => { if (browser) await browser.close(); if (srv) await stop(srv.child); });
async function post(path, body) { const r = await fetch(srv.base + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return r.json(); }
test('mobiel: één wereld, vaste wissels, echte appinvoer en optioneel apart openen', { skip }, async () => {
  const stamp = Date.now(), reg = await post('/api/auth/register', { name: 'Edge mobiel', email: 'mobile' + stamp + '@e.test', phone: '06' + String(stamp).slice(-8), password: 'geheim123', geboortedatum: '1986-04-04', tier: 'rtg' });
  assert.ok(reg.token);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await ctx.addInitScript(token => { localStorage.setItem('rtg_member_token', token); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, reg.token);
  const page = await ctx.newPage();
  async function tab(name) { const b = page.getByRole('button', { name: 'Toon ' + name, exact: true }); assert.ok(await b.evaluate(e => { const r=e.getBoundingClientRect();return r.top>=0 && r.bottom<=innerHeight+1; }), 'tab altijd binnen viewport'); await b.click(); }
  try {
    await page.goto(srv.base + '/apps/reizen.html'); await page.getByRole('button', { name: 'Open Edge', exact: true }).click();
    await edgeKeuze(page, 'Edge stand', 'werkruimte');
    await tab('Werelden'); await page.getByLabel('Focus op wereld').selectOption('living');
    const living = page.locator('.ds-edgewereld__paneel[data-world="living"]'); await living.waitFor();
    assert.equal(await page.locator('.ds-edgewereld__paneel:visible').count(), 1);
    for (const id of ['travel','work','foundation','living']) {
      await page.getByLabel('Focus op wereld').selectOption(id);
      assert.equal(await page.locator('.ds-edgewereld__paneel:visible').count(), 1);
      assert.equal(await page.locator('.ds-edgewereld__paneel:visible').getAttribute('data-world'), id);
    }
    await living.getByRole('button', { name: 'Notities & Taken', exact: true }).click();
    await living.getByRole('button', { name: 'Werk in Notities & Taken', exact: true }).click();
    assert.equal(ctx.pages().length, 1, 'app vereist geen nieuw tabblad');
    const frame = page.frameLocator('.ds-edgewereld__frame');
    await frame.locator('.ds-kopmenu > summary').click(); await frame.locator('#nieuwLijst').click(); await frame.locator('#ntScrim.open').waitFor();
    await frame.locator('#ntTitel').fill('Mijn onopgeslagen mobiele lijst');
    await tab('Widgets'); assert.equal(await page.locator('.ds-edgewerk__widgets').isVisible(), true);
    assert.equal(await living.isVisible(), false);
    await tab('Rahul & contacten');
    await page.getByRole('textbox', { name: 'Vraag Rahul', exact: true }).fill('Mijn conceptvraag');
    await tab('Werelden'); await page.getByLabel('Focus op wereld').selectOption('travel'); await page.getByLabel('Focus op wereld').selectOption('living');
    assert.equal(await frame.locator('#ntTitel').inputValue(), 'Mijn onopgeslagen mobiele lijst');
    assert.equal(await page.locator('.ds-edgewereld iframe').count(), 1);
    const popupPromise = page.waitForEvent('popup');
    await living.locator('.ds-edgewereld__app:not([hidden])').getByRole('link', { name: 'Apart openen' }).click();
    const popup = await popupPromise; await popup.waitForURL(/notities/); await popup.close();
    for (const viewport of [{ width: 320, height: 568 }, { width: 844, height: 390 }]) {
      await page.setViewportSize(viewport); await tab('Rahul & contacten');
      const input = page.getByRole('textbox', { name: 'Vraag Rahul', exact: true });
      assert.equal(await input.inputValue(), 'Mijn conceptvraag');
      assert.ok(await input.evaluate(e => { const r=e.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight+1; }), 'composer bereikbaar zonder paginascroll');
      await tab('Werelden'); assert.equal(await page.locator('.ds-edgewereld__paneel:visible').count(), 1);
    }
    await page.setViewportSize({ width: 1600, height: 1000 });
    await page.getByRole('button', { name: 'Toon werkblad' }).click();
    assert.equal(await page.locator('.ds-edgewereld__paneel:visible').count(), 0);
    await page.getByLabel('Focus op wereld').selectOption('living');
    assert.equal(await frame.locator('#ntTitel').inputValue(), 'Mijn onopgeslagen mobiele lijst');
  } finally { await ctx.close(); }
});
