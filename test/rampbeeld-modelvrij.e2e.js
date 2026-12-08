'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { startServer, stopHard, laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper');
const pw = laadPlaywright();
for (const width of [390, 1440]) test('modelvrij ketenoverzicht ' + width + ': actuele eigen ketenfeiten en herstel na verbindingsfout',
  { skip: geenBrowser(pw), timeout: 120000 }, async () => {
    const srv = await startServer({ env: { RTG_AI_UIT: '1', SMTP_URL: '' } });
    let browser;
    try {
      const call = async (pad, body, token) => {
        const r = await fetch(srv.base + '/api/supplier/' + pad, { method: 'POST', headers: { 'Content-Type': 'application/json',
          ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
        return { status: r.status, ...await r.json() };
      };
      const tokens = {};
      for (const code of ['GUARDIA', 'URGENCIA', 'CANMISSES']) {
        const roster = await call('roster', { code });
        const manager = roster.staff.find(x => x.role === 'manager');
        tokens[code] = (await call('login', { code, staffId: manager.id, pin: '1234' })).token;
        assert.ok(tokens[code]);
      }
      await call('keten/verzoek', { korps: 'URGENCIA' }, tokens.GUARDIA);
      await call('keten/beslis', { korps: 'GUARDIA', akkoord: true }, tokens.URGENCIA);
      await call('keten/verzoek', { korps: 'CANMISSES' }, tokens.URGENCIA);
      await call('keten/beslis', { korps: 'URGENCIA', akkoord: true }, tokens.CANMISSES);
      const api = (p, b) => call(p, b, tokens.GUARDIA);
      browser = await pw.chromium.launch(browserOpties(pw));
      const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
      const fouten = []; letOpFouten(page, fouten);
      await page.addInitScript(t => { sessionStorage.setItem('rtg_meldkamer_token', t); localStorage.setItem('rtg_lang', 'nl');
        localStorage.setItem('rtg_cookieinfo_v1', '1'); }, tokens.GUARDIA);
      await page.goto(srv.base + '/apps/meldkamer.html', { waitUntil: 'networkidle' });
      const klik = async () => {
        const antwoord = page.waitForResponse(r => r.url().endsWith('/keten/rampbeeld/ai'));
        await page.locator('#coordKnop').click();
        const response = await antwoord; assert.equal(response.status(), 200);
        const r = await response.json(); assert.equal(r.ai, false); assert.equal(r.handmatig, false);
        await page.waitForFunction(() => document.querySelector('#coordUit').textContent.includes('Automatisch zonder AI'));
        assert.match(await page.locator('#coordUit').innerText(), /bevoegde mens/);
        return r;
      };
      const voor = await api('keten/rampbeeld');
      const eerste = await klik(); assert.equal(eerste.tellingen.meldingenOpen, voor.totalen.meldingenOpen);
      assert.deepEqual(eerste.ziekenhuizen, [], 'geen transitieve ziekenhuisinzage');
      assert.deepEqual(await api('keten/rampbeeld'), voor, 'de feitenknop verandert geen bron');
      const gemaakt = await api('hulp/melding/maak', { tekst: 'Nieuwe zichtbare bronmelding', prio: 2 }); assert.equal(gemaakt.status, 200);
      const na = await klik(); assert.equal(na.tellingen.meldingenOpen, eerste.tellingen.meldingenOpen + 1, 'geen oud antwoord na bronwijziging');
      await page.route('**/api/supplier/keten/rampbeeld/ai', route => route.abort('failed'), { times: 1 });
      await page.locator('#coordKnop').click();
      await page.waitForFunction(() => !document.querySelector('#coordKnop').disabled);
      assert.doesNotMatch(await page.locator('#coordUit').innerText(), /Automatisch zonder AI/);
      assert.equal((await klik()).tellingen.meldingenOpen, na.tellingen.meldingenOpen);
      await page.reload({ waitUntil: 'networkidle' }); assert.equal((await klik()).tellingen.meldingenOpen, na.tellingen.meldingenOpen);
      assert.deepEqual(fouten, []); await page.close();
    } finally { if (browser) await browser.close(); await stopHard(srv.child); }
  });
