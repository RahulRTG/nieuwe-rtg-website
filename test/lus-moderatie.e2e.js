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

test('een gratis account beëindigen: voorstel, tweede medewerker, en het lid leest wat er gebeurt', { skip: h.geenBrowser(pw) }, async () => {
  const f = await lusFixture('moderatie-account');
  let browser;
  try {
    const lid = await f.lid('Gratis Scherm'), melder = await f.lid('Melder Account');
    const id = (await f.ok('/api/member/pulse/post', { tekst: 'Een bedreiging' }, lid.token)).post.id;
    await f.ok('/api/member/pulse/meld', { id, reden: 'Dreigt' }, melder.token);
    browser = await h.startBrowser(pw);
    const open = async (pad, sleutel, token) => {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
      await ctx.addInitScript(([k, t]) => { localStorage.setItem(k, t); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, [sleutel, token]);
      const page = await ctx.newPage(), fouten = h.letOpFouten(page, []);
      await page.goto(f.base + pad, { waitUntil: 'domcontentloaded' });
      return { page, fouten, ctx };
    };
    const klaar = async k => { assert.ok(await k.page.evaluate(() => document.documentElement.scrollWidth) <= 391, 'past op 390');
      assert.deepEqual(k.fouten, []); await k.ctx.close(); };
    const een = await open('/apps/kantoren.html?kamer=balie', 'rtg_office_token', f.een);
    const rij = een.page.locator('.betaal-waarschuwing', { hasText: 'Een bedreiging' });
    await rij.locator('select').selectOption('beeindigen');
    await rij.locator('input[data-modreden]').fill('Dreigt een ander lid.');
    await rij.getByRole('button', { name: 'Weghalen', exact: true }).click();
    await een.page.getByText('U deed dit voorstel. Een andere medewerker beslist.').waitFor();
    await klaar(een);

    const twee = await open('/apps/kantoren.html?kamer=balie', 'rtg_office_token', f.twee);
    const v = twee.page.locator('.betaal-waarschuwing', { hasText: 'Voorstel: account beëindigen' });
    await v.getByText('Dit is een gratis account.').waitFor();
    await v.locator('input[data-modreden]').fill('Ik zie hetzelfde.');
    await v.getByRole('button', { name: 'Bevestigen', exact: true }).click();
    await v.waitFor({ state: 'detached' });
    await klaar(twee);

    const n = (await f.ok('/api/notifications', {}, lid.token)).notifications.find(x => x.title === 'RTG wil uw account beëindigen');
    const l = await open(n.link, 'rtg_member_token', lid.token);
    const blok = l.page.locator('[data-besluit^="maatregel."]');
    await blok.getByText('Uw geld, facturen en lopende bestellingen blijven bereikbaar.').waitFor();
    await blok.getByText('Dreigt een ander lid.').waitFor();
    await blok.getByRole('button', { name: 'Bezwaar versturen' }).waitFor();
    if (process.env.BEELD) await l.page.screenshot({ path: process.env.BEELD });
    await klaar(l);
  } finally { if (browser) await browser.close(); await f.klaar(); }
});
