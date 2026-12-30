/* Het besluit en het bezwaar op de schermen, op een telefoon van 390 breed: de
   medewerker op de Ledenbalie, de maker op het scherm van zijn eigen clip. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const h = require('./helper'), pw = h.laadPlaywright();
const lusFixture = require('./lib/lus-fixture');

test('weghalen, bezwaar en terugzetten gaan via de knoppen', { skip: h.geenBrowser(pw) }, async () => {
  const f = await lusFixture('moderatie-e2e');
  let browser;
  try {
    const maker = await f.lid('Maker Scherm'), melder = await f.lid('Melder Scherm');
    for (const l of [maker, melder]) h.maakBetaaldRtgTestaccount(f.map, l.email);
    const id = (await f.ok('/api/clips/maak', { titel: 'Avond aan zee', duurS: 12 }, maker.token)).id;
    await f.ok('/api/clips/meld', { id, reden: 'Reclame' }, melder.token);
    browser = await h.startBrowser(pw);
    const open = async (pad, sleutel, token) => {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
      await ctx.addInitScript(([k, t]) => { localStorage.setItem(k, t);
        localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, [sleutel, token]);
      const page = await ctx.newPage(), fouten = h.letOpFouten(page, []);
      await page.goto(f.base + pad, { waitUntil: 'domcontentloaded' });
      return { page, fouten, ctx };
    };
    const past = async p => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth) <= 391, 'past op 390');
    const beslis = async (token, knop, uitleg) => {
      const k = await open('/apps/kantoren.html?kamer=balie', 'rtg_office_token', token);
      const rij = k.page.locator('.betaal-waarschuwing', { hasText: 'Avond aan zee' });
      await rij.waitFor();
      if (!knop) { await rij.getByText('Een andere medewerker bekijkt dit bezwaar.').waitFor(); assert.equal(await rij.locator('button').count(), 0); }
      else {
        assert.ok(!(await rij.textContent()).includes(melder.codenaam));
        await rij.locator('input').fill(uitleg);
        await rij.getByRole('button', { name: knop, exact: true }).click();
        await rij.waitFor({ state: 'detached' });
      }
      await past(k.page); assert.deepEqual(k.fouten, []);
      await k.ctx.close();
    };
    await beslis(f.een, 'Weghalen', 'Reclame voor een derde partij.');

    const m = (await f.ok('/api/notifications', {}, maker.token)).notifications.find(n => n.title === 'RTG Clips');
    const l = await open(m.link, 'rtg_member_token', maker.token);
    const blok = l.page.locator('[data-besluit="clip.' + id + '"]');
    await blok.getByText('Reclame voor een derde partij.').waitFor();
    await blok.locator('textarea').fill('Dit is mijn eigen terras.');
    await past(l.page);
    // ZAKT OP: basis-02c.js die #bezwaar= niet herkent
    await blok.getByRole('button', { name: 'Bezwaar versturen' }).click();
    await blok.getByText('Een andere medewerker kijkt opnieuw. U krijgt bericht.').waitFor();
    assert.equal(await blok.locator('textarea').count(), 0, 'een keer');

    await beslis(f.een, null);
    await beslis(f.twee, 'Terugzetten', 'Het is inderdaad het eigen terras.');
    await l.page.reload({ waitUntil: 'domcontentloaded' });
    await blok.getByText('Dit staat er weer').waitFor();
    await blok.getByText('Het is inderdaad het eigen terras.').waitFor();
    assert.deepEqual(l.fouten, []);
  } finally { if (browser) await browser.close(); await f.klaar(); }
});
