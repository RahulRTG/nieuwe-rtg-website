/* Werk OS op de installatie van een SYNTHETISCHE instelling, in een echte browser: één knop,
   de provider van de bank, en binnen. Draai los: node --test test/eigen-instelling.e2e.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { letOpFouten, laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const pw = laadPlaywright();
test('inloggen met de identiteit van de bank, en er helemaal weer uit', { skip: geenBrowser(pw), timeout: 120000 }, async () => {
  const f = await require('./lib/eigen-instelling')(); let browser;
  try {
    browser = await pw.chromium.launch(browserOpties(pw)); const fouten = [];
    const p = await (await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })).newPage(); letOpFouten(p, fouten);
    await p.addInitScript(() => localStorage.setItem('rtg_cookieinfo_v1', '1'));
    await p.goto(f.base + '/', { waitUntil: 'domcontentloaded' });
    assert.match(p.url(), /\/apps\/werk\.html$/, 'de voordeur is Werk OS');
    const knop = p.locator('[data-instelling]'); await knop.waitFor({ timeout: 15000 });
    assert.equal(await knop.innerText(), 'Inloggen via Synthetische Proefbank');
    assert.equal(await p.locator('#iToken').isVisible(), false, 'geen RTG-sleutelveld');
    if (process.env.BANKINGOS_BEELD) await p.screenshot({ path: process.env.BANKINGOS_BEELD + '/instelling.png' });
    const r = await f.terug('proefbank'); await p.goto(f.base + r.naar, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => !document.getElementById('inhoud').hidden, null, { timeout: 15000 });
    assert.doesNotMatch(p.url(), /sso=/, 'het bewijs blijft niet in de adresbalk staan');
    const token = await p.evaluate(() => localStorage.getItem('rtg_member_token')); assert.ok(token);
    const uit = p.waitForResponse(x => x.url().endsWith('/api/logout')); await p.evaluate(() => document.getElementById('inlogUit').click()); assert.equal((await uit).status(), 200);
    assert.equal(await p.evaluate(() => localStorage.getItem('rtg_member_token')), null);
    assert.equal((await f.api('/api/bedrijf/mijn', {}, token)).status, 401, 'de sessie is ook op de server weg');
    assert.deepEqual(fouten, []);
  } finally { if (browser) await browser.close(); await f.sluit(); }
});
