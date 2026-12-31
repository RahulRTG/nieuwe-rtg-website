/* Schoolkosten na 18, met de knop op 390 breed: de ouder stopt, en de jongere ziet het. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const h = require('./helper'), pw = h.laadPlaywright();
const maak = require('./lib/achttien-school-fixture');

test('de ouder stopt met betalen via de knop', { skip: h.geenBrowser(pw) }, async () => {
  const f = await maak('schoolkosten-e2e');
  let browser;
  try {
    browser = await h.startBrowser(pw);
    const open = async (token, profiel) => {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
      const page = await ctx.newPage(), fouten = h.letOpFouten(page, []);
      await page.goto(f.base + '/apps/foundation/index.html', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => !!window.Sessie);
      await page.evaluate(s => { localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); window.Sessie.zet(s); },
        { code: f.gezin.code, token, gezin: f.gezin.gezin, profiel });
      await page.goto(f.base + '/apps/foundation/school.html', { waitUntil: 'domcontentloaded' });
      return { page, klaar: async () => { assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 391, 'past op 390');
        assert.deepEqual(fouten, []); await ctx.close(); } };
    };
    const o = await open(f.gezin.token, f.gezin.profiel), vak = o.page.locator('#schoolPortaal');
    await vak.getByText('U krijgt de schoolfacturen van Noor.', { exact: false }).waitFor();
    if (process.env.RTG_BEELD) await o.page.screenshot({ path: process.env.RTG_BEELD + '/schoolkosten.png' });
    await vak.getByRole('button', { name: 'Stop met betalen' }).click();
    await vak.getByText('Nieuwe facturen gaan naar Noor.', { exact: false }).waitFor();
    await vak.getByRole('button', { name: 'Ik betaal weer' }).waitFor();
    await o.klaar();
    await f.eigen('Noor'); // de sessie van voor de verjaardag opent niets meer
    const j = await open(f.kind.Noor.token, f.gezin.kind.profiel);
    await j.page.locator('#schoolPortaal').getByText('Nieuwe schoolfacturen komen bij jou.', { exact: false }).waitFor();
    await j.klaar();
  } finally { if (browser) await browser.close(); await f.klaar(); }
});
