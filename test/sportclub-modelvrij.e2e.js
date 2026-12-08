'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { startServer, stopHard, laadPlaywright, browserOpties, geenBrowser, letOpFouten, edgeBediening } = require('./helper');
const pw = laadPlaywright();
for (const width of [390, 1440]) test('Sportclub ' + width + ': zeven werkplekken, bronwijziging, rechten en herstel', { skip: geenBrowser(pw), timeout: 120000 }, async () => {
  const srv = await startServer({ env: { RTG_AI_UIT: '1', RTG_EXTERNE_AI_UIT: '1', SMTP_URL: '' } });
  let browser, vrij = () => {};
  try {
    const call = async (pad, body, token) => {
      const r = await fetch(srv.base + '/api/' + pad, { method: 'POST', headers: { 'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
      return { status: r.status, ...await r.json() };
    };
    const roster = await call('supplier/roster', { code: 'FCRTG' });
    const manager = roster.staff.find(x => x.role === 'manager');
    const login = await call('supplier/login', { code: 'FCRTG', staffId: manager.id, pin: '1234' }); assert.ok(login.token);
    const api = (p, b) => call('sport/' + p, b, login.token);
    const opdracht = { opdracht: 'cockpitoverzicht' };
    assert.equal((await call('sport/ai', opdracht)).status, 401);
    const vreemd = await call('supplier/login', { username: 'rahul', password: 'Imran' }); assert.ok(vreemd.token);
    assert.equal((await call('sport/ai', opdracht, vreemd.token)).status, 403);
    assert.equal((await api('ai', { ...opdracht, vraag: 'Maak een begroting' })).status, 400);
    assert.equal((await api('ai', { ...opdracht, club: 'ANDERECLUB' })).status, 400);
    browser = await pw.chromium.launch(browserOpties(pw));
    const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
    const fouten = []; letOpFouten(page, fouten);
    await page.addInitScript(token => { localStorage.setItem('rtg_werk_fcrtg', token); localStorage.setItem('rtg_lang', 'nl');
      localStorage.setItem('rtg_cookieinfo_v1', '1'); }, login.token);
    await page.goto(srv.base + '/apps/sportclub.html', { waitUntil: 'networkidle' });
    const klik = async () => {
      const bron = await api('cockpit'), geld = await api('financien');
      const antwoord = page.waitForResponse(r => r.url().endsWith('/api/sport/ai'));
      await page.locator('#aiFeiten').click(); const response = await antwoord; assert.equal(response.status(), 200);
      assert.deepEqual(response.request().postDataJSON(), opdracht);
      const d = await response.json(); assert.equal(d.ai, false); assert.equal(d.handmatig, false);
      for (const [k, n] of Object.entries(d.tellingen)) assert.equal(n, bron[k]);
      for (const [k, n] of Object.entries(d.bedragenCenten)) assert.equal(n, geld[k]);
      assert.equal(Object.keys(d.tellingen).length, 8); assert.equal(Object.keys(d.bedragenCenten).length, 4);
      await page.waitForFunction(() => document.querySelector('#aiA').textContent.includes('Automatisch zonder AI'));
      assert.match(await page.locator('#aiA').textContent(), /geen ontvangst of betaling/);
      assert.match(await page.locator('#aiA').textContent(), /oefengegevens/);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'geen horizontale pagina-overloop');
      assert.equal(await page.locator('#aiA').getAttribute('translate'), 'no'); return d;
    };
    const voor = await api('cockpit'), geldVoor = await api('financien');
    for (const rol of ['wedstrijden', 'plattegrond', 'teams', 'velden', 'zakelijk', 'momenten', 'financien']) {
      await page.locator('[data-rol="' + rol + '"]').click(); await klik(); await page.locator('#terug').click();
    }
    assert.deepEqual(await api('cockpit'), voor); assert.deepEqual(await api('financien'), geldVoor);
    assert.equal((await api('team/maak', { naam: 'Nieuwe meetploeg', categorie: 'senioren', competitie: 'Eigen registratie' })).status, 200);
    await page.reload({ waitUntil: 'networkidle' }); await page.locator('[data-rol="teams"]').click();
    assert.equal((await klik()).tellingen.teams, voor.teams + 1);
    await page.route('**/api/sport/ai', r => r.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"Bron tijdelijk onbereikbaar"}' }), { times: 1 });
    await page.locator('#aiV').fill('Bewaar mijn eigen vraag'); await page.locator('#aiFeiten').click();
    await page.waitForFunction(() => document.querySelector('#aiA').textContent === 'Bron tijdelijk onbereikbaar');
    assert.equal(await page.locator('#aiV').inputValue(), 'Bewaar mijn eigen vraag'); await klik();
    let begonnen; const bezig = new Promise(r => { begonnen = r; }), wacht = new Promise(r => { vrij = r; });
    await page.route('**/api/sport/ai', async route => { const response = await route.fetch(); begonnen(); await wacht; await route.fulfill({ response }); }, { times: 1 });
    await page.locator('#aiK').click(); await bezig;
    await page.locator('#aiV').fill('Nieuwere eigen vraag'); await klik();
    const oud = page.waitForResponse(r => r.url().endsWith('/api/sport/ai') && !!r.request().postDataJSON().vraag);
    vrij(); await (await oud).finished(); await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    assert.match(await page.locator('#aiA').textContent(), /Automatisch zonder AI/);
    assert.equal(await page.locator('#aiV').inputValue(), 'Nieuwere eigen vraag');
    let ontvangen; const klaar = new Promise(r => { ontvangen = r; }), wachtUit = new Promise(r => { vrij = r; });
    await page.route('**/api/sport/ai', async route => { const response = await route.fetch(); ontvangen(); await wachtUit; await route.fulfill({ response }); }, { times: 1 });
    await page.locator('#aiFeiten').click(); await klaar;
    if (await page.locator('#wissel').isVisible()) await page.locator('#wissel').click(); else await edgeBediening(page, 'Wissel');
    const laatste = page.waitForResponse(r => r.url().endsWith('/api/sport/ai')); vrij(); await (await laatste).finished();
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    assert.equal(await page.locator('#app').isVisible(), false); assert.equal(await page.locator('#app').textContent(), '');
    assert.deepEqual(fouten, []);
  } finally { vrij(); if (browser) await browser.close(); await stopHard(srv.child); }
});
