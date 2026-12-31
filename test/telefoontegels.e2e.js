/* DE STATISTIEKTEGELS OP EEN TELEFOON.
   De gedeelde tegel kromp tot 84 pixels, waardoor vier tegels naast elkaar bleven staan
   en het label over de rand liep. Dat zat in een regel (public/shared/rtg-ui.css) en
   raakte elk scherm dat .kpi gebruikt.

   Draai los: node --test test/telefoontegels.e2e.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const path = require('path');
const { laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const pw = laadPlaywright();

test('het label blijft in de tegel, op elke telefoonbreedte', { skip: geenBrowser(pw) }, async () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'public', 'shared', 'rtg-ui.css'), 'utf8');
  const browser = await pw.chromium.launch(browserOpties(pw));
  try {
    const page = await browser.newPage();
    const tegels = ['Openstaand', 'Verwerkt vandaag', 'Medewerkers', 'Tevredenheid']
      .map(l => '<div class="kpi"><b>\u20ac 12.480</b><small>' + l + '</small></div>').join('');
    await page.setContent('<style>*{box-sizing:border-box}' + css + '</style><body class="rtg-stijl"><div class="kpis">' + tegels + '</div></body>');
    for (const width of [320, 390, 430]) {
      await page.setViewportSize({ width, height: 800 });
      const uit = await page.$$eval('.kpi', els => els.filter(e => e.scrollWidth > e.clientWidth + 1 ||
        e.getBoundingClientRect().right > innerWidth).map(e => e.textContent));
      assert.deepEqual(uit, [], 'bij ' + width + ' pixels');
    }
  } finally { await browser.close(); }
});
