'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
const { laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper'), fixture = require('./lib/werk-overdracht');
const pw = laadPlaywright();
for (const width of [390, 1440]) test('overdracht door ondernemer en vervanger op ' + width + 'px', { skip: geenBrowser(pw) }, async () => {
  let f, browser;
  try {
    f = await fixture(); browser = await pw.chromium.launch(browserOpties(pw)); const fouten = [];
    async function open(sessie) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block' });
      await context.addInitScript(s => { localStorage.setItem('rtg_werk_sessie', JSON.stringify(s)); localStorage.setItem('rtg_lang', 'nl');
        localStorage.setItem('rtg_cookieinfo_v1', '1'); }, sessie);
      const p = await context.newPage(); p.setDefaultTimeout(15000); letOpFouten(p, fouten);
      await p.goto(f.base + '/apps/werk.html', { waitUntil: 'domcontentloaded', timeout: 60000 });
      await p.getByRole('button', { name: 'Open ondernemerssturing', exact: true }).click();
      await p.getByRole('button', { name: 'Afwezigheid en overdracht', exact: true }).click();
      await p.getByRole('heading', { name: 'Open werk van', exact: false }).waitFor();
      return p;
    }
    const eigenaar = await open(f.eigenaar.context);
    await eigenaar.getByText('Vervanging voorstellen', { exact: true }).click();
    const voor = eigenaar.locator('[data-overdracht="voorstellen"]');
    await voor.locator('[name="naarId"]').selectOption(f.vervanger.id); await voor.locator('[name="artikelId"]').selectOption(f.artikelId);
    await voor.getByRole('textbox').fill('Samen de werkplaats en afspraak doornemen.'); await voor.getByRole('checkbox').check();
    await voor.getByRole('button', { name: 'Overdracht voorstellen', exact: true }).click();
    await eigenaar.getByText('voorgesteld', { exact: true }).first().waitFor(); assert.equal((await f.rij()).wieId, f.eigenaar.id);
    const vervanger = await open(f.vervanger.context);
    await vervanger.getByRole('button', { name: /Lees werkinstructie/ }).click();
    await vervanger.getByText('Controleer de afspraak en loop samen de ruimte door.', { exact: true }).waitFor();
    await vervanger.getByText('Deze overdracht aannemen', { exact: true }).click();
    const neem = vervanger.locator('[data-overdracht="aannemen"]');
    await neem.getByRole('textbox').fill('De ruimte, het materiaal en de afspraken samen gecontroleerd.');
    for (const vak of await neem.getByRole('checkbox').all()) await vak.check();
    await neem.getByRole('button', { name: 'Overdracht aannemen', exact: true }).click();
    await vervanger.getByText('actief', { exact: true }).first().waitFor(); assert.equal((await f.rij()).wieId, f.vervanger.id);
    assert.equal(await vervanger.locator('#vStart').isVisible(), false);
    assert.equal(await vervanger.evaluate(() => document.documentElement.scrollWidth > innerWidth + 2), false);
    assert.ok(await vervanger.locator('#vModules').evaluate(el => parseFloat(getComputedStyle(el).paddingInlineStart) >= 16));
    fs.mkdirSync('/tmp/rtg-ondernemen-preview', { recursive: true });
    await vervanger.screenshot({ path: '/tmp/rtg-ondernemen-preview/overdracht-' + width + '.png', fullPage: true });
    await vervanger.getByText('Taak teruggeven', { exact: true }).first().click();
    const terug = vervanger.locator('[data-overdracht="teruggeven"]').first();
    await terug.getByRole('textbox').fill('Ondernemer is terug; stand samen doorgenomen.'); await terug.getByRole('checkbox').check();
    await terug.getByRole('button', { name: 'Taak teruggeven', exact: true }).click();
    await vervanger.getByRole('heading', { name: 'Overige voorstellen en overdrachten · 0', exact: true }).waitFor();
    assert.equal((await f.rij()).wieId, f.eigenaar.id); assert.deepEqual(fouten, []);
  } finally { if (browser) await browser.close(); if (f) await f.sluit(); }
});
