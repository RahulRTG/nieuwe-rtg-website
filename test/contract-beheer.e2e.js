'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
const { laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper'), pw = laadPlaywright();
for (const width of [390, 1440]) test('contracteigenaar, licentie, gemiste deadline en factuur via de bediening op ' + width, { skip: geenBrowser(pw) }, async () => {
  let x, browser;
  try {
    x = await require('./lib/contract-beheer')(); browser = await pw.chromium.launch(browserOpties(pw));
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block' });
    await ctx.addInitScript(s => { localStorage.setItem('rtg_werk_sessie', JSON.stringify(s)); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, x.f.eigenaar.context);
    const page = await ctx.newPage(), fouten = []; letOpFouten(page, fouten); page.setDefaultTimeout(20000);
    await page.goto(x.f.base + '/apps/werk.html', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Open ondernemerssturing', exact: true }).click(); await page.locator('#mKeuze').selectOption('recht');
    const kaart = page.locator('[data-contract]'); await kaart.locator(':scope > summary').click();
    await kaart.getByRole('button', { name: 'Contractbeheer openen' }).click(); const vak = kaart.locator('[data-contract-beheer]');
    await vak.getByLabel('Contracteigenaar').selectOption(x.f.eigenaar.id);
    await vak.getByLabel('Gekoppelde licentie').selectOption('Software');
    await vak.getByLabel('Beheerbesluit').selectOption('opzegging-voorbereiden');
    await vak.getByLabel('Onderbouwing').fill('Te weinig gebruik voor verlenging');
    await vak.getByRole('button', { name: 'Contractbeheer opslaan' }).click();
    await vak.getByText('De berekende opzegdag is verstreken.', { exact: false }).waitFor();
    assert.equal((await x.lezen()).body.historie.length, 0);
    await vak.getByLabel('De opzegdag is verstreken', { exact: false }).check();
    await vak.getByRole('button', { name: 'Contractbeheer opslaan' }).click();
    await page.locator('#melding').getByText('Contractbeheer opgeslagen.', { exact: true }).waitFor();
    const tekst = await vak.innerText(); assert.match(tekst, /3 gekocht · 1 toegewezen · 2 vrij/); assert.ok(tekst.includes(x.dag(-10)));
    assert.equal((await x.lezen()).body.contract.status, 'actief');
    await vak.getByText('Uitgave bij dit contract indienen', { exact: true }).click(); const form = vak.locator('[data-contract-uitgave]');
    await form.getByLabel('Omschrijving', { exact: true }).fill('Factuur december'); await form.getByLabel('Factuurnummer', { exact: true }).fill('DEC-BROWSER');
    await form.getByLabel('Factuurbedrag in EUR').fill('10'); await form.getByLabel('IBAN op de factuur').fill('NL91ABNA0417164300');
    await form.getByRole('button', { name: 'Uitgave indienen', exact: true }).click();
    await form.getByText('Afzonderlijke goedkeuring blijft nodig', { exact: false }).waitFor();
    const uitgaven = (await x.roep('uitgaven')).body.uitgaven; assert.equal(uitgaven.length, 1); assert.equal(uitgaven[0].contractId, x.id);
    assert.equal(uitgaven[0].bedrag, '10.00'); assert.equal(uitgaven[0].stand, 'wacht op goedkeuring');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 2), false);
    await page.mouse.move(0, 0);
    fs.mkdirSync('/tmp/rtg-contract-preview', { recursive: true }); await vak.screenshot({ path: '/tmp/rtg-contract-preview/beheer-' + width + '.png' });
    assert.deepEqual(fouten, []);
  } finally { if (browser) await browser.close(); if (x) await x.f.sluit(); }
});
