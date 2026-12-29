/* SHARED ASSETS OP HET KANTOORSCHERM: tot 29 december 2026 konden leden een
   ticket aanvragen en terug verkopen, maar had het kantoor er geen scherm voor.
   Draai los: node --test test/assets-kantoor.e2e.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { startServer, stop, letOpFouten, laadPlaywright, browserOpties, geenBrowser, kantoorAlsPersoon } = require('./helper');
const pw = laadPlaywright();

test('het kantoor beslist over een aanvraag; op de gedeelde code kan dat niet', { skip: geenBrowser(pw) }, async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-ak-'));
  const srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP, OFFICE_CODE: 'RTG-OFFICE' } });
  let browser;
  const api = (pad, body, t) => fetch(srv.base + '/api/' + pad, { method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: 'Bearer ' + t } : {}) },
    body: JSON.stringify(body || {}) }).then(r => r.json());
  try {
    const lid = (await api('login', { tier: 'rtg' })).token;
    const villa = (await api('assets', {}, lid)).assets.find(a => a.soort === 'villa');
    const vraag = async idem => (await api('asset/koop', { assetId: villa.id, smaak: 'access', aantal: 1, idem }, lid)).aanvraag.id;
    const een = await vraag('een'), twee = await vraag('twee');
    const code = (await api('office/login', { code: 'RTG-OFFICE' })).token;
    const opNaam = await kantoorAlsPersoon(srv.base, 'RTG-OFFICE');
    browser = await pw.chromium.launch(browserOpties(pw));
    const fouten = [], gezegd = [];
    const open = async token => {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
      await ctx.addInitScript(t => { localStorage.setItem('rtg_office_token', t); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, token);
      const page = await ctx.newPage();
      page.on('dialog', d => { gezegd.push(d.message()); d.accept('Past niet bij dit object'); });
      await page.goto(srv.base + '/apps/backoffice.html', { waitUntil: 'domcontentloaded' });
      await page.locator('[data-sa="' + een + '"], [data-sa="' + twee + '"]').first().waitFor({ state: 'attached', timeout: 20000 });
      if (!await page.locator('#sharedAssets').isVisible()) await page.locator('.panel', { has: page.locator('#sharedAssets') }).locator('h2').click();
      return page;
    };
    const stand = async id => (await api('asset/aanvragen', {}, lid)).aanvragen.find(a => a.id === id).status;
    const gedeeld = await open(code);
    await Promise.all([gedeeld.waitForEvent('dialog', { timeout: 15000 }), gedeeld.click('[data-sa="' + een + '"] [data-sadoe="goedgekeurd"]')]);
    assert.match(gezegd.join(' '), /op naam/);
    assert.equal(await stand(een), 'aangevraagd');

    const page = await open(opNaam); letOpFouten(page, fouten);
    if (process.env.AK_BEELD) { await page.locator('#sharedAssets').scrollIntoViewIfNeeded(); await page.locator('.panel', { has: page.locator('#sharedAssets') }).screenshot({ path: process.env.AK_BEELD }); }
    await page.click('[data-sa="' + een + '"] [data-sadoe="goedgekeurd"]');
    await page.locator('[data-sa="' + een + '"]').waitFor({ state: 'detached', timeout: 10000 });
    await page.click('[data-sa="' + twee + '"] [data-sadoe="afgewezen"]');
    await page.locator('[data-sa="' + twee + '"]').waitFor({ state: 'detached', timeout: 10000 });
    assert.deepEqual([await stand(een), await stand(twee)], ['goedgekeurd', 'afgewezen']);
    assert.match(await page.textContent('#sharedAssets'), /Geen open aanvragen/);
    assert.deepEqual(fouten, [], 'geen scriptfouten');
  } finally {
    if (browser) await browser.close();
    stop(srv.child); fs.rmSync(TMP, { recursive: true, force: true });
  }
});
