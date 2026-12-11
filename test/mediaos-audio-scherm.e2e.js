/* Echte upload en luisterroute, bediend vanuit MediaOS. Een vertraagd echt
   ticket mag na Stop niet alsnog muziek starten. Geen nep-catalogus of bytes. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, letOpFouten, maakBetaaldRtgTestaccount } = require('./helper');
const pw = laadPlaywright();
function wav() {
  const data = 8000 * 8 * 2, b = Buffer.alloc(44 + data);
  b.write('RIFF'); b.writeUInt32LE(36 + data, 4); b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28);
  b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(data, 40); return b;
}
test('MediaOS speelt een echte upload; Stop sluit ook een laat luisterticket',
  { skip: geenBrowser(pw) }, async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-media-audioscherm-'));
    const srv = await startServer({ env: { RTG_DATA_DIR: tmp, SMTP_URL: '' } });
    let browser, vrij;
    try {
      async function post(pad, body, token) {
        const r = await fetch(srv.base + pad, { method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
          body: JSON.stringify(body) });
        const d = await r.json(); assert.equal(r.status, 200, d.error); return d;
      }
      async function lid(n) {
        const account = await post('/api/auth/register', { name: 'Audio maker ' + n,
          email: 'mediascherm' + n + '@x.test', phone: '061999700' + n,
          password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg' });
        maakBetaaldRtgTestaccount(tmp, 'mediascherm' + n + '@x.test');
        return account.token;
      }
      const maker = await lid(1), luisteraar = await lid(2);
      const r = await fetch(srv.base + '/api/muziek/bestand', { method: 'POST',
        headers: { Authorization: 'Bearer ' + maker, 'Content-Type': 'audio/wav',
          'X-RTG-Bestandsnaam': 'ochtend.wav', 'X-RTG-Titel': 'Ochtend voor makers',
          'X-RTG-Duur': '8', 'X-RTG-Eigenwerk': 'ja', 'Idempotency-Key': 'media-audio-scherm-00001' }, body: wav() });
      const upload = await r.json(); assert.equal(r.status, 200, upload.error);
      browser = await pw.chromium.launch(browserOpties(pw));
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const page = await context.newPage(), fouten = []; letOpFouten(page, fouten);
      await page.addInitScript(t => {
        localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_cookieinfo_v1', '1');
      }, luisteraar);
      await page.goto(srv.base + '/apps/media.html', { waitUntil: 'domcontentloaded' });
      const kaart = page.locator('#stukken .stuk').filter({ hasText: 'Ochtend voor makers' });
      await kaart.waitFor({ state: 'visible', timeout: 15000 });
      assert.match(await kaart.textContent(), /geen gecontroleerd rechtenbewijs/i);
      await kaart.getByRole('button', { name: /Luister/ }).click();
      await page.waitForFunction(() => {
        const a = document.querySelector('#mediaAudio');
        return !a.hidden && !a.paused && a.readyState >= 2 && a.currentTime > 0;
      }, null, { timeout: 15000 });
      assert.match(await page.locator('#mediaAudio').getAttribute('src'), /^\/api\/muziek\/luister\/[0-9a-f]{48}$/);
      assert.match(await page.textContent('#spTitel'), /Ochtend voor makers/);
      assert.match(await page.textContent('#spSub'), /niet onafhankelijk/);
      assert.match(page.url(), /\/apps\/media\.html$/);
      for (const width of [390, 820, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
          'geen horizontale overloop op ' + width);
      }
      await page.locator('#mediaAudio').scrollIntoViewIfNeeded();
      await page.locator('#mediaAudio').press('Space');
      await page.waitForFunction(() => document.querySelector('#mediaAudio').paused);
      await page.locator('#mediaAudio').press('Space');
      await page.waitForFunction(() => !document.querySelector('#mediaAudio').paused);
      await page.screenshot({ path: path.join(os.tmpdir(), 'rtg-makerslus-media.png') });
      await page.locator('#spStop').click();
      assert.equal(await page.locator('#mediaAudio').getAttribute('src'), null);
      assert.equal(await page.locator('#mediaAudio').evaluate(a => a.paused && a.hidden), true);

      let ontvangen;
      const ticketBinnen = new Promise(resolve => { ontvangen = resolve; });
      const wacht = new Promise(resolve => { vrij = resolve; });
      await page.route('**/api/muziek/bestand-ticket', async route => {
        const antwoord = await route.fetch(); ontvangen(); await wacht;
        await route.fulfill({ response: antwoord }).catch(() => {});
      }, { times: 1 });
      await kaart.getByRole('button', { name: /Luister/ }).click();
      await ticketBinnen;
      await page.locator('#spStop').click(); vrij();
      // Twee animatieframes laten de afgebroken fetch en DOM-reacties aflopen.
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.equal(await page.locator('#mediaAudio').getAttribute('src'), null);
      assert.equal(await page.textContent('#spTitel'), 'Nog stil');

      await post('/api/muziek/bestand-weg', { id: upload.nummer.id }, maker);
      await kaart.getByRole('button', { name: /Luister/ }).click();
      await page.waitForFunction(() => document.querySelector('#spSub').textContent === 'Niet beschikbaar');
      assert.equal(await page.locator('#mediaAudio').getAttribute('src'), null);
      assert.match(page.url(), /\/apps\/media\.html$/);
      assert.deepEqual(fouten, []);
      await context.close();
    } finally {
      if (vrij) vrij(); if (browser) await browser.close(); stop(srv.child);
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
