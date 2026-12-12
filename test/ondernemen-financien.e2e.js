'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), crypto = require('node:crypto');
const { laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper');
const fixture = require('./lib/ondernemen'), verkoper = require('./lib/ondernemen-verkoper');
const pw = laadPlaywright();
for (const width of [390, 1440]) test('opdracht naar factuur, PDF, debiteuren en dertien weken op ' + width, { skip: geenBrowser(pw) }, async () => {
  let f, browser;
  try {
    f = await fixture({ DEMO_SUPPLIER: 'KIKUNOI' }); await verkoper(f); const projectId = await f.maakWerk('Financiële klant');
    if (width === 1440) {
      assert.equal((await f.doe('stap', { projectId, versie: 3, stap: 'wijziging-voorstel', akkoord: true,
        omschrijving: 'Workshop met rapport', bedragMinor: 18000, toelichting: 'Rapport gevraagd' })).status, 200);
      const p = (await f.beeld()).body.opdrachten[0];
      assert.equal((await f.doe('stap', { projectId, versie: p.versie, stap: 'wijziging-akkoord', akkoord: true,
        wijzigingId: p.afspraak.wijzigingen[0].id, toelichting: 'Klant bevestigt 180 euro' })).status, 200);
    }
    const taak = await f.api('/api/bedrijf/taak/maak', { ...f.eigenaar.context, projectId, titel: 'Advies uitvoeren', idem: crypto.randomUUID() });
    const controle = await f.lid('Urencontroleur', ['directie']);
    browser = await pw.chromium.launch(browserOpties(pw));
    const context = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block', acceptDownloads: true });
    await context.addInitScript(s => {
      localStorage.setItem('rtg_werk_sessie', JSON.stringify(s)); localStorage.setItem('rtg_lang', 'nl');
      localStorage.setItem('rtg_cookieinfo_v1', '1');
    }, f.eigenaar.context);
    const page = await context.newPage(), fouten = []; letOpFouten(page, fouten); page.setDefaultTimeout(15000);
    await page.goto(f.base + '/apps/werk.html', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.getByRole('button', { name: 'Open ondernemerssturing', exact: true }).click();
    const kaart = page.locator('#mLijst [data-on-project]'); await kaart.locator(':scope > summary').click();
    await kaart.getByText('Uren bij deze opdracht', { exact: true }).click();
    await kaart.getByRole('button', { name: 'Urenregistratie openen' }).click();
    const uren = kaart.locator('[data-on-uren="schrijf"]');
    await uren.getByLabel('Minuten', { exact: true }).fill('90');
    await uren.getByLabel('Uitgevoerd werk').fill('Advies voor de klant');
    await uren.getByLabel('Factureerbare tijd').check();
    await uren.getByRole('button', { name: 'Uren indienen' }).click();
    await kaart.getByText('Geschreven uren: 1.5.', { exact: false }).waitFor({ state: 'attached' });
    const geschreven = (await f.api('/api/bedrijf/uren/beeld', { ...f.eigenaar.context, projectId })).body.taken[0].regels[0];
    const beoordeeld = await f.api('/api/bedrijf/uren/wijzig', { ...controle.context, taakId: taak.body.taak.id, regelId: geschreven.id, versie: geschreven.versie,
      handeling: 'goedkeuren', reden: 'Werk gecontroleerd', idem: crypto.randomUUID() });
    assert.equal(beoordeeld.status, 200);
    await page.evaluate(() => window.RTGWerkModules.laad());
    await kaart.locator(':scope > summary').click();
    await kaart.getByText('Factuur maken', { exact: true }).click();
    const formulier = kaart.locator('[data-on-factuur]');
    await formulier.getByRole('checkbox').check();
    await formulier.getByLabel('Uw btw-percentage').fill('21');
    await formulier.getByRole('button', { name: 'Factuurvoorbeeld controleren' }).click();
    await formulier.getByRole('button', { name: 'Bevestigen en factuur boeken' }).click();
    await kaart.locator('[data-on-factuur-pdf]').waitFor({ state: 'attached' });
    if (!await kaart.evaluate(el => el.open)) await kaart.locator(':scope > summary').click();
    const download = page.waitForEvent('download'); await kaart.getByRole('button', { name: 'Factuur downloaden' }).click();
    const d = await download; assert.equal(await d.failure(), null);
    assert.equal(fs.readFileSync(await d.path()).subarray(0, 5).toString(), '%PDF-');
    await kaart.getByText('Ontvangsten en betwisting', { exact: true }).click();
    await kaart.getByRole('button', { name: 'Factuurafwikkeling openen' }).click();
    const af = kaart.locator('[data-on-afwikkeling]');
    await af.getByLabel('Bedrag in EUR', { exact: true }).fill('40');
    await af.getByLabel('Afschriftreferentie (bij ontvangst)').fill('BANK-1');
    await af.getByLabel('Ontvangstdatum').fill(new Date().toISOString().slice(0, 10));
    await af.getByLabel('Toelichting').fill('Afschrift handmatig gecontroleerd');
    await af.getByRole('checkbox').check();
    await af.getByRole('button', { name: 'Opgave vastleggen' }).click();
    await kaart.getByText('Openstaand: € ' + (width === 1440 ? '140' : '80') + ',00', { exact: false }).waitFor();
    await page.locator('#mKeuze').selectOption('financien');
    await page.getByRole('heading', { name: 'Kasvooruitblik · 13 weken', exact: true }).waitFor();
    assert.equal(await page.locator('#mLijst tbody tr').count(), 13);
    assert.ok((await page.locator('#mExtra').innerText()).includes((width === 1440 ? '140' : '80') + ',00'));
    await page.getByText('Eigen beginsaldo vastleggen', { exact: true }).click();
    const saldo = page.locator('[data-on-kassaldo]');
    await saldo.getByLabel('Door u gecontroleerd saldo in EUR').fill('500');
    await saldo.getByRole('checkbox').check();
    await saldo.getByRole('button', { name: 'Saldo vastleggen' }).click();
    await page.getByText('Beginsaldo door u opgegeven op', { exact: false }).waitFor();
    const financieel = (await f.api('/api/bedrijf/ondernemen/financien', f.eigenaar.context)).body;
    assert.equal(financieel.kas.stand.start, 500);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 2), false);
    fs.mkdirSync('/tmp/rtg-ondernemen-preview', { recursive: true });
    await page.screenshot({ path: '/tmp/rtg-ondernemen-preview/financien-' + width + '.png', fullPage: true });
    // Een financieel antwoord uit de vorige werkruimte mag niet terugkeren.
    let los, ontvangen;
    const pauze = new Promise(r => { los = r; }), klaar = new Promise(r => { ontvangen = r; });
    await page.route('**/api/bedrijf/ondernemen/financien', async route => { const r = await route.fetch(); ontvangen(); await pauze; await route.fulfill({ response: r }); });
    const laat = page.evaluate(() => window.RTGWerkModules.laad()); await klaar;
    const ander = await f.maakRuimte('Andere financiële context');
    await page.evaluate(c => { window.RTGWerk.bewaar(c); window.RTGWerk.poort(); }, { werkruimte: ander.werkruimte, beheerToken: ander.beheerToken });
    los(); await laat; await page.unroute('**/api/bedrijf/ondernemen/financien');
    assert.equal((await page.locator('#mLijst').innerText()).includes('Financiële klant'), false);
    assert.deepEqual(fouten, []);
  } finally { if (browser) await browser.close(); if (f) await f.sluit(); }
});
