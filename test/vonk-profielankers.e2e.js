'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stopHard, browserOpties, geenBrowser } = require('./helper');
const { laadBrowser } = require('./browser');
const { haalGekeurdProeflid, opslagVoor } = require('../scripts/lib/proefsessies');
const { maakContext } = require('../scripts/appwerkt');
const pw = laadBrowser();
test('Vonk behoudt profielinvoer bij onderdeelankers en Terug en heropent een bewaard profiel via zijn anker',
  { skip: geenBrowser(pw), timeout: 60000 }, async () => {
    const data = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-vonk-ankers-'));
    let srv, browser;
    try {
      srv = await startServer({ env: { RTG_DATA_DIR: data, SMTP_URL: '', DATABASE_URL: '', PG_URL: '' } });
      const lid = await haalGekeurdProeflid(srv.base, { betaaldeTestDatamap: data });
      assert.equal(lid.ok, true, lid.reden);
      browser = await pw.chromium.launch(browserOpties(pw));
      const ctx = await maakContext(browser, opslagVoor({ lid: lid.sessie }));
      const page = await ctx.newPage();
      await page.goto(srv.base + '/apps/vonk.html#profiel');
      await page.locator('#pOver').fill('Mijn onopgeslagen introductie');
      await page.locator('.vonk-passport-nav a[href="#passport-zoek"]').click();
      await page.waitForFunction(() => location.hash === '#passport-zoek');
      assert.equal(await page.locator('#pOver').count(), 1, 'een profielanker mag het profiel niet vervangen');
      assert.equal(await page.locator('#pOver').inputValue(), 'Mijn onopgeslagen introductie');
      await page.goBack();
      await page.waitForFunction(() => location.hash === '#profiel');
      assert.equal(await page.locator('#pOver').inputValue(), 'Mijn onopgeslagen introductie',
        'Terug vanaf een profielanker bewaart de invoer in dezelfde weergave');
      const antwoord = page.waitForResponse(r => r.url().endsWith('/api/vonk/profiel') && r.request().method() === 'POST');
      await page.locator('#pBewaar').click();
      assert.equal((await antwoord).status(), 200);
      await page.waitForFunction(() => document.querySelector('#pOver')?.value === 'Mijn onopgeslagen introductie');
      await page.goto(srv.base + '/apps/vonk.html#passport-privacy');
      await page.reload();
      await page.locator('#pOver').waitFor();
      assert.equal(await page.locator('#pOver').inputValue(), 'Mijn onopgeslagen introductie');
      await ctx.close();
    } finally { if(browser) await browser.close(); if(srv) await stopHard(srv.child);fs.rmSync(data,{recursive:true,force:true}); }
  });
