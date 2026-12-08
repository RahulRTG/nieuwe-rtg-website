'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { startServer, stopHard, elevateTier, laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper');
const pw = laadPlaywright();
for (const width of [390, 1440]) test('bureau-overzicht ' + width + ': echte bronregels, herstel en late antwoorden',
  { skip: geenBrowser(pw), timeout: 120000 }, async () => {
    const srv = await startServer({ env: { RTG_AI_UIT: '1', SMTP_URL: '' } });
    let browser, vrij;
    try {
      const call = async (pad, body, token) => {
        const r = await fetch(srv.base + '/api/' + pad, { method: 'POST', headers: { 'Content-Type': 'application/json',
          ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
        return { status: r.status, ...await r.json() };
      };
      const n = Date.now(), lid = await call('auth/register', { name: 'Kantoorproef', email: 'bureau' + n + '@example.test',
        phone: '06' + String(n).slice(-8), password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg' });
      assert.ok(lid.token);
      const office = await call('office/login', { code: 'RTG-OFFICE' });
      await elevateTier(srv.base, lid.token, 'lifestyle', office.token);
      const api = (p, b) => call('member/bureau/' + p, b, lid.token);
      const zaak = await api('zaak/open', { idem: 'bureau-modelvrij', titel: 'Zichtbare proefzaak', soort: 'bijzonder', domein: 'gelegenheden' });
      assert.equal(zaak.status, 200);
      const voor = await api('zaken');
      browser = await pw.chromium.launch(browserOpties(pw));
      const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
      const fouten = []; letOpFouten(page, fouten);
      await page.addInitScript(t => { localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_lang', 'nl');
        localStorage.setItem('rtg_cookieinfo_v1', '1'); }, lid.token);
      await page.goto(srv.base + '/apps/lifestyle.html', { waitUntil: 'networkidle' });
      const klik = async () => {
        const r = page.waitForResponse(r => r.url().endsWith('/bureau/ai'));
        await page.locator('#aiFeiten').click(); assert.equal((await r).status(), 200);
        await page.waitForFunction(() => document.querySelector('#aiUit').textContent.includes('Automatisch zonder AI'));
      };
      await klik();
      assert.match(await page.locator('#aiUit').textContent(), /Zichtbare proefzaak/);
      assert.match(await page.locator('#aiUit').textContent(), /niets aangevraagd of bevestigd/);
      assert.deepEqual(await api('zaken'), voor);
      await page.reload({ waitUntil: 'networkidle' }); await klik();
      assert.match(await page.locator('#aiUit').textContent(), /Zichtbare proefzaak/);
      let ontvangen; const klaar = new Promise(r => { ontvangen = r; }), wacht = new Promise(r => { vrij = r; });
      await page.route('**/api/member/bureau/ai', async route => {
        const response = await route.fetch();
        if (route.request().postDataJSON().opdracht) { ontvangen(); await wacht; }
        await route.fulfill({ response });
      });
      await page.locator('#aiFeiten').click(); await klaar;
      await page.locator('#aiV').fill('Regel een tafel voor mij'); await page.locator('#aiK').click();
      await page.waitForFunction(() => document.querySelector('#aiUit').textContent.includes('AI-vrije werkkaart'));
      const oud = page.waitForResponse(r => r.url().endsWith('/bureau/ai') && r.request().postDataJSON().opdracht);
      vrij(); await oud;
      assert.match(await page.locator('#aiUit').textContent(), /AI-vrije werkkaart/);
      await page.unroute('**/api/member/bureau/ai'); await klik();
      assert.deepEqual(await api('zaken'), voor);
      assert.deepEqual(fouten, []);
    } finally { if (vrij) vrij(); if (browser) await browser.close(); await stopHard(srv.child); }
  });
