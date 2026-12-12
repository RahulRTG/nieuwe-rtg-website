/* Schermbewijs: een maker stelt de echte afspraak voor in Samenwerken. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper');
const pw = laadPlaywright();
test('dossier is bereikbaar, formulier schrijft en afschrift is downloadbaar', { skip: geenBrowser(pw) }, async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-makers-scherm-'));
  const srv = await startServer({ env: { RTG_DATA_DIR: tmp, SMTP_URL: '' } });
  let browser, page;
  async function post(pad, data, token) {
    const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(data || {}) });
    return r.json();
  }
  async function login(code) {
    const roster = await post('/api/supplier/roster', { code });
    return (await post('/api/supplier/login', { code, staffId: roster.staff.find(s => s.role === 'manager').id, pin: '1234' })).token;
  }
  try {
    const maker = await login('LUMINA'), klant = await login('KIKUNOI');
    const voorstel = await post('/api/supplier/samenwerking/voorstel', { naarCode: 'KIKUNOI', bericht: 'Premièreproductie' }, maker);
    await post('/api/supplier/samenwerking/beslis', { id: voorstel.id, actie: 'accepteren' }, klant);
    browser = await pw.chromium.launch(browserOpties(pw));
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block' });
    await ctx.addInitScript(t => { localStorage.setItem('rtg_sup_token', t); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, maker);
    page = await ctx.newPage(); const fouten = letOpFouten(page, []);
    await page.goto(srv.base + '/apps/leverancier.html?sector=creator', { waitUntil: 'domcontentloaded' });
    await page.locator('.wos-grid button[aria-label="Samenwerken"]').click();
    await page.locator('#swWrap .tt-h').filter({ hasText: 'Productiedossiers' }).click();
    await page.locator('#swWrap details.mitem').filter({ hasText: 'Premièreproductie' }).locator('summary').first().click({ timeout: 15000 });
    await page.getByText('Afspraak opstellen', { exact: true }).click();
    const form = page.locator('[data-swd-form="afspraak"]');
    await form.locator('[name="doel"]').fill('Film en soundtrack opleveren');
    await form.locator('[name="afspraak"]').fill('Eén montage en één revisie, goedkeuring door opdrachtgever.');
    await form.locator('[name="kanalen"]').fill('Eigen website');
    await form.locator('[name="gebied"]').fill('Nederland');
    await form.locator('[name="credits"]').fill('Lumina - film en muziek');
    await form.locator('[name="bronverklaring"]').fill('Eigen bronnen; verklaring van maker.');
    const geschreven = page.waitForResponse(r => r.url().endsWith('/api/supplier/samenwerking/mijn') && r.request().method() === 'POST');
    await form.getByRole('button', { name: 'Versie voorstellen' }).click();
    await geschreven;
    await page.getByRole('heading', { name: 'Afspraakversie 1', includeHidden: true }).waitFor({ state: 'attached' });
    const samenvatting = page.locator('#swWrap details.mitem').filter({ hasText: 'Premièreproductie' }).locator('summary').first();
    if (!await samenvatting.isVisible()) await page.locator('#swWrap .tt-h').filter({ hasText: 'Productiedossiers' }).click();
    await samenvatting.click();
    await page.getByRole('heading', { name: 'Afspraakversie 1' }).waitFor();
    assert.match(await page.locator('#swWrap').textContent(), /geen onafhankelijke verificatie/);
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Dossier downloaden' }).click();
    assert.equal((await download).suggestedFilename(), 'rtg-samenwerking.json');
    for (const width of [390, 820, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      const maten = await page.evaluate(() => ({ inhoud: document.documentElement.scrollWidth, venster: innerWidth }));
      assert.ok(maten.inhoud <= maten.venster + 1, 'geen horizontale overloop op ' + width);
    }
    assert.deepEqual(fouten, []);
    await ctx.close();
  } catch (e) {
    if (page) {
      await page.screenshot({ path: path.join(tmp, 'scherm.png') });
      console.error('Schermproef:', tmp, await page.locator('.view.active').evaluateAll(xs => xs.map(x => x.dataset.view)));
      console.error(await page.locator('body').innerText());
    }
    throw e;
  } finally { if (browser) await browser.close(); stop(srv.child); }
});
