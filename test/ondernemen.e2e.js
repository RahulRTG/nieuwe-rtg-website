'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const fs = require('node:fs');
const { laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper');
const fixture = require('./lib/ondernemen');
const pw = laadPlaywright();
for (const breedte of [390, 1440]) test('ondernemerssturing: kosten, scenario, bron openen en sessiewissel op ' + breedte, { skip: geenBrowser(pw) }, async () => {
  let f, browser;
  try {
    f = await fixture(); const id = await f.maakWerk('Eigen klant');
    const seed = await f.api('/api/bedrijf/uitgave/maak', { ...f.eigenaar.context, projectId: id,
      bedrag: 20, omschrijving: 'Materialen', begunstigde: 'Inkoop', idem: crypto.randomUUID() });
    assert.equal(seed.status, 200);
    browser = await pw.chromium.launch(browserOpties(pw));
    const context = await browser.newContext({ viewport: { width: breedte, height: 900 }, serviceWorkers: 'block' });
    await context.addInitScript(s => {
      localStorage.setItem('rtg_werk_sessie', JSON.stringify(s)); localStorage.setItem('rtg_lang', 'nl');
      localStorage.setItem('rtg_cookieinfo_v1', '1');
    }, f.eigenaar.context);
    const page = await context.newPage(), fouten = []; letOpFouten(page, fouten); page.setDefaultTimeout(15000);
    await page.goto(f.base + '/apps/werk.html', { waitUntil: 'load' });
    await page.getByRole('button', { name: 'Open ondernemerssturing', exact: true }).click();
    const paneel = page.locator('#mLijst');
    await paneel.getByRole('heading', { name: 'Uw opdrachten · 1', exact: true }).waitFor();
    const kaart = paneel.locator('[data-on-project]'); await kaart.locator(':scope > summary').click();
    await kaart.getByText('Scenario doorrekenen', { exact: true }).click();
    const s = kaart.locator('[data-on-form="scenario"]');
    await s.getByLabel('Prijs in EUR', { exact: true }).fill('150');
    await s.getByLabel('Eigen arbeid in minuten').fill('120');
    await s.getByLabel('Interne uurkosten in EUR').fill('30');
    await s.getByLabel('Overige kosten in EUR').fill('10');
    await s.getByRole('button', { name: 'Scenario berekenen' }).click();
    await s.getByRole('heading', { name: 'Scenario op uw aannames' }).waitFor();
    assert.match(await s.locator('[data-on-uit]').innerText(), /60,00/);
    assert.equal((await f.beeld()).body.opdrachten[0].geld.afgesprokenMinor, 12000);
    await kaart.getByText('Uitgave bij deze opdracht indienen', { exact: true }).click();
    const u = kaart.locator('[data-on-form="uitgave"]');
    await u.getByLabel('Omschrijving', { exact: true }).fill('Extra materiaal');
    await u.getByLabel('Begunstigde', { exact: true }).fill('Inkoop');
    await u.getByLabel('Uitgavebedrag in EUR').fill('5');
    await u.getByRole('button', { name: 'Uitgave indienen', exact: true }).click();
    await kaart.getByText('Extra materiaal', { exact: false }).waitFor({ state: 'attached' });
    assert.equal((await f.beeld()).body.opdrachten[0].geld.bekendeKostenMinor, 2500);
    if (!await kaart.evaluate(el => el.open)) await kaart.locator(':scope > summary').click();
    fs.mkdirSync('/tmp/rtg-ondernemen-preview', { recursive: true });
    await page.screenshot({ path: '/tmp/rtg-ondernemen-preview/workos-' + breedte + '.png', fullPage: true });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 2);
    assert.equal(overflow, false, 'geen horizontale pagina-overloop');
    await kaart.getByRole('button', { name: 'Open dagelijks werk', exact: true }).click();
    await page.locator('#praktijk [data-pr-werk][open]').waitFor();
    assert.equal(await page.locator('#praktijk [data-pr-werk][open]').getAttribute('data-pr-werk'), id);
    await page.getByRole('button', { name: 'Open ondernemerssturing', exact: true }).click();
    await paneel.getByRole('heading', { name: 'Uw opdrachten · 1', exact: true }).waitFor();
    // Een laat antwoord uit organisatie A mag na wissel naar B niets terugzetten.
    let los, ontvangen;
    const pauze = new Promise(r => { los = r; }), klaar = new Promise(r => { ontvangen = r; });
    await page.route('**/api/bedrijf/ondernemen', async route => { const r = await route.fetch(); ontvangen(); await pauze; await route.fulfill({ response: r }); });
    const laat = page.evaluate(() => window.RTGWerkModules.laad()); await klaar;
    const ander = await f.maakRuimte('Andere werkruimte');
    await page.evaluate(c => { window.RTGWerk.bewaar(c); window.RTGWerk.poort(); }, { werkruimte: ander.werkruimte, beheerToken: ander.beheerToken });
    los(); await laat; await page.unroute('**/api/bedrijf/ondernemen');
    await page.evaluate(() => window.RTGWerkModules.laad());
    await paneel.getByRole('heading', { name: 'Uw opdrachten · 0', exact: true }).waitFor();
    assert.equal((await paneel.innerText()).includes('Eigen klant'), false);
    assert.deepEqual(fouten, []);
  } finally { if (browser) await browser.close(); if (f) await f.sluit(); }
});
