'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { startServer, stopHard, laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper');
const pw = laadPlaywright();
for (const width of [390, 1440]) test('modelvrij korpsbord ' + width + ': zes korpssoorten bedienen hun eigen telling',
  { skip: geenBrowser(pw), timeout: 180000 }, async () => {
    const srv = await startServer({ env: { RTG_AI_UIT: '1', SMTP_URL: '' } });
    let browser;
    try {
      const call = async (pad, body, token) => {
        const r = await fetch(srv.base + '/api/supplier/' + pad, { method: 'POST', headers: { 'Content-Type': 'application/json',
          ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
        return { status: r.status, ...await r.json() };
      };
      browser = await pw.chromium.launch(browserOpties(pw));
      for (const code of ['GUARDIA', 'BOMBERS', 'URGENCIA', 'CANMISSES', 'CONSULTA', 'FALCO']) {
        const roster = await call('roster', { code });
        const manager = roster.staff.find(x => x.role === 'manager');
        const login = await call('login', { code, staffId: manager.id, pin: '1234' }); assert.ok(login.token);
        const api = (p, b) => call('hulp/' + p, b, login.token);
        const voor = await api('overzicht'); assert.equal(voor.status, 200);
        const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
        const fouten = []; letOpFouten(page, fouten);
        await page.addInitScript(t => { sessionStorage.setItem('rtg_meldkamer_token', t); localStorage.setItem('rtg_lang', 'nl');
          localStorage.setItem('rtg_cookieinfo_v1', '1'); }, login.token);
        await page.goto(srv.base + '/apps/meldkamer.html', { waitUntil: 'networkidle' });
        const klik = async () => {
          const antwoord = page.waitForResponse(r => r.url().endsWith('/hulp/ai'));
          await page.locator('#aiFeiten').click();
          const response = await antwoord; assert.equal(response.status(), 200);
          const r = await response.json(); assert.equal(r.ai, false); assert.equal(r.handmatig, false);
          assert.equal(r.tellingen.eenheden, voor.eenheden.length);
          await page.waitForFunction(() => document.querySelector('#aiChat').lastElementChild.textContent.includes('Automatisch zonder AI'));
          return r;
        };
        await klik();
        assert.match(await page.locator('#aiChat').innerText(), /bevoegde mens/);
        assert.match(await page.locator('#aiChat').innerText(), /maximaal 50/);
        assert.deepEqual(await api('overzicht'), voor, 'overzichtsknop verandert geen melding, eenheid of patiënt');
        await page.reload({ waitUntil: 'networkidle' }); await klik();
        assert.deepEqual(fouten, [], code + ' geen browserfouten');
        await page.close();
      }
    } finally { if (browser) await browser.close(); await stopHard(srv.child); }
  });
