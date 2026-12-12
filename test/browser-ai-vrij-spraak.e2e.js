'use strict';

/* Werkelijk document + werkelijke serverpolicy. De unittoets bewaakt de
   gedeelde modules; deze toets bewijst de laatste brug: RTG_AI_UIT=1 bereikt
   de browser vóór vertaler/app.js, een herkenner-spy start niet, en typen
   blijft gewoon een bruikbare ingang. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser } = require('./helper');

const pw = laadPlaywright();

test('harde AI-vrije stand start geen browserherkenner en behoudt tekstinvoer',
  { skip: geenBrowser(pw), timeout: 120000 }, async () => {
    const srv = await startServer({ env: {
      SMTP_URL: '', RTG_AI_UIT: '1', RTG_EXTERNE_AI_UIT: '1',
      ANTHROPIC_API_KEY: '', OPENAI_API_KEY: '', GEMINI_API_KEY: '', GOOGLE_API_KEY: '',
      LOCAL_AI_URL: '', LOCAL_AI_BASE_URL: '', LOCAL_AI_MODEL_SPRAAK: ''
    } });
    let browser;
    try {
      browser = await pw.chromium.launch(browserOpties(pw));
      const ctx = await browser.newContext({ serviceWorkers: 'block' });
      try {
        await ctx.addInitScript(() => {
          class Herkenner {
            start() { window.__rtgBrowserSpeechStarts = (window.__rtgBrowserSpeechStarts || 0) + 1; }
          }
          window.SpeechRecognition = Herkenner;
        });
        const page = await ctx.newPage();
        await page.goto(srv.base + '/apps/vertaler.html', { waitUntil: 'networkidle' });

        assert.deepEqual(await page.evaluate(() => window.RTGAIBeleid), {
          versie: 1, aiVrij: true, browserSpraakherkenning: false,
          browserSpraaksynthese: false, browserToestelModellen: false
        });
        assert.equal(await page.locator('#spreek').evaluate(el => getComputedStyle(el).display), 'none');
        await page.locator('#invoer').fill('Ik blijf dit zelf typen.');
        await page.evaluate(() => document.getElementById('spreek').click());
        assert.equal(await page.evaluate(() => window.__rtgBrowserSpeechStarts || 0), 0);
        assert.equal(await page.locator('#invoer').inputValue(), 'Ik blijf dit zelf typen.');
      } finally { await ctx.close(); }
    } finally {
      if (browser) await browser.close();
      await stop(srv.child);
    }
  });
