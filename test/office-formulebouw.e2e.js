'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stopHard, laadPlaywright, browserOpties, geenBrowser, letOpFouten, maakBetaaldRtgTestaccount } = require('./helper');
const pw = laadPlaywright();
for (const width of [390, 1440]) test('formulebouw ' + width + ': expliciet kiezen, echt rekenen, bewaren, fout herstellen en nieuwere invoer behouden',
  { skip: geenBrowser(pw), timeout: 120000 }, async t => {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-formule-modelvrij-'));
    t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
    const srv = await startServer({ env: { RTG_AI_UIT: '1', SMTP_URL: '', RTG_DATA_DIR: dataDir } });
    let browser, vrij;
    try {
      const call = async (pad, body, token) => {
        const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json',
          ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
        return { status: r.status, ...await r.json() };
      };
      const n = Date.now(), lid = await call('/api/auth/register', { name: 'Formuleproef', email: 'formule' + n + '@example.test',
        phone: '06' + String(n).slice(-8), password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg' });
      assert.ok(lid.token);
      const api = (p, b) => call('/api/kantoorpakket/' + p, b, lid.token);
      assert.equal((await api('maak', { soort: 'blad', titel: 'Nog geen betaald recht' })).status, 403);
      maakBetaaldRtgTestaccount(dataDir, 'formule' + n + '@example.test');
      const doc = await api('maak', { soort: 'blad', titel: 'Exact rekenen' }); assert.equal(doc.status, 200);
      await api('bewaar', { id: doc.id, inhoud: { cellen: { A1: '10', A2: '20', A3: '30' }, rijen: 20, kolommen: 8 } });
      browser = await pw.chromium.launch(browserOpties(pw));
      const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
      const fouten = []; letOpFouten(page, fouten);
      await page.addInitScript(t => { localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_lang', 'nl');
        localStorage.setItem('rtg_cookieinfo_v1', '1'); }, lid.token);
      await page.goto(srv.base + '/apps/office.html', { waitUntil: 'networkidle' });
      await page.evaluate(id => window.RTGOffice.openen(id), doc.id);
      await page.evaluate(() => window.RTGDocs.diep());
      await page.locator('#blad [data-ref="B1"]').click();
      const hulp = async () => { await page.locator('#officeMeer > summary').click(); await page.locator('#regelHulpBtn').click(); };
      await hulp(); assert.equal(await page.locator('#aiOpdracht').inputValue(), 'formule');
      await page.locator('#formuleVan').fill('A1'); await page.locator('#formuleTot').fill('A3');
      await page.locator('#aiVraagBtn').click();
      await page.waitForFunction(() => document.getElementById('aiUit').value === '=SOM(A1:A3)');
      assert.equal((await api('open', { id: doc.id })).inhoud.cellen.B1, undefined, 'voorstel muteert niets');
      await page.locator('#aiToepas').click();
      assert.equal(await page.locator('#blad [data-ref="B1"]').textContent(), '60');
      await page.locator('#editTerug').click(); await page.locator('#nieuwBlad').waitFor();
      assert.equal((await api('open', { id: doc.id })).inhoud.cellen.B1, '=SOM(A1:A3)');
      await page.reload({ waitUntil: 'networkidle' });
      await page.evaluate(id => window.RTGOffice.openen(id), doc.id); await page.evaluate(() => window.RTGDocs.diep());
      assert.equal(await page.locator('#blad [data-ref="B1"]').textContent(), '60');
      await hulp(); await page.locator('#formuleVan').fill('A1'); await page.locator('#formuleTot').fill('BI500');
      const fout = page.waitForResponse(r => r.url().endsWith('/kantoorpakket/ai'));
      await page.locator('#aiVraagBtn').click(); assert.equal((await fout).status(), 422);
      assert.equal(await page.locator('#aiToepas').isVisible(), false);
      assert.equal(await page.locator('#formuleTot').inputValue(), 'BI500');
      await page.locator('#formuleTot').fill('A2');
      let ontvangen; const klaar = new Promise(r => { ontvangen = r; }), wacht = new Promise(r => { vrij = r; });
      await page.route('**/api/kantoorpakket/ai', async route => {
        const response = await route.fetch(); ontvangen(); await wacht; await route.fulfill({ response });
      });
      await page.locator('#aiVraagBtn').click(); await klaar;
      await page.locator('#formuleTot').fill('A3'); vrij();
      await page.waitForResponse(r => r.url().endsWith('/kantoorpakket/ai'));
      assert.equal(await page.locator('#aiToepas').isVisible(), false, 'oud voorstel past niet meer bij nieuwe velden');
      await page.unroute('**/api/kantoorpakket/ai');
      await page.locator('#aiVraagBtn').click();
      await page.waitForFunction(() => document.getElementById('aiUit').value === '=SOM(A1:A3)');
      await page.locator('#formuleBewerking').selectOption('als');
      assert.equal(await page.locator('#aiToepas').isVisible(), false);
      for (const [id, waarde] of Object.entries({ formuleCel: 'A1', formuleDrempel: '10', formuleJa: 'Hoger', formuleNee: 'Niet hoger' }))
        await page.locator('#' + id).fill(waarde);
      await page.locator('#aiVraagBtn').click();
      await page.waitForFunction(() => document.getElementById('aiUit').value === '=ALS(A1>10;"Hoger";"Niet hoger")');
      assert.equal((await api('open', { id: doc.id })).inhoud.cellen.B1, '=SOM(A1:A3)', 'geen stil invoegen');
      assert.deepEqual(fouten, []);
    } finally { if (vrij) vrij(); if (browser) await browser.close(); await stopHard(srv.child); }
  });
