'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stopHard, laadPlaywright, browserOpties, geenBrowser, letOpFouten, edgeBediening, maakBetaaldRtgTestaccount } = require('./helper');
const pw = laadPlaywright();
for (const width of [390, 1440]) test('Belastingkantoor ' + width + ': feiten, bronwijziging, herstel en late antwoorden',
  { skip: geenBrowser(pw), timeout: 120000 }, async t => {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-bd-modelvrij-'));
    t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
    const srv = await startServer({ env: { RTG_AI_UIT: '1', SMTP_URL: '', RTG_DATA_DIR: dataDir } });
    let browser, vrij = () => {};
    try {
      const call = async (pad, body, token) => {
        const r = await fetch(srv.base + '/api/' + pad, { method: 'POST', headers: { 'Content-Type': 'application/json',
          ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
        return { status: r.status, ...await r.json() };
      };
      const roster = await call('supplier/roster', { code: 'RIJK' });
      const medewerker = roster.staff.find(s => s.role === 'manager');
      const login = await call('supplier/login', { code: 'RIJK', staffId: medewerker.id, pin: '1234' }); assert.ok(login.token);
      const api = (pad, body) => call('overheid/bd/' + pad, body, login.token);
      browser = await pw.chromium.launch(browserOpties(pw));
      const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
      const fouten = []; letOpFouten(page, fouten);
      await page.addInitScript(t => { localStorage.setItem('rtg_werk_rijk', t); localStorage.setItem('rtg_lang', 'nl');
        localStorage.setItem('rtg_cookieinfo_v1', '1'); }, login.token);
      await page.goto(srv.base + '/apps/belastingkantoor.html', { waitUntil: 'networkidle' });
      const klik = async () => {
        const verwacht = await api('cockpit'), antwoord = page.waitForResponse(r => r.url().endsWith('/bd/ai'));
        await page.locator('#aiFeiten').click(); const response = await antwoord;
        assert.deepEqual(response.request().postDataJSON(), { opdracht: 'cockpitoverzicht' });
        assert.equal(response.status(), 200); const r = await response.json();
        assert.equal(r.handmatig, false);
        for (const [k, n] of Object.entries(r.tellingen)) assert.equal(n, verwacht[k]);
        for (const [k, n] of Object.entries(r.bedragenEuro)) assert.equal(n, verwacht[k]);
        await page.waitForFunction(() => document.querySelector('#aiA').textContent.includes('Automatisch zonder AI'));
        return r;
      };
      const voor = await api('aanslagen'), eerste = await klik();
      assert.match(await page.locator('#aiA').textContent(), /geen bevestiging van betalingen/);
      assert.deepEqual(await api('aanslagen'), voor);
      const email = 'bron' + Date.now() + '@example.test';
      const lid = await call('auth/register', { name: 'Bronwijziging', email,
        phone: '0612345678', password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg' });
      assert.equal((await call('overheid/aangifte', { inkomen: 90000, aftrek: 0, ingehouden: 0 }, lid.token)).status, 403);
      maakBetaaldRtgTestaccount(dataDir, email);
      assert.equal((await call('overheid/aangifte', { inkomen: 90000, aftrek: 0, ingehouden: 0 }, lid.token)).status, 200);
      await page.reload({ waitUntil: 'networkidle' });
      assert.equal((await klik()).tellingen.aanslagen, eerste.tellingen.aanslagen + 1);
      await page.route('**/api/overheid/bd/ai', route => route.fulfill({ status: 503,
        contentType: 'application/json', body: JSON.stringify({ error: 'Bron tijdelijk onbereikbaar' }) }), { times: 1 });
      await page.locator('#aiFeiten').click();
      await page.waitForFunction(() => document.querySelector('#aiA').textContent === 'Bron tijdelijk onbereikbaar');
      await klik();
      let ontvangen; const klaar = new Promise(r => { ontvangen = r; }), wacht = new Promise(r => { vrij = r; });
      await page.route('**/api/overheid/bd/ai', async route => {
        const response = await route.fetch(); ontvangen(); await wacht; await route.fulfill({ response });
      }, { times: 1 });
      await page.locator('#aiV').fill('Wat eerst?'); await page.locator('#aiK').click(); await klaar;
      await page.locator('#aiV').fill('Nieuwere eigen vraag'); await klik();
      const oud = page.waitForResponse(r => r.url().endsWith('/bd/ai') && !!r.request().postDataJSON().vraag);
      vrij(); await (await oud).finished();
      await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      assert.match(await page.locator('#aiA').textContent(), /Automatisch zonder AI/);
      assert.equal(await page.locator('#aiV').inputValue(), 'Nieuwere eigen vraag');
      let begonnen; const bezig = new Promise(r => { begonnen = r; }), wachtUit = new Promise(r => { vrij = r; });
      await page.route('**/api/overheid/bd/ai', async route => {
        const response = await route.fetch(); begonnen(); await wachtUit; await route.fulfill({ response });
      }, { times: 1 });
      await page.locator('#aiFeiten').click(); await bezig;
      if (await page.locator('#wissel').isVisible()) await page.locator('#wissel').click(); else await edgeBediening(page, 'Wissel');
      const laatste = page.waitForResponse(r => r.url().endsWith('/bd/ai')); vrij(); await (await laatste).finished();
      await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      assert.equal(await page.locator('#app').isVisible(), false);
      assert.doesNotMatch(await page.locator('#aiA').textContent(), /Automatisch zonder AI/);
      assert.deepEqual(fouten, []);
    } finally { vrij(); if (browser) await browser.close(); await stopHard(srv.child); }
  });
