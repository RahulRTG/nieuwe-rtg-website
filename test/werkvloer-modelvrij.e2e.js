'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { startServer, stopHard, laadPlaywright, browserOpties, geenBrowser, letOpFouten, edgeBediening } = require('./helper');
const pw = laadPlaywright();
for (const width of [390, 1440]) test('modelvrije werkvloer ' + width + ': tien werkplekken, herstel en late antwoorden',
  { skip: geenBrowser(pw), timeout: 180000 }, async () => {
    const srv = await startServer({ env: { RTG_AI_UIT: '1', SMTP_URL: '' } });
    let browser, vrij = () => {};
    try {
      const call = async (pad, body, token) => {
        const r = await fetch(srv.base + '/api/' + pad, { method: 'POST', headers: { 'Content-Type': 'application/json',
          ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
        return { status: r.status, ...await r.json() };
      };
      browser = await pw.chromium.launch(browserOpties(pw));
      for (const [code, app, prefix, rollen] of [
        ['LUCHT', 'luchthaven', 'lucht', ['vluchtleiding', 'platform', 'toren', 'bagage', 'security', 'vip', 'lounge']],
        ['KMAR', 'marechaussee', 'kmar', ['grens', 'patrouille', 'incidenten']]
      ]) {
        const roster = await call('supplier/roster', { code });
        const manager = roster.staff.find(x => x.role === 'manager');
        const login = await call('supplier/login', { code, staffId: manager.id, pin: '1234' }); assert.ok(login.token);
        const api = (p, b) => call(prefix + '/' + p, b, login.token);
        const voor = await api('cockpit');
        const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
        const fouten = []; letOpFouten(page, fouten);
        await page.addInitScript(({ token, code }) => { localStorage.setItem('rtg_werk_' + code.toLowerCase(), token);
          localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, { token: login.token, code });
        const url = srv.base + '/apps/' + app + '.html';
        await page.goto(url, { waitUntil: 'networkidle' });
        const klik = async () => {
          const antwoord = page.waitForResponse(r => r.url().endsWith('/api/' + prefix + '/ai'));
          await page.locator('#aiFeiten').click();
          const response = await antwoord; assert.equal(response.status(), 200);
          const r = await response.json(); assert.equal(r.ai, false); assert.equal(r.handmatig, false);
          for (const [k, n] of Object.entries(r.tellingen)) assert.equal(n, voor[k]);
          await page.waitForFunction(() => document.querySelector('#aiA').textContent.includes('Automatisch zonder AI'));
          return r;
        };
        for (const rol of rollen) {
          await page.locator('[data-rol="' + rol + '"]').click();
          await klik(); assert.match(await page.locator('#aiA').innerText(), /Oefengegevens/);
          await page.locator('#terug').click();
        }
        assert.deepEqual(await api('cockpit'), voor, 'de tien werkplekken wijzigen geen bronstand');
        await page.locator('[data-rol="' + rollen[0] + '"]').click();
        await page.route('**/api/' + prefix + '/ai', route => route.abort('failed'), { times: 1 });
        await page.locator('#aiFeiten').click();
        await page.waitForFunction(() => document.querySelector('#aiA').textContent !== 'Een ogenblik…');
        assert.doesNotMatch(await page.locator('#aiA').innerText(), /Automatisch zonder AI/); await klik();
        let ontvangen; const ontvangenP = new Promise(r => { ontvangen = r; });
        const wacht = new Promise(r => { vrij = r; });
        await page.route('**/api/' + prefix + '/ai', async route => {
          const response = await route.fetch(); ontvangen(); await wacht; await route.fulfill({ response });
        }, { times: 1 });
        await page.locator('#aiV').fill('Controleer bestaande bronnen'); await page.locator('#aiK').click(); await ontvangenP;
        await page.locator('#aiV').fill('Mijn nieuwere eigen vraag'); await klik();
        const oudAf = page.waitForResponse(r => r.url().endsWith('/api/' + prefix + '/ai') && !!r.request().postDataJSON().vraag);
        vrij(); await (await oudAf).finished();
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        assert.match(await page.locator('#aiA').innerText(), /Automatisch zonder AI/);
        assert.equal(await page.locator('#aiV').inputValue(), 'Mijn nieuwere eigen vraag');
        await page.reload({ waitUntil: 'networkidle' }); await page.locator('[data-rol="' + rollen[0] + '"]').click(); await klik();
        let begonnen; const begonnenP = new Promise(r => { begonnen = r; });
        const wachtUit = new Promise(r => { vrij = r; });
        await page.route('**/api/' + prefix + '/ai', async route => {
          const response = await route.fetch(); begonnen(); await wachtUit; await route.fulfill({ response });
        }, { times: 1 });
        await page.locator('#aiFeiten').click(); await begonnenP;
        if (await page.locator('#wissel').isVisible()) await page.locator('#wissel').click(); else await edgeBediening(page, 'Wissel');
        const laatste = page.waitForResponse(r => r.url().endsWith('/api/' + prefix + '/ai'));
        vrij(); await (await laatste).finished();
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        assert.equal(await page.locator('#app').isVisible(), false);
        assert.doesNotMatch(await page.locator('#aiA').textContent(), /Automatisch zonder AI/);
        assert.deepEqual(fouten, [], app); await page.close();
      }
    } finally { vrij(); if (browser) await browser.close(); await stopHard(srv.child); }
  });
