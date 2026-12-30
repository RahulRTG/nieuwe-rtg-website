/* Eén keuze voor Edge, volledige DS-schermen en ingebedde werkbladen. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper');
const pw = laadPlaywright(), skip = geenBrowser(pw);
let srv, browser;
test.before(async () => { if (!skip) { srv = await startServer({ env: { RTG_AI_UIT: '1' } }); browser = await pw.chromium.launch(browserOpties(pw)); } });
test.after(async () => { if (browser) await browser.close(); if (srv) await stop(srv.child); });
test('menu en voet delen voorkeur met tweede tab en ingebed werkblad zonder invoer- of focusverlies', { skip }, async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const page = await ctx.newPage(), ander = await ctx.newPage();
  const fouten = letOpFouten(page, []), andereFouten = letOpFouten(ander, []);
  try {
    await page.goto(srv.base + '/ds/edge-voorbeeld.html');
    await page.evaluate(() => { localStorage.setItem('rtg_ds_weergave', 'rtg'); localStorage.removeItem('rtg.ds.weergave'); });
    await page.reload();
    await page.waitForFunction(() => window.RTGDs?.edgeVoet);
    assert.equal(await page.getAttribute('html', 'data-ds-weergave'), 'rtg');
    assert.deepEqual(await page.evaluate(() => [localStorage.getItem('rtg.ds.weergave'), localStorage.getItem('rtg_ds_weergave')]), ['bordeaux', null]);
    await ander.goto(srv.base + '/ds/edge-voorbeeld.html');
    await ander.waitForFunction(() => window.RTGDs?.edgeVoet);
    await ander.evaluate(() => window.RTGDs.edgeScherm.zet('open'));
    await page.evaluate(() => { const f = document.createElement('iframe'); f.id = 'werkblad'; f.src = '/ds/edge-voorbeeld.html?embed=1'; document.body.appendChild(f); });
    const frame = page.frameLocator('#werkblad');
    await frame.locator('#gezelschap').fill('Drie reizigers');
    await frame.locator('body[data-ds-ready="true"]').waitFor();
    assert.equal(await frame.locator('.ds-edge').count(), 0);
    await page.evaluate(() => window.RTGDs.edgeScherm.zet('balk'));
    await page.locator('.ds-edge__balk [data-ds-edge="menu"]').click();
    await page.getByRole('button', { name: 'Weergave', exact: true }).click();
    await page.locator('.ds-edge__blad [data-ds-weergave-kies="donker"]').click();
    await ander.waitForFunction(() => document.documentElement.dataset.dsWeergave === 'donker');
    await page.waitForFunction(() => document.querySelector('#werkblad').contentDocument.documentElement.dataset.dsWeergave === 'donker');
    assert.equal(await ander.locator('[data-ds-weergave-kies="donker"]').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-ds-weergave-kies')), 'donker');
    assert.equal(await frame.locator('#gezelschap').inputValue(), 'Drie reizigers');
    assert.equal(await frame.locator('body').evaluate(n => getComputedStyle(n).backgroundColor), await page.locator('body').evaluate(n => getComputedStyle(n).backgroundColor));
    await ander.locator('[data-ds-weergave-kies="rtg"]').click();
    await page.waitForFunction(() => document.documentElement.dataset.dsWeergave === 'rtg');
    assert.equal(await page.locator('.ds-edge__blad [data-ds-weergave-kies="rtg"]').getAttribute('aria-pressed'), 'true');
    await page.reload();
    assert.equal(await page.getAttribute('html', 'data-ds-weergave'), 'rtg');
    assert.equal(await page.locator('.ds-edge').count(), 1);
    assert.deepEqual(fouten, []); assert.deepEqual(andereFouten, []);
  } finally { await ctx.close(); }
});
