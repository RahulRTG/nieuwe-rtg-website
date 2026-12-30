/* Een laat bronantwoord mag het inmiddels gekozen aanbod niet overschrijven. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const h = require('./helper'), pw = h.laadPlaywright();
test('reisregels blijven bij de gekozen reis wanneer antwoorden omgekeerd arriveren', { skip: h.geenBrowser(pw), timeout: 90000 }, async () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-widget-wijzer-'));
  let srv, browser;
  try {
    srv = await h.startServer({ env: { RTG_DATA_DIR: map, SMTP_URL: '', RTG_EXTERNE_AI_UIT: '1' } });
    const email = 'wijzer-' + Date.now() + '@voorbeeld.test';
    const r = await fetch(srv.base + '/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Wijzerproef', email, phone: '0612345678', password: 'Reisproef123!', geboortedatum: '1980-01-01', pasApp: 'rtg' }) });
    assert.equal(r.status, 200); const token = (await r.json()).token;
    h.maakBetaaldRtgTestaccount(map, email);
    browser = await pw.chromium.launch(h.browserOpties(pw));
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    await ctx.addInitScript(t => { localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_cookieinfo_v1', '1'); localStorage.setItem('rtg_lang', 'nl'); }, token);
    const page = await ctx.newPage(), fouten = h.letOpFouten(page, []);
    let release, started, n = 0;
    const begonnen = new Promise(r => { started = r; });
    const wacht = new Promise(r => { release = r; });
    await page.route('**/api/reis/wijzer', async route => {
      const nr = ++n, response = await route.fetch();
      const body = await response.json(); body.naam = nr === 1 ? 'Oude bron' : 'Actuele bron';
      if (nr === 1) { started(); await wacht; }
      await route.fulfill({ response, json: body });
    });
    await page.goto(srv.base + '/apps/reisbureau.html');
    const kaarten = page.locator('#lijst [data-id]'); await kaarten.first().waitFor();
    assert.ok(await kaarten.count() >= 2);
    await kaarten.nth(0).click(); await begonnen;
    await page.locator('#bladTerug').click(); await kaarten.nth(1).click();
    await page.getByText('Actuele bron', { exact: true }).waitFor();
    const oud = page.waitForResponse(async response => {
      if (!response.url().endsWith('/api/reis/wijzer')) return false;
      try { return (await response.json()).naam === 'Oude bron'; } catch (e) { return false; }
    });
    release(); await oud;
    // De fetch-body en zijn render-microtasks laten afronden, zonder vaste slaaptijd.
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    assert.match(await page.locator('#bladRegels').innerText(), /Actuele bron/);
    assert.doesNotMatch(await page.locator('#bladRegels').innerText(), /Oude bron/);
    assert.deepEqual(fouten, []); await ctx.close();
  } finally { if (browser) await browser.close(); if (srv) h.stop(srv.child); fs.rmSync(map, { recursive: true, force: true }); }
});
