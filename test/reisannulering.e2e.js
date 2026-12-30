/* Annuleren en terugkrijgen in een echte browser: het bureau doet een voorstel, de
   reiziger aanvaardt het en ziet zijn geld terug, de leverancier beslist over zijn deel.
   Draai: node --test test/reisannulering.e2e.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { startServer, stopHard, letOpFouten, laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const { maakReisketenFixture, goed } = require('./lib/reisketen-fixture');
const { verkoopReis } = require('./lib/reiscommissie-keten');
const pw = laadPlaywright(), skip = geenBrowser(pw);
const FOTO = process.env.FOTO_MAP;

for (const width of [390, 1280]) test('van annuleringsvraag tot geld terug (' + width + ')', { skip }, async () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-reisannuleringscherm-'));
  const srv = await startServer({ env: { RTG_DATA_DIR: map, SMTP_URL: '', OFFICE_CODE: 'RTG-OFFICE' } });
  let browser;
  try {
    const x = await maakReisketenFixture(srv.base, { datamap: map, betaaldeReizigers: ['81'] });
    let reis = goed(await x.api('/api/reisbureau/keten/start', { titel: 'Week Ibiza', bestemming: 'Ibiza',
      supplierCode: x.bureau.code, idem: 'annuleerscherm-start' }, x.reiziger.token), 'start').reis;
    reis = await verkoopReis(x, reis, { levering: false });
    const saldo = async () => goed(await x.api('/api/pay/overzicht', {}, x.reiziger.token), 'saldo').saldo, voor = await saldo();
    browser = await pw.chromium.launch(browserOpties(pw));
    const fouten = [];
    async function open(token, zaak, deel) {
      const ctx = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
      await ctx.addInitScript(({ t, z }) => { localStorage.setItem(z ? 'rtg_sup_token' : 'rtg_member_token', t); if (z) localStorage.setItem('rtg_sup_station', 'kantoor');
        localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, { t: token, z: zaak });
      const page = await ctx.newPage(); letOpFouten(page, fouten); page.setDefaultTimeout(20000);
      await page.goto(srv.base + (zaak ? '/apps/leverancier.html' : '/apps/reisbureau.html'), { waitUntil: 'domcontentloaded' });
      if (!zaak) return { page, host: page.locator('#reisKeten') };
      await page.locator('#station.on').waitFor();
      await page.locator('.poort-kaart [data-sluit]').waitFor({ state: 'attached' });
      const later = page.locator('.poort-waas:not([hidden]) [data-sluit]'); if (await later.isVisible()) await later.click();
      await page.locator('[data-ksec="' + deel + '"]').click();
      return { page, host: page.locator('#ksec-' + deel + ', #zaakReisContracten').first() };
    }
    const foto = async (o, deel, naam) => { if (!FOTO) return;
      await deel.evaluate(e => e.scrollIntoView({ block: 'center' })); await o.page.screenshot({ path: path.join(FOTO, naam + '-' + width + '.png') }); };
    const past = async o => assert.equal(await o.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'geen zijwaarts schuiven');

    const lid = await open(x.reiziger.token, false), vraag = lid.host.locator('[data-nazorg-vraag]');
    await vraag.locator('[name="soort"]').selectOption('annulering');
    await vraag.locator('[name="onderdelen"][value="fiets"]').check();
    await vraag.locator('[name="toelichting"]').fill('Wij gaan toch niet fietsen.');
    await vraag.locator('[data-nazorg-verstuur]').click();
    await lid.host.locator('[data-nazorg-id]').waitFor();

    const bureau = await open(x.bureau.token, true, 'reiscontracten'), form = bureau.page.locator('#zaakReisContracten [data-nazorg-antwoord]');
    await form.getByLabel('Doe een annuleringsvoorstel met bedragen.').check();
    await form.getByLabel('terug aan reiziger').fill('149.95'); await form.getByLabel('lager bedrag voor leverancier').fill('90');
    await form.locator('[name="bronRef"]').fill('VOORWAARDEN-ART-4'); await form.locator('[name="toelichting"]').fill('Wij houden 50,05 euro kosten.');
    await foto(bureau, form, 'voorstel'); await past(bureau);
    await form.locator('[data-nazorg-verstuur]').click();
    await bureau.page.locator('#zaakReisContracten').getByText('Annuleringsvoorstel, niet uitgevoerd.', { exact: false }).waitFor();
    assert.equal(await saldo(), voor);

    await lid.page.getByRole('button', { name: 'Controleer mijn reiscontracten', exact: true }).click();
    const doe = lid.host.getByRole('button', { name: 'Annuleer volgens dit voorstel', exact: true });
    await doe.waitFor(); await doe.click();
    await lid.host.getByText('Bevestig eerst dat u wilt annuleren.').waitFor();
    assert.equal(await saldo(), voor, 'zonder vinkje gebeurt er niets');
    await lid.host.locator('[data-annuleer-akkoord]').check();
    await foto(lid, doe, 'akkoord');
    await doe.click();
    const terug = lid.host.locator('[data-teruggave-stand="terugbetaald"]'); await terug.waitFor();
    assert.match(await terug.innerText(), /€\s?149,95 is terugbetaald op .* op uw RTG Pay-tegoed/);
    assert.equal(await saldo(), voor + 14995);
    assert.equal(await doe.count(), 0);
    assert.equal(await lid.host.locator('[data-nazorg-vraag] [value="fiets"]').count(), 0, 'geannuleerd is niet nog eens te kiezen');
    await foto(lid, terug, 'terugbetaald'); await past(lid);

    const lev = await open(x.fiets.token, true, 'reiscontracten'), opdracht = lev.page.locator('[data-reisopdracht="fiets"]');
    await opdracht.getByText('vraagt u', { exact: false }).waitFor();
    assert.match(await opdracht.innerText(), /na annulering: €\s?170,00[\s\S]*€\s?90,00 minder/);
    await opdracht.locator('[name="bewijsRef"]').fill('AKKOORD-1');
    await foto(lev, opdracht, 'leverancier');
    await opdracht.getByRole('button', { name: 'Aanvaard lagere vergoeding', exact: true }).click();
    await opdracht.getByText('geannuleerd met de lagere vergoeding', { exact: false }).waitFor();
    assert.match(await opdracht.innerText(), /na annulering: €\s?80,00/); await past(lev);
    assert.deepEqual(fouten, []);
  } finally { if (browser) await browser.close(); await stopHard(srv.child); fs.rmSync(map, { recursive: true, force: true }); }
});
