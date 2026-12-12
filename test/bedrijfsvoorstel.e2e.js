'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startServer, stop, laadPlaywright, browserOpties, letOpFouten } = require('./helper');
test('manager vergelijkt bedrijfsactiviteiten op het echte beheerscherm zonder activatie', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-dna-scherm-'));
  let srv, browser;
  try {
    srv = await startServer({ env: { RTG_DATA_DIR: tmp, SMTP_URL: '' } });
    const api = async (pad, body, token) => {
      const r = await fetch(srv.base + pad, { method: 'POST', headers: {
        'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {})
      }, body: JSON.stringify(body) });
      assert.equal(r.status, 200);
      return r.json();
    };
    const roster = await api('/api/supplier/roster', { code: 'KIKUNOI' });
    const man = roster.staff.find(s => s.role === 'manager');
    const login = await api('/api/supplier/login', { code: 'KIKUNOI', staffId: man.id, pin: '1234' });
    const voor = await api('/api/supplier/werkvormen', {}, login.token);
    const pw = laadPlaywright();
    assert.ok(pw, 'een werkende browser is vereist');
    browser = await pw.chromium.launch(browserOpties(pw));
    const page = await browser.newPage();
    const fouten = []; letOpFouten(page, fouten);
    await page.addInitScript(token => {
      localStorage.setItem('rtg_sup_token', token);
      localStorage.setItem('rtg_lang', 'nl');
      localStorage.setItem('rtg_cookieinfo_v1', '1');
    }, login.token);
    await page.goto(srv.base + '/apps/leverancier.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.wos-grid .wos-app[aria-label="Beheer"]', { state: 'visible', timeout: 20000 });
    await page.click('.wos-grid .wos-app[aria-label="Beheer"]');
    await page.waitForSelector('[data-dna-open]', { state: 'visible', timeout: 20000 });
    await page.click('[data-dna-open]');
    await page.waitForSelector('[name="werkvorm"][value="vervoer"]', { state: 'visible' });
    await page.check('[name="werkvorm"][value="vervoer"]');
    await page.click('[data-dna-form] button[type="submit"]');
    await page.waitForFunction(() => /Voorstel, niets geactiveerd/.test(document.querySelector('[data-dna-resultaat]').textContent));
    const tekst = await page.locator('[data-dna-resultaat]').textContent();
    assert.match(tekst, /Vervoer & ritten/);
    assert.match(tekst, /niet beoordeeld/);
    assert.deepEqual(await api('/api/supplier/werkvormen', {}, login.token), voor);
    await page.uncheck('[name="werkvorm"][value="vervoer"]');
    assert.match(await page.locator('[data-dna-resultaat]').textContent(), /Vergelijk opnieuw/);
    // Houd een werkelijk serverantwoord tegen terwijl de manager verder kiest.
    // De oude keuze mag de nieuwere invoer niet alsnog als actueel presenteren.
    let vrijgeven, ontvangen;
    const wacht = new Promise(resolve => { vrijgeven = resolve; });
    const onderweg = new Promise(resolve => { ontvangen = resolve; });
    await page.route('**/api/supplier/werkvormen/voorstel', async route => {
      const antwoord = await route.fetch();
      ontvangen();
      await wacht;
      await route.fulfill({ response: antwoord });
    }, { times: 1 });
    await page.check('[name="werkvorm"][value="vervoer"]');
    await page.click('[data-dna-form] button[type="submit"]');
    await onderweg;
    await page.uncheck('[name="werkvorm"][value="vervoer"]');
    const laatAntwoord = page.waitForResponse('**/api/supplier/werkvormen/voorstel');
    vrijgeven();
    await (await laatAntwoord).finished();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.match(await page.locator('[data-dna-resultaat]').textContent(), /Vergelijk opnieuw/);
    await page.click('[data-dna-form] button[type="submit"]');
    await page.waitForFunction(() => /Voorstel, niets geactiveerd/.test(document.querySelector('[data-dna-resultaat]').textContent));
    assert.match(await page.locator('[data-dna-resultaat]').textContent(), /Activiteiten erbij: geen/);
    assert.deepEqual(await api('/api/supplier/werkvormen', {}, login.token), voor);
    assert.deepEqual(fouten, []);
  } finally {
    if (browser) await browser.close();
    if (srv) await stop(srv.child);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
