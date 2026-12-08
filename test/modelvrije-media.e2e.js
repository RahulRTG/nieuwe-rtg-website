/* Echte begrensde mediaflow: een opgenomen browservideo, tijdregelbestand,
   beschrijving uit velden, expliciet publiceren en opnieuw lezen. Geen model,
   geen gesimuleerde mutatieantwoorden en geen claim van spraak/beeldherkenning. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper');
const pw = laadPlaywright();
test('modelvrije media: importeren, beschrijven, weigeren, A-B-A en heropenen',
  { skip: geenBrowser(pw), timeout: 120000 }, async () => {
    const srv = await startServer({ env: { RTG_AI_UIT: '1', SMTP_URL: '', LOCAL_AI_URL: '',
      ANTHROPIC_API_KEY: '', OPENAI_API_KEY: '' } });
    let browser;
    const api = async (pad, body, token) => {
      const r = await fetch(srv.base + '/api/' + pad, { method: 'POST', headers: {
        'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: JSON.stringify(body) });
      return { status: r.status, body: await r.json() };
    };
    try {
      const lid = async n => {
        const id = Date.now() + '' + n;
        const r = await api('auth/register', { name: 'Media Proef', email: 'm' + id + '@example.test',
          phone: '06' + id.slice(-8), password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg' });
        assert.equal(r.status, 200); return r.body.token;
      };
      const token = await lid(1), ander = await lid(2);
      browser = await pw.chromium.launch(browserOpties(pw));
      const ctx = await browser.newContext({ serviceWorkers: 'block' });
      await ctx.addInitScript(t => {
        localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_lang', 'nl');
        localStorage.setItem('rtg_cookieinfo_v1', '1');
        window.SpeechRecognition = window.webkitSpeechRecognition = function () { throw Error('Geen spraakmodel'); };
      }, token);
      const page = await ctx.newPage(), fouten = []; letOpFouten(page, fouten);
      // Alleen de aflevering wordt vertraagd; antwoord en mutatie komen van
      // de echte server. Geen vervangende success-fixture.
      const vertraag = async (pad, start, tijdens) => {
        let meldKlaar, meldFout, vrij, klaar, gestart = false, timer;
        const ontvangen = new Promise((resolve, reject) => { meldKlaar = resolve; meldFout = reject; });
        const wacht = new Promise(r => { vrij = r; });
        const afgerond = new Promise(r => { klaar = r; });
        const handler = async route => {
          gestart = true;
          try {
            const response = await route.fetch(); meldKlaar();
            await wacht; await route.fulfill({ response });
          } catch (e) { meldFout(e); } finally { klaar(); }
        };
        await page.route('**/api/' + pad, handler);
        try {
          await start();
          timer = setTimeout(() => meldFout(new Error('Geen echt antwoord voor ' + pad)), 10000);
          await ontvangen; clearTimeout(timer); await tijdens();
        } finally {
          clearTimeout(timer); vrij(); if (gestart) await afgerond;
          await page.unroute('**/api/' + pad, handler);
        }
      };
      await page.goto(srv.base + '/apps/salon.html#plaats', { waitUntil: 'networkidle' });
      await page.locator('#ptekst').fill('Afgebakende media zonder model.');
      const werkkaart = page.waitForResponse(r => r.url().endsWith('/api/salon/ai/bijschrift'));
      await page.locator('#bijschriftknop').click();
      assert.equal((await (await werkkaart).json()).handmatig, true);
      await page.waitForFunction(() => !document.querySelector('#bijschriftknop').disabled);
      assert.equal(await page.locator('#ptekst').inputValue(), 'Afgebakende media zonder model.', 'werkkaart wist geen eigen tekst');
      const bytes = await page.evaluate(async () => {
        const c = document.createElement('canvas'); c.width = 160; c.height = 90;
        const x = c.getContext('2d'), stream = c.captureStream(10), rec = new MediaRecorder(stream);
        const delen = []; rec.ondataavailable = e => { if(e.data.size) delen.push(e.data); };
        const klaar = new Promise(resolve => { rec.onstop = resolve; });
        rec.start();
        await new Promise(resolve => { let n = 0; const t = setInterval(() => {
          x.fillStyle = n % 2 ? '#000' : '#fff'; x.fillRect(0, 0, 160, 90);
          if(++n === 15) { clearInterval(t); rec.stop(); resolve(); }
        }, 100); });
        await klaar; stream.getTracks().forEach(t => t.stop());
        return Array.from(new Uint8Array(await new Blob(delen).arrayBuffer()));
      });
      const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
      await page.locator('#pfotos').setInputFiles([
        { name: 'beeld.png', mimeType: 'image/png', buffer: png },
        { name: 'beeld.webm', mimeType: 'video/webm', buffer: Buffer.from(bytes) }
      ]);
      await page.locator('summary').filter({ hasText: 'Beschrijving uit beeldgegevens' }).click();
      await page.locator('[data-beeld-onderwerp="0"]').fill('Testbeeld');
      await page.locator('[data-beeld-handeling="0"]').fill('toont één pixel');
      await page.locator('[data-beeld-plaats="0"]').fill('Testbestand');
      await vertraag('salon/ai/bijschrift',
        () => page.locator('[data-beeld-bouw="0"]').click(),
        async () => {
          await page.locator('[data-alt="0"]').fill('Eigen beschrijving');
        });
      await page.waitForFunction(() => document.querySelector('#mediaStatus').textContent.includes('eigen invoer is behouden'));
      assert.equal(await page.locator('[data-alt="0"]').inputValue(), 'Eigen beschrijving');
      await page.waitForFunction(() => !document.querySelector('[data-beeld-bouw="0"]').disabled);
      await page.locator('[data-beeld-bouw="0"]').click();
      await page.waitForFunction(() => document.querySelector('[data-alt="0"]').value.includes('Testbeeld:'));
      const alt = 'Testbeeld: toont één pixel · Testbestand';
      assert.equal(await page.locator('[data-alt="0"]').inputValue(), alt);
      assert.match(await page.locator('#mediaStatus').textContent(), /niet uit beeldherkenning/);
      await page.waitForFunction(() => Number.isFinite(document.querySelector('[data-duur]').duration) && document.querySelector('[data-duur]').duration > .5);
      const regels = [{ van: 0, tot: .5, tekst: 'De maker leverde deze tekst aan.' }];
      const bron = JSON.stringify({ versie: 1, regels });
      await vertraag('salon/ondertitels',
        () => page.locator('[data-tijdregelbestand="1"]').setInputFiles({ name: 'traag.json', mimeType: 'application/json', buffer: Buffer.from(bron) }),
        async () => {
          await page.locator('[data-ond="1"]').fill('0:00 - 0:00.5 Eigen ondertitel');
          await page.locator('#plaatsknop').click();
          await page.waitForFunction(() => !document.querySelector('#plaatsknop').disabled);
          assert.equal(await page.locator('#ptekst').inputValue(), 'Afgebakende media zonder model.', 'plaatsen wacht op lopende import');
        });
      await page.waitForFunction(() => document.querySelector('#mediaStatus').textContent.includes('ondertitelkeuze is gewijzigd'));
      assert.equal(await page.locator('[data-ond="1"]').inputValue(), '0:00 - 0:00.5 Eigen ondertitel');
      await page.waitForFunction(() => !document.querySelector('[data-tijdregelbestand="1"]').disabled);
      const antwoord = page.waitForResponse(r => r.url().endsWith('/api/salon/ondertitels'));
      await page.locator('[data-tijdregelbestand="1"]').setInputFiles({ name: 'tijdregels.json', mimeType: 'application/json', buffer: Buffer.from(bron) });
      const response = await antwoord, body = await response.json();
      assert.equal(response.status(), 200, JSON.stringify(body)); assert.equal(body.bron, 'tijdregelbestand-v1');
      const vraag = response.request().postDataJSON();
      await page.waitForFunction(() => document.querySelector('[data-ond="1"]').value.includes('0:00.5'));
      assert.equal((await api('salon/ondertitels', vraag, ander)).status, 404);
      assert.equal((await api('salon/ondertitels', vraag)).status, 401);
      assert.equal((await api('salon/ai/bijschrift', { beeldgegevens: {} }, token)).status, 422);
      assert.equal((await api('salon/ai/bijschrift', { beeldgegevens: {} })).status, 401);
      await api('salon/ondertitels', { uploadId: vraag.uploadId, stil: true }, token);
      assert.equal((await api('salon/ondertitels', vraag, token)).body.status, 'geimporteerd', 'A-B-A wordt echt toegepast');
      const ongeldig = page.waitForResponse(r => r.url().endsWith('/api/salon/ondertitels'));
      await page.locator('[data-tijdregelbestand="1"]').setInputFiles({ name: 'fout.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
      assert.equal((await ongeldig).status(), 422);
      assert.match(await page.locator('[data-ond="1"]').inputValue(), /De maker leverde/);
      const plaats = page.waitForResponse(r => r.url().endsWith('/api/salon/plaats'));
      await page.locator('#plaatsknop').click();
      const geplaatst = await (await plaats).json(); assert.equal(geplaatst.ok, true, JSON.stringify(geplaatst));
      assert.equal(geplaatst.post.media[0].alt, alt);
      assert.deepEqual(geplaatst.post.media[1].ondertitels, regels);
      assert.equal(geplaatst.post.media[1].ondertitelStatus, 'geimporteerd');
      await page.goto(srv.base + '/apps/salon.html', { waitUntil: 'networkidle' });
      const post = page.locator('[data-post="' + geplaatst.post.id + '"]');
      await post.waitFor();
      assert.equal(await post.locator('img').getAttribute('alt'), alt);
      assert.deepEqual(await post.locator('.salon-video').evaluate(e => JSON.parse(decodeURIComponent(e.dataset.ondertitels))), regels);
      assert.deepEqual(fouten, []);
      await ctx.close();
    } finally { if(browser) await browser.close(); await stop(srv.child); }
  });
