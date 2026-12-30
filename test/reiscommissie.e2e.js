/* De commissie op een reis in een echte browser, op telefoon en computer: het bureau
   ziet haar in het offerteformulier, in de afrekening van de reis en in zijn
   boekhouding. Draai: node --test test/reiscommissie.e2e.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { startServer, stopHard, letOpFouten, laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const { maakReisketenFixture, goed } = require('./lib/reisketen-fixture');
const { afspraak, verkoopReis, ronde } = require('./lib/reiscommissie-keten');
const pw = laadPlaywright(), skip = geenBrowser(pw);
const FOTO = process.env.FOTO_MAP;

for (const width of [390, 1280]) test('het bureau ziet de commissie over zijn eigen deel (' + width + ')', { skip }, async () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-reiscommissiescherm-'));
  const srv = await startServer({ env: { RTG_DATA_DIR: map, SMTP_URL: '', OFFICE_CODE: 'RTG-OFFICE', RTG_COMMERCIE_RONDE_MS: '3600000' } });
  let browser;
  try {
    const x = await maakReisketenFixture(srv.base, { datamap: map, betaaldeReizigers: ['81'] });
    await afspraak(x);
    const reis = goed(await x.api('/api/reisbureau/keten/start', { titel: 'Week Ibiza', bestemming: 'Ibiza',
      supplierCode: x.bureau.code, idem: 'reisscherm-start' }, x.reiziger.token), 'start').reis;
    browser = await pw.chromium.launch(browserOpties(pw));
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
    await ctx.addInitScript(t => { localStorage.setItem('rtg_sup_token', t); localStorage.setItem('rtg_sup_station', 'kantoor');
      localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_keuken_lichtstand', 'donker'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, x.bureau.token);
    const page = await ctx.newPage(), fouten = letOpFouten(page, []); page.setDefaultTimeout(20000);
    const foto = async (deel, naam) => { if (!FOTO) return;
      await deel.evaluate(e => e.scrollIntoView({ block: 'center' })); await page.screenshot({ path: path.join(FOTO, naam + '-' + width + '.png') }); };
    const naarKantoor = async deel => {
      await page.goto(srv.base + '/apps/leverancier.html', { waitUntil: 'domcontentloaded' });
      await page.locator('#station.on').waitFor();
      await page.locator('.poort-kaart [data-sluit]').waitFor({ state: 'attached' });
      const later = page.locator('.poort-waas:not([hidden]) [data-sluit]'); if (await later.isVisible()) await later.click();
      await page.locator('[data-ksec="' + deel + '"]').click();
    };
    const naarReizen = async () => { await naarKantoor('reiscontracten'); return page.locator('#zaakReisContracten'); };
    let host = await naarReizen();
    await host.getByRole('button', { name: 'Offerte opstellen', exact: true }).click();
    const form = host.locator('form'), vul = (naam, w) => form.locator('[name="' + naam + '"]').fill(w);
    assert.match(await form.locator('[data-reis-commissie]').innerText(), /eigen deel zonder btw: 15%\./);
    assert.equal(await form.locator('[data-programmamoment]').first().isVisible(), false, 'zonder programma staan zijn velden dicht');
    for (const naam of ['contractpartij', 'factureert']) await vul(naam, 'Proefbureau');
    await vul('aansprakelijk', 'Verklaring in deze proef.'); await vul('voorwaarden', 'Lokale proef, geen echte reservering.');
    await vul('geldigTot', new Date(Date.now() + 86400000).toISOString().slice(0, 16));
    await vul('wat', 'Verblijf'); await vul('supplierCode', x.hotel.code); await vul('productRef', 'KAMER-1');
    await vul('centen', '100000'); await vul('verschuldigdCenten', '90000');
    assert.match(await form.locator('[data-reis-commissie]').innerText(), /Verkoop min leveranciers: €\s?100,00/);
    const bied = form.getByRole('button', { name: 'Offerte ter beoordeling aanbieden', exact: true });
    await bied.click();
    assert.equal(await form.locator('[name="btwGebied"]').evaluate(e => e.validity.valueMissing), true, 'zonder plaats gaat er niets weg');
    await form.locator('[name="btwGebied"]').selectOption('buiten-eu');
    await foto(form.locator('[data-reis-commissie]'), 'offerte');
    await bied.click();
    await host.getByText('Offerte 1:', { exact: false }).waitFor();

    await verkoopReis(x, reis, { metOfferte: false });
    assert.equal((await ronde(x)).centen, 1815);
    host = await naarReizen();
    await host.getByRole('button', { name: 'Controleer afrekening in grootboek', exact: true }).click();
    const kaart = host.locator('[data-commissie-stand="verrekend"]');
    await kaart.waitFor();
    assert.match(await kaart.innerText(), /eigen deel: €\s?100,00[\s\S]*15% = €\s?15,00 \+ €\s?3,15 btw[\s\S]*ingehouden/);
    await foto(kaart, 'afrekening');

    await naarKantoor('fin');
    await page.waitForSelector('#vaKaart .st-row', { state: 'attached' });
    const boek = page.locator('#vaKaart');
    if (!await boek.locator('.st-row').first().isVisible()) await boek.locator('h3').first().click();
    const rij = boek.locator('.st-row', { hasText: 'Week Ibiza' });
    assert.match(await rij.innerText(), /verkocht voor €\s?1\.000,00[\s\S]*over €\s?100,00 eigen deel zonder btw[\s\S]*18,15/);
    const kleur = q => boek.locator(q).first().evaluate(e => getComputedStyle(e).color);
    assert.equal(await kleur('.st-row .sub'), await kleur('.tkc-who'), 'de rekenregel is even leesbaar als de uitleg');
    await foto(rij, 'boekhouding');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'geen zijwaarts schuiven');
    assert.deepEqual(fouten, []);
  } finally { if (browser) await browser.close(); await stopHard(srv.child); fs.rmSync(map, { recursive: true, force: true }); }
});
