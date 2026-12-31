/* Op de werkplek van een zaak: een tik op een melding opent het tabblad waar hij over
   gaat, en een antwoord van RTG Service opent het gesprek zelf. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const h = require('./helper'), pw = h.laadPlaywright();
const lusFixture = require('./lib/lus-fixture');

test('een melding op de werkplek opent zijn onderwerp', { skip: h.geenBrowser(pw) }, async () => {
  const f = await lusFixture('meldingzaak');
  let browser;
  try {
    const manager = (await f.ok('/api/supplier/roster', { code: 'KIKUNOI' })).staff.find(s => s.role === 'manager');
    const zaakTok = (await f.ok('/api/supplier/login', { code: 'KIKUNOI', staffId: manager.id, pin: '1234' })).token;
    const lid = await f.lid('Gast');
    const { menu } = await f.ok('/api/supplier/menu/get', { code: 'KIKUNOI' }, lid.token);
    const order = (await f.ok('/api/order', { supplierCode: 'KIKUNOI', items: [{ id: menu.find(x => !x.uitverkocht && x.station !== 'bar').id, qty: 1 }], naarKassa: true }, lid.token)).order;
    await f.ok('/api/annuleer', { soort: 'order', ref: order.ref }, lid.token);
    const zaak = (await f.ok('/api/supplier/service/open', { titel: 'De bon print niet', tekst: 'Sinds vanochtend.' }, zaakTok)).zaak;
    await f.ok('/api/office/service/bericht', { id: zaak.id, tekst: 'Zet de printer eens uit en aan.' }, f.een);

    browser = await h.startBrowser(pw);
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await ctx.addInitScript(t => { localStorage.setItem('rtg_sup_token', t); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, zaakTok);
    const page = await ctx.newPage(), fouten = h.letOpFouten(page, []);
    await page.goto(f.base + '/apps/leverancier.html', { waitUntil: 'domcontentloaded' });
    const lijst = page.locator('#notifList');
    await lijst.locator('a.notif-item').first().waitFor({ state: 'attached' });
    const links = await lijst.locator('a.notif-item').evaluateAll(as => as.map(a => a.getAttribute('href')));
    const naar = links.find(p => p.startsWith('/apps/leverancier.html#tab='));
    assert.ok(naar, 'de geannuleerde bestelling is een link: ' + links.join(' '));
    await page.evaluate(() => document.getElementById('bell').click());
    await lijst.locator('a[href="' + naar + '"]').first().click();
    await page.locator('.view.active[data-view="' + naar.split('=')[1] + '"]').waitFor();
    assert.equal(await page.locator('#notifPanel.open').count(), 0);

    await page.evaluate(() => document.getElementById('bell').click());
    await lijst.locator('a[href="/apps/leverancier-service.html#zaak=' + zaak.id + '"]').first().click();
    await page.waitForURL(/leverancier-service\.html/);
    await page.getByText('Zet de printer eens uit en aan.').first().waitFor();

    // een koude start op een tabblad dat deze zaak niet heeft, valt terug op het overzicht
    await page.goto(f.base + '/apps/leverancier.html?v=2#tab=bestaatniet', { waitUntil: 'domcontentloaded' });
    await page.locator('.view.active[data-view="home"]').waitFor();
    assert.deepEqual(fouten, []);
  } finally { if (browser) await browser.close(); await f.klaar(); }
});
