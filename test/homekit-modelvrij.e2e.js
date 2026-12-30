'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { startServer, stopHard, laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper');
const pw = laadPlaywright();
for (const width of [390, 1440]) test('Home Kit ' + width + ': modelvrij voorstel, bewaren, starten, herstel en afscherming',
  { skip: geenBrowser(pw), timeout: 120000 }, async () => {
    const srv = await startServer({ env: { RTG_AI_UIT: '1', SMTP_URL: '' } });
    let browser, vrij;
    try {
      const call = async (pad, body, token) => {
        const r = await fetch(srv.base + '/api/' + pad, { method: 'POST', headers: { 'Content-Type': 'application/json',
          ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
        return { status: r.status, ...await r.json() };
      };
      const registreer = naam => call('auth/register', { name: naam, email: naam + Date.now() + '@example.test',
        phone: '0612345678', password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg' });
      const lid = await registreer('Scenelid'), ander = await registreer('Anderhuis');
      assert.ok(lid.token); assert.ok(ander.token);
      const api = (pad, body) => call('home' + pad, body, lid.token);
      const voor = await api('');
      assert.equal((await call('home/scene/ai', { opdracht: 'vaste-scene', sceneId: 'filmavond' })).status, 401);
      assert.equal((await api('/scene/ai', { opdracht: 'vaste-scene', sceneId: 'filmavond', wens: 'open slot' })).status, 422);
      browser = await pw.chromium.launch(browserOpties(pw));
      const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
      const fouten = []; letOpFouten(page, fouten);
      await page.addInitScript(t => { localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_lang', 'nl');
        localStorage.setItem('rtg_cookieinfo_v1', '1'); }, lid.token);
      await page.goto(srv.base + '/apps/home.html', { waitUntil: 'networkidle' });
      assert.match(await page.locator('#main').textContent(), /kan niet bevestigen dat het apparaat zelf ook reageert/);
      const voorstel = async id => {
        await page.locator('#wens').selectOption(id);
        const response = page.waitForResponse(r => r.url().endsWith('/scene/ai'));
        await page.locator('#maak').click();
        const r = await response;
        assert.deepEqual(r.request().postDataJSON(), { opdracht: 'vaste-scene', sceneId: id });
        assert.equal((await r.json()).handmatig, false);
        await page.locator('#vBewaar').waitFor({ state: 'visible' });
      };
      await voorstel('filmavond');
      assert.deepEqual(await api(''), voor, 'voorstel verandert de woning niet');
      // Een transportfout bewaart niets, houdt het voorstel vast en laat opnieuw proberen.
      await page.route('**/api/home/scene/bewaar', route => route.fulfill({ status: 503,
        contentType: 'application/json', body: JSON.stringify({ error: 'Tijdelijke opslagstoring' }) }));
      await page.locator('#vBewaar').click();
      await page.waitForFunction(() => document.querySelector('#melding').textContent === 'Tijdelijke opslagstoring');
      assert.equal(await page.locator('#vBewaar').isEnabled(), true);
      assert.deepEqual(await api(''), voor);
      await page.unroute('**/api/home/scene/bewaar');
      const opgeslagen = page.waitForResponse(r => r.url().endsWith('/scene/bewaar'));
      await page.locator('#vBewaar').click(); const id = (await (await opgeslagen).json()).id;
      assert.ok(id);
      const bewaard = await api('');
      assert.deepEqual(bewaard.kamers, voor.kamers, 'bewaren start niet');
      assert.equal(bewaard.scenes.find(s => s.id === id).naam, 'Filmavond');
      assert.equal((await call('home/scene/start', { id }, ander.token)).status, 404);
      assert.equal((await call('home/scene/weg', { id }, ander.token)).status, 404);
      await page.reload({ waitUntil: 'networkidle' });
      const gestart = page.waitForResponse(r => r.url().endsWith('/scene/start'));
      await page.locator('.scstart[data-id="' + id + '"]').click();
      assert.equal((await (await gestart).json()).gezet, 6);
      const apparaten = (await api('')).kamers.flatMap(k => k.apparaten);
      assert.equal(apparaten.find(a => a.id === 'tv-woon').stand.aan, true);
      assert.equal(apparaten.find(a => a.id === 'slot-voordeur').stand.opSlot, true);
      // Een laat voorstel mag een nieuwere keuze niet terugdraaien.
      let ontvangen; const klaar = new Promise(r => { ontvangen = r; }), wacht = new Promise(r => { vrij = r; });
      await page.route('**/api/home/scene/ai', async route => {
        const response = await route.fetch(); ontvangen(); await wacht; await route.fulfill({ response });
      });
      await page.locator('#wens').selectOption('welterusten'); await page.locator('#maak').click(); await klaar;
      await page.locator('#wens').selectOption('werk');
      const laat = page.waitForResponse(r => r.url().endsWith('/scene/ai')); vrij(); await laat;
      await page.unroute('**/api/home/scene/ai');
      assert.equal(await page.locator('#voorstel').isHidden(), true);
      assert.equal(await page.locator('#wens').inputValue(), 'werk');
      await voorstel('werk'); assert.match(await page.locator('#voorstel').textContent(), /Aan het werk/);
      assert.deepEqual(fouten, []);
    } finally { if (vrij) vrij(); if (browser) await browser.close(); await stopHard(srv.child); }
  });
