'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { randomUUID } = require('node:crypto'), h = require('./helper'), pw = h.laadPlaywright();
test('vakmanconcept en website-ingang blijven bedienbaar op telefoon en desktop',
  { skip: h.geenBrowser(pw), timeout: 120000 }, async t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-vakman-scherm-'));
    const srv = await h.startServer({ env: { RTG_DATA_DIR: dir, OFFICE_CODE: 'VAKMANSCHERM', SMTP_URL: '' } });
    let browser;
    try {
      const api = async (pad, body, token) => (await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) })).json();
      const office = (await api('/api/office/login', { code: 'VAKMANSCHERM' })).token;
      const r = await api('/api/aanmelding/aanvraag', { idem: randomUUID(), pas: 'rtg', naam: 'Scherm Vakman', contact: 'scherm@voorbeeld.test', bedrijf: { naam: 'Scherm Bouw', type: 'bouw', plaats: 'Haarlem', behoeften: [] } });
      const id = r.ontvangst.aanvraagId;
      await api('/api/aanmelding/beslis', { id, besluit: 'geaccepteerd', notitie: 'Rahul Imran Ismail' }, office);
      const { zaak } = await api('/api/aanmelding/termijn-voldaan', { id, maand: 1 }, office);
      const baas = (await api('/api/supplier/login', { code: zaak.code, staffId: zaak.staffId, pin: zaak.pin })).token;
      const lid = (await api('/api/login', { tier: 'business' })).token;
      browser = await pw.chromium.launch(h.browserOpties(pw));
      for (const width of [390, 1440]) await t.test('breedte ' + width, async () => {
        const context = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block' });
        await context.addInitScript(({ lid, baas }) => {
          localStorage.setItem('rtg_member_token', lid); localStorage.setItem('rtg_sup_token', baas);
          localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1');
        }, { lid, baas });
        const page = await context.newPage(), errors = []; h.letOpFouten(page, errors);
        if (width === 390) {
          await page.goto(srv.base + '/apps/zaakweb.html', { waitUntil: 'domcontentloaded' });
          await page.locator('#vakmanConcept').click();
          await page.waitForFunction(() => document.querySelector('#stand')?.textContent.includes('Offline'));
          await page.locator('#aan').click();
          await page.getByRole('link', { name: 'Bekijk in de RTG-browser' }).waitFor();
        }
        const sites = await api('/api/supplier/site/mijn', {}, baas);
        await page.goto(srv.base + '/apps/browser.html?adres=' + encodeURIComponent(sites.lijst[0].adres), { waitUntil: 'domcontentloaded' });
        await page.getByRole('link', { name: 'Bespreek uw klus', exact: true }).click();
        await page.locator('#aWat').fill('Schermproef isolatie ' + width);
        assert.equal(await page.locator('#aGenre').inputValue(), 'bouw');
        await page.locator('#aPlek').fill('Haarlem'); await page.locator('#aBudget').fill('3000');
        await page.locator('#aPlaats').click();
        await page.locator('#aanvragen').getByRole('heading', { name: 'Schermproef isolatie ' + width, exact: true }).waitFor();
        await page.reload({ waitUntil: 'domcontentloaded' });
        await page.locator('#aanvragen').getByRole('heading', { name: 'Schermproef isolatie ' + width, exact: true }).waitFor();
        assert.deepEqual(errors, []); await context.close();
      });
    } finally { if (browser) await browser.close(); await h.stopHard(srv.child); fs.rmSync(dir, { recursive: true, force: true }); }
  });
