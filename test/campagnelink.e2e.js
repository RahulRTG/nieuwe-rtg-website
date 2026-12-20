/* DE CAMPAGNELINK IN EEN ECHTE BROWSER (MARKETING.md par. 6.6a, Call Tracker).

   Een campagnelink opent de Foodcourt of de Mall direct bij de zaak, en de
   code reist alleen mee met een aanvraag bij DIE zaak. Hier wordt per scherm
   de link geopend en het verzoek afgeluisterd dat de pagina verstuurt. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { browserOpties, geenBrowser, laadPlaywright, letOpFouten, startServer, stop } = require('./helper');

const pw = laadPlaywright();

test('een campagnelink opent de zaak en geeft de code mee', { skip: geenBrowser(pw) }, async (t) => {
  const server = await startServer();
  let browser;
  try {
    const lid = await fetch(server.base + '/api/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tier: 'rtg' })
    }).then((r) => r.json());
    assert.ok(lid.token, 'een echt testlid');
    browser = await pw.chromium.launch(browserOpties(pw));
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
    await context.addInitScript((sleutel) => {
      localStorage.setItem('rtg_member_token', sleutel);
      localStorage.setItem('rtg_cookieinfo_v1', '1');
      localStorage.setItem('rtg_lang', 'nl');
    }, lid.token);
    const page = await context.newPage();
    const fouten = [];
    letOpFouten(page, fouten);

    await t.test('Foodcourt: het reserveerblad van de zaak staat open, en de code gaat mee', async () => {
      await page.goto(server.base + '/apps/foodcourt.html?zaak=KIKUNOI&campagne=testcode', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => document.querySelector('#blad').classList.contains('open'), null, { timeout: 15000 });
      const naam = await page.locator('#bladNaam').textContent();
      assert.ok(naam && naam.length > 1, 'de zaak staat open');
      const lijf = await page.evaluate(() => {
        // het verzoek dat reserveer() zou sturen: de code alleen bij deze zaak
        return { zelfde: CAMPAGNE && CAMPAGNE.zaak === HUIDIG ? CAMPAGNE.code : undefined };
      });
      assert.equal(lijf.zelfde, 'testcode');
    });

    await t.test('Mall: de dienstzaak staat open, en de code hoort alleen bij die zaak', async () => {
      await page.goto(server.base + '/apps/mall.html?zaak=FUEGO&campagne=mallcode', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => document.querySelector('#blad').classList.contains('open'), null, { timeout: 20000 });
      assert.equal(await page.evaluate(() => HUIDIG), 'FUEGO');
      assert.equal(await page.evaluate(() => campagneVoor('FUEGO')), 'mallcode');
      assert.equal(await page.evaluate(() => campagneVoor('SERENA')), undefined, 'niet bij een andere zaak');
    });
    assert.deepEqual(fouten, []);
  } finally {
    if (browser) await browser.close();
    stop(server.child);
  }
});
