/* De organisator annuleert een tijdslot op een telefoon van 390 breed, en de gast ziet
   het bericht en zijn geld. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const h = require('./helper'), pw = h.laadPlaywright();
const lusFixture = require('./lib/lus-fixture');
const { datumIn, plusDagen } = require('../server/kern/tijdzone');

test('tijdslot kiezen, reden geven, bevestigen: de gast krijgt zijn geld terug', { skip: h.geenBrowser(pw) }, async () => {
  const f = await lusFixture('slot-e2e'), dag = plusDagen(datumIn(), 1);
  let browser;
  try {
    const lid = await f.lid('Gast Scherm'), baas = await f.manager('ESVEDRA');
    await h.keurLidGoed(f.base, lid.token, lid.codenaam, '1990-01-01');
    await f.ok('/api/pay/oplaad', { centen: 50000, idem: 'slot-e2e' }, lid.token);
    const t = (await f.ok('/api/ticket/koop', { supplierCode: 'ESVEDRA', activiteitId: 'a2', datum: dag, tijd: '10:00', personen: 2 }, lid.token)).ticket;
    await f.ok('/api/booking/pay', { ref: t.ref }, lid.token);
    browser = await h.startBrowser(pw);
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await ctx.addInitScript(t0 => { localStorage.setItem('rtg_sup_token', t0);
      localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, baas);
    const page = await ctx.newPage(), fouten = h.letOpFouten(page, []);
    await page.goto(f.base + '/apps/leverancier.html#tab=tickets', { waitUntil: 'domcontentloaded' });
    await page.locator('#tkDag').fill(dag);
    const knop = page.locator('[data-slotopen="a2|10:00"]');
    await page.getByText('1/', { exact: false }).first().waitFor({ state: 'attached' });
    await knop.click();
    const vorm = page.locator('[data-slotvorm]');
    await vorm.locator('[data-slotreden]').fill('Te veel wind');
    await vorm.getByRole('button', { name: 'Verder' }).click();
    await vorm.getByText('Hiermee annuleert u 1 kaartje(s)').waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 391, 'past op 390');
    await vorm.getByRole('button', { name: 'Ja, annuleer en betaal terug' }).click();
    await page.locator('#ticketsWrap').getByText('Gaat niet door: Te veel wind').waitFor();
    assert.equal((await f.ok('/api/pay/overzicht', {}, lid.token)).saldo, 50000);
    assert.equal((await f.ok('/api/notifications', {}, lid.token)).notifications[0].title, 'Uw uitje gaat niet door');
    assert.deepEqual(fouten, []);
  } finally { if (browser) await browser.close(); await f.klaar(); }
});
