'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, stopHard, laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const { haalSessies, opslagVoor } = require('../scripts/lib/proefsessies');
const { rijen, maakContext, meetIngang, bedien } = require('../scripts/appwerkt');
const pw = laadPlaywright();
let srv, browser, sessies;
test.before(async () => {
  if (geenBrowser(pw)) return;
  srv = await startServer({ env: { SMTP_URL: '' } });
  const uit = await haalSessies(srv.base, ['lid', 'gezin']);
  assert.deepEqual(uit.overgeslagen, []);
  sessies = uit.sessies;
  browser = await pw.chromium.launch(browserOpties(pw));
});
test.after(async () => {
  if (browser) await browser.close();
  if (srv) await stopHard(srv.child);
});
for (const naam of ['kwesties', 'buurtruil', 'geven']) {
  test('APPWERKT gebruikt de persoonlijke toegang van ' + naam, { skip: geenBrowser(pw) }, async () => {
    const rij = rijen().find(r => r.functie === 'link:' + naam);
    const ctx = await maakContext(browser, opslagVoor({ [rij.persona]: sessies[rij.persona] }));
    try {
      const page = await ctx.newPage();
      await page.goto(srv.base + rij.pad);
      assert.equal(await page.locator('#poort').isVisible(), false,
        'de persoonlijke ingang mag geen leden-inlogpoort tonen: ' + naam);
      if (naam === 'kwesties') {
        await page.locator('#app').waitFor();
        await page.close();
        const uit = await bedien(ctx, srv.base, meetIngang(rij));
        assert.ok(uit.gevonden >= 3, 'de ledenproef bereikt de eigen kwestiebediening');
        assert.equal(uit.geklikt, uit.gevonden);
        assert.deepEqual(uit.crash.concat(uit.serverfout), []);
      } else if (naam === 'buurtruil') {
        await page.locator('#steden').getByText('Er is nog geen afdeling open.', { exact: false }).waitFor();
        assert.equal(await page.locator('#inhoud').isVisible(), false, 'zonder geopende stad ontstaat geen aanbod');
      } else {
        await page.locator('#dicht').waitFor();
        assert.equal(await page.locator('#app').isVisible(), false, 'een ledenaccount opent de giftstand niet');
      }
    } finally { await ctx.close(); }
  });
}
