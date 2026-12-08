'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { startServer, stopHard, laadPlaywright, browserOpties, geenBrowser, letOpFouten, edgeBediening } = require('./helper');
const pw = laadPlaywright();
for (const width of [390, 1440]) test('modelvrije rolcontrole ' + width + ': datum kiezen, bronwijziging en laat antwoord',
  { skip: geenBrowser(pw), timeout: 120000 }, async () => {
    const srv = await startServer({ env: { RTG_AI_UIT: '1', SMTP_URL: '' } });
    let browser, vrij = () => {};
    try {
      const call = async (pad, body, token) => {
        const r = await fetch(srv.base + '/api/' + pad, { method: 'POST', headers: { 'Content-Type': 'application/json',
          ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
        return { status: r.status, ...await r.json() };
      };
      const roster = await call('supplier/roster', { code: 'RIJK' });
      const manager = roster.staff.find(x => x.role === 'manager');
      const login = await call('supplier/login', { code: 'RIJK', staffId: manager.id, pin: '1234' }); assert.ok(login.token);
      const api = (p, b) => call('overheid/' + p, b, login.token);
      const datum = '2030-05-07';
      const zaak = await api('rb/zaak', { type: 'civiel', titel: 'Bronzaak rolcontrole', eiser: 'Testpartij', verweerder: 'Testpartij B' });
      assert.equal(zaak.status, 200);
      assert.equal((await api('rb/zitting', { ref: zaak.zaak.ref, datum, tijd: '10:00', zaal: 'Zittingszaal A' })).status, 200);
      browser = await pw.chromium.launch(browserOpties(pw));
      const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
      const fouten = []; letOpFouten(page, fouten);
      await page.addInitScript(t => { localStorage.setItem('rtg_werk_rijk', t); localStorage.setItem('rtg_lang', 'nl');
        localStorage.setItem('rtg_cookieinfo_v1', '1'); }, login.token);
      await page.goto(srv.base + '/apps/rechtbank.html', { waitUntil: 'networkidle' });
      await page.locator('#rolDatum').fill(datum);
      const klik = async (status = 200) => {
        const antwoord = page.waitForResponse(r => r.url().endsWith('/overheid/rb/ai'));
        await page.locator('#rolControle').click();
        const response = await antwoord; assert.equal(response.status(), status);
        const r = await response.json();
        await page.waitForFunction(() => document.querySelector('#rolControleUit').textContent !== 'Rolcontrole ophalen…');
        return r;
      };
      const voor = await api('rb/zaken');
      const r = await klik(); assert.equal(r.ai, false); assert.equal(r.handmatig, false);
      assert.equal(r.tellingen.zittingen, 1); assert.equal(r.tellingen.klaarzettenNietBevestigd, 1);
      assert.match(await page.locator('#rolControleUit').innerText(), /Klaarzetten niet bevestigd/);
      assert.doesNotMatch(await page.locator('#rolControleUit').innerText(), /Testpartij|Bronzaak/);
      assert.deepEqual(await api('rb/zaken'), voor);
      assert.equal((await api('pda/klaarzet', { ref: zaak.zaak.ref })).status, 200);
      assert.equal((await klik()).tellingen.klaarzettenNietBevestigd, 0, 'geen oud antwoord na menselijke bronwijziging');
      await page.locator('#rolDatum').fill(''); await klik(422);
      await page.locator('#rolDatum').fill(datum); assert.equal((await klik()).tellingen.zittingen, 1);
      let ontvangen; const ontvangenP = new Promise(r => { ontvangen = r; });
      const wacht = new Promise(r => { vrij = r; });
      await page.route('**/api/overheid/rb/ai', async route => {
        const response = await route.fetch(); ontvangen(); await wacht; await route.fulfill({ response });
      }, { times: 1 });
      await page.locator('#rolControle').click(); await ontvangenP;
      await page.locator('#rolDatum').fill('2030-05-08');
      const tweede = await klik(); assert.equal(tweede.tellingen.zittingen, 0);
      const oudAf = page.waitForResponse(x => x.url().endsWith('/overheid/rb/ai') && x.request().postDataJSON().datum === datum);
      vrij(); await (await oudAf).finished();
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.match(await page.locator('#rolControleUit').innerText(), /2030-05-08/);
      assert.doesNotMatch(await page.locator('#rolControleUit').innerText(), /2030-05-07/);
      await page.reload({ waitUntil: 'networkidle' }); await page.locator('#rolDatum').fill(datum);
      assert.equal((await klik()).tellingen.klaarzettenNietBevestigd, 0);
      let begonnen; const begonnenP = new Promise(r => { begonnen = r; });
      const wachtLogout = new Promise(r => { vrij = r; });
      await page.route('**/api/overheid/rb/ai', async route => {
        const response = await route.fetch(); begonnen(); await wachtLogout; await route.fulfill({ response });
      }, { times: 1 });
      await page.locator('#rolControle').click(); await begonnenP;
      if (await page.locator('#wissel').isVisible()) await page.locator('#wissel').click();
      else await edgeBediening(page, 'Wissel');
      const laatste = page.waitForResponse(x => x.url().endsWith('/overheid/rb/ai'));
      vrij(); await (await laatste).finished();
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.equal(await page.locator('#rolControleUit').textContent(), '', 'afmelden wist ook het lopende resultaat');
      assert.deepEqual(fouten, []); await page.close();
    } finally { vrij(); if (browser) await browser.close(); await stopHard(srv.child); }
  });
