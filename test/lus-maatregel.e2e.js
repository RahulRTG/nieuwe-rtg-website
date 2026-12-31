/* Een maatregel tegen een lid met de knoppen, op 390 breed: de Ledenbalie kiest hem, het lid leest
   waarom en maakt bezwaar, en een andere medewerker trekt hem in. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const h = require('./helper'), pw = h.laadPlaywright();
const lusFixture = require('./lib/lus-fixture');

test('schorsen, bezwaar en intrekken gaan via de knoppen', { skip: h.geenBrowser(pw) }, async () => {
  const f = await lusFixture('maatregel-e2e');
  let browser;
  try {
    const lid = await f.lid('Lid Scherm'), melder = await f.lid('Melder Scherm');
    const id = (await f.ok('/api/member/pulse/post', { tekst: 'Een lelijk bericht' }, lid.token)).post.id;
    await f.ok('/api/member/pulse/meld', { id, reden: 'dreigt' }, melder.token);
    browser = await h.startBrowser(pw);
    const open = async (pad, sleutel, token) => {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
      await ctx.addInitScript(([k, t]) => { localStorage.setItem(k, t);
        localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, [sleutel, token]);
      const page = await ctx.newPage(), fouten = h.letOpFouten(page, []);
      await page.goto(f.base + pad, { waitUntil: 'domcontentloaded' });
      return { page, klaar: async () => { assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 391, 'past op 390');
        assert.deepEqual(fouten, []); await ctx.close(); } };
    };
    const balie = token => open('/apps/kantoren.html?kamer=balie', 'rtg_office_token', token);
    const k = await balie(f.een), rij = k.page.locator('.betaal-waarschuwing', { hasText: 'Een lelijk bericht' });
    await rij.waitFor();
    const keuze = rij.getByLabel('Maatregel tegen het lid');
    assert.equal(await keuze.inputValue(), '', 'er staat niets vooraf aan');
    await keuze.selectOption('schorsing|7');
    await rij.locator('input').fill('Dreigende taal.');
    if (process.env.RTG_BEELD) await rij.screenshot({ path: process.env.RTG_BEELD + '/maatregel-balie.png' });
    await rij.getByRole('button', { name: 'Weghalen', exact: true }).click();
    await rij.waitFor({ state: 'detached' });
    await k.klaar();

    const m = (await f.ok('/api/notifications', {}, lid.token)).notifications.find(n => n.title === 'Het sociale deel is tijdelijk dicht');
    const l = await open(m.link, 'rtg_member_token', lid.token), blok = l.page.locator('[data-besluit^="maatregel."]');
    await blok.getByText('Dreigende taal.').waitFor();
    await blok.getByText('Lezen, boeken, betalen en hulp vragen kan wel.', { exact: false }).waitFor();
    if (process.env.RTG_BEELD) await l.page.screenshot({ path: process.env.RTG_BEELD + '/maatregel-lid.png' });
    await blok.locator('textarea').fill('Het was een citaat uit een film.');
    await blok.getByRole('button', { name: 'Bezwaar versturen' }).click();
    await blok.getByText('Een andere medewerker kijkt opnieuw. U krijgt bericht.').waitFor();
    await l.klaar();

    const eerste = await balie(f.een);
    await eerste.page.getByText('Een andere medewerker bekijkt dit bezwaar.', { exact: false }).waitFor();
    await eerste.klaar();
    const t = await balie(f.twee), b = t.page.locator('.betaal-waarschuwing', { hasText: 'citaat uit een film' });
    await b.locator('input').fill('Het was inderdaad een citaat.');
    await b.getByRole('button', { name: 'Intrekken', exact: true }).click();
    await b.waitFor({ state: 'detached' });
    await t.klaar();
    assert.ok(!(await f.post('/api/member/pulse/post', { tekst: 'Weer terug' }, lid.token)).body.socialeRust);
  } finally { if (browser) await browser.close(); await f.klaar(); }
});
