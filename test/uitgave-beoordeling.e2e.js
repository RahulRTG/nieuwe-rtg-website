'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto'), fs = require('node:fs');
const { laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper'), pw = laadPlaywright();
for (const width of [390, 1440]) test('goedkeuring intrekken via het uitgavendossier op ' + width, { skip: geenBrowser(pw) }, async () => {
  let f, browser;
  try {
    f = await require('./lib/ondernemen')(); const fi = await f.lid('Fiatteur', ['directie']);
    const maak = await f.api('/api/bedrijf/uitgave/maak', { ...f.eigenaar.context, omschrijving: 'Licentie december', begunstigde: 'Licentiebedrijf',
      bedrag: 150, factuur: 'DEC-2026', iban: 'NL91ABNA0417164300', idem: crypto.randomUUID() });
    assert.equal(maak.status, 200); const id = maak.body.uitgave.id;
    assert.equal((await f.api('/api/bedrijf/keur', { ...fi.context, id, soort: 'uitgave', recht: 'geld.goedkeuren' })).status, 200);
    browser = await pw.chromium.launch(browserOpties(pw)); const ctx = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block' });
    await ctx.addInitScript(s => { localStorage.setItem('rtg_werk_sessie', JSON.stringify(s)); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, fi.context);
    const page = await ctx.newPage(), fouten = []; letOpFouten(page, fouten);
    await page.goto(f.base + '/apps/werk.html', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Open ondernemerssturing', exact: true }).click();
    await page.locator('#mKeuze').selectOption('uitgaven');
    await page.getByRole('button', { name: 'Goedkeuringen bekijken' }).click();
    const dossier = page.locator('[data-uitgave-dossier]');
    await dossier.getByText('goedgekeurd', { exact: true }).waitFor();
    assert.match(await dossier.innerText(), /EUR 150\.00/);
    await dossier.getByLabel('Reden voor intrekking').fill('Levering is nog niet compleet');
    await dossier.getByLabel('Ik trek deze goedkeuring in', { exact: false }).check();
    await dossier.getByRole('button', { name: 'Goedkeuring intrekken', exact: true }).click();
    await dossier.getByText('wacht op goedkeuring', { exact: true }).waitFor();
    assert.match(await dossier.innerText(), /Levering is nog niet compleet/);
    const betalen = await f.api('/api/bedrijf/uitgave/betaald', { ...fi.context, id, kenmerk: 'mag-niet' }); assert.equal(betalen.status, 409);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 2), false);
    fs.mkdirSync('/tmp/rtg-uitgaven-preview', { recursive: true }); await dossier.screenshot({ path: '/tmp/rtg-uitgaven-preview/intrekking-' + width + '.png' });
    assert.deepEqual(fouten, []);
  } finally { if (browser) await browser.close(); if (f) await f.sluit(); }
});
