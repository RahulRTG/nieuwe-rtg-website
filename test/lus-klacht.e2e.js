/* De klachtlus op de schermen: het lid op een telefoon van 390 breed (Mijn Mall),
   de medewerker op de Ledenbalie. Elke knop wordt echt ingedrukt. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const h = require('./helper'), pw = h.laadPlaywright();
const lusFixture = require('./lib/lus-fixture');

test('klacht, besluit, bezwaar en een tweede besluit gaan via de knoppen', { skip: h.geenBrowser(pw) }, async () => {
  const f = await lusFixture('klacht-e2e');
  let browser;
  try {
    const lid = await f.lid('Klacht Scherm');
    const st = await f.ok('/api/onboarding/status', {}, lid.token);
    await f.ok('/api/onboarding/teken', { naam: 'Klacht Scherm', akkoord: true, contractVersion: st.contract.versie }, lid.token);
    const { menu } = await f.ok('/api/supplier/menu/get', { code: 'KIKUNOI' }, lid.token);
    const order = (await f.ok('/api/order', { supplierCode: 'KIKUNOI', items: [{ id: menu.find(x => !x.uitverkocht && x.station !== 'bar').id, qty: 1 }], naarKassa: true }, lid.token)).order;
    browser = await h.startBrowser(pw);
    const open = async (pad, sleutel, token, width) => {
      const ctx = await browser.newContext({ viewport: { width, height: 844 }, serviceWorkers: 'block' });
      await ctx.addInitScript(([k, t]) => { localStorage.setItem(k, t);
        localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, [sleutel, token]);
      const page = await ctx.newPage(), fouten = h.letOpFouten(page, []);
      await page.goto(f.base + pad, { waitUntil: 'domcontentloaded' });
      return { page, fouten, ctx };
    };
    const breed = p => p.evaluate(() => document.documentElement.scrollWidth);

    // de app wijst erheen
    const app = await open('/apps/app.html?pas=rtg#tab=terplaatse', 'rtg_member_token', lid.token, 390);
    const link = app.page.locator('#myOrders a', { hasText: 'Klacht' });
    await link.waitFor();
    assert.equal(await link.getAttribute('href'), '/apps/mijnmall.html?klachtover=order:' + order.ref + '#bestellingen');
    await app.ctx.close();

    const l = await open('/apps/mijnmall.html#bestellingen', 'rtg_member_token', lid.token, 390);
    await l.page.locator('[data-klachtbij="order:' + order.ref + '"] button').click();
    const vorm = l.page.locator('[data-klachtvorm]');
    await vorm.locator('textarea').fill('De soep was koud en niemand kwam kijken.');
    await vorm.getByRole('button', { name: 'Klacht versturen' }).click();
    const kaart = l.page.locator('[data-klacht]');
    await kaart.getByText('De soep was koud en niemand kwam kijken.').waitFor();
    assert.ok(await breed(l.page) <= 391, 'past op 390');

    const beslis = async (token, knop, uitleg) => {
      const k = await open('/apps/kantoren.html?kamer=balie', 'rtg_office_token', token, 390);
      const rij = k.page.locator('#balKlachtRij [data-klachtrij]');
      await rij.waitFor();
      if (!knop) { await rij.getByText('Een andere medewerker bekijkt dit bezwaar.').waitFor(); assert.equal(await rij.locator('button').count(), 0); }
      else { await rij.locator('input').fill(uitleg); await rij.getByRole('button', { name: knop, exact: true }).click();
        await k.page.locator('#balKlachtRij').getByText('Er staan geen klachten open.').waitFor(); }
      assert.ok(await breed(k.page) <= 391); assert.deepEqual(k.fouten, []);
      await k.ctx.close();
    };
    await beslis(f.een, 'Afwijzen', 'De keuken meldt dat de soep warm was.');

    const m = (await f.ok('/api/notifications', {}, lid.token)).notifications.find(n => n.title === 'Uw klacht');
    await l.page.goto(f.base + m.link, { waitUntil: 'domcontentloaded' });
    await kaart.getByText('De keuken meldt dat de soep warm was.').waitFor();
    await kaart.getByRole('button', { name: 'Ik ben het er niet mee eens' }).click();
    await kaart.locator('textarea').fill('Er staat een foto bij de zaak zelf.');
    await kaart.getByRole('button', { name: 'Bezwaar versturen' }).click();
    await kaart.getByText('Een andere medewerker kijkt opnieuw.', { exact: true }).waitFor();

    await beslis(f.een, null);
    await beslis(f.twee, 'Opgelost', 'U heeft gelijk. De zaak betaalt het terug.');
    await l.page.reload({ waitUntil: 'domcontentloaded' });
    await kaart.getByText('U heeft gelijk. De zaak betaalt het terug.').waitFor();
    assert.equal(await kaart.getByRole('button', { name: 'Ik ben het er niet mee eens' }).count(), 0);
    assert.deepEqual(l.fouten, []);
  } finally { if (browser) await browser.close(); await f.klaar(); }
});
