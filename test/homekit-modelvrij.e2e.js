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

/* MEENEMEN IS LEESBAAR ZOLANG DE EDGE HEM NOG NIET OVERNAM. In het paginakader (.wd-output) staat
   de knop op de grond van de pagina, en die is hier donker. De Edge wordt tegengehouden, zodat dat
   korte moment blijft staan; de toegankelijkheidsscan trof het af en toe (contrast 1:1). */
test('Home Kit: Meenemen is leesbaar voordat de Edge er is, op een computer en op een telefoon', { skip: geenBrowser(pw), timeout: 60000 }, async () => {
  const srv = await startServer({ env: { RTG_AI_UIT: '1', SMTP_URL: '' } });
  let browser;
  try {
    const lid = await (await fetch(srv.base + '/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Meenemer', email: 'meenemer@example.test', phone: '0612345678', password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg' }) })).json();
    assert.ok(lid.token);
    browser = await pw.chromium.launch(browserOpties(pw));
    for (const width of [1440, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
      await page.addInitScript(t => { localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, lid.token);
      await page.route('**/shared/rtg-adaptive-edge*', r => r.abort());
      await page.goto(srv.base + '/apps/home.html', { waitUntil: 'domcontentloaded' });
      await page.locator('.wd-output .ds-uitvoer-knop').waitFor();
      /* De grond van de pagina kleurt in; wacht tot het contrast er is, en zeg anders hoe het bleef staan. */
      const contrast = () => {
        const getal = (k) => (k.match(/[\d.]+/g) || []).map(Number), knop = document.querySelector('.wd-output .ds-uitvoer-knop');
        let n = knop, grond = null;
        for (; n && !grond; n = n.parentElement) { const g = getal(getComputedStyle(n).backgroundColor); if (g.length === 3 || g[3] === 1) grond = g; }
        const licht = (k) => k.slice(0, 3).map((v) => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
        const [a, b] = [licht(getal(getComputedStyle(knop).color)), licht(grond || [255, 255, 255])].sort((x, y) => y - x);
        return (a + 0.05) / (b + 0.05);
      };
      await page.waitForFunction('(' + contrast + ')() >= 4.5', null, { timeout: 5000 }).catch(() => {});
      const gemeten = await page.evaluate(contrast);
      assert.ok(gemeten >= 4.5, width + ' breed: contrast ' + gemeten.toFixed(2));
      await page.close();
    }
  } finally { if (browser) await browser.close(); await stopHard(srv.child); }
});
