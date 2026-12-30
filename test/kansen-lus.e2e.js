/* Het kansenbord met de knop, op 390 breed: de plaatser kiest iemand uit de reacties.
   Draai los: node --test test/kansen-lus.e2e.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const h = require('./helper'), pw = h.laadPlaywright();
const lusFixture = require('./lib/lus-fixture');

test('kiezen uit de reacties op het kansenbord', { skip: h.geenBrowser(pw) }, async () => {
  const f = await lusFixture('kansen-e2e');
  let browser;
  try {
    const nieuw = async naam => {
      const l = await f.lid(naam); h.maakBetaaldRtgTestaccount(f.map, l.email); await h.keurLidGoed(f.base, l.token, l.codenaam, '1990-01-01'); await h.elevateTier(f.base, l.token, 'business', f.een);
      const st = await f.ok('/api/onboarding/status', {}, l.token);
      await f.ok('/api/onboarding/teken', { naam, akkoord: true, contractVersion: st.contract.versie }, l.token);
      await f.ok('/api/zakelijk/profiel/zet', { naam, kop: 'Maker', zichtbaar: true }, l.token); return l;
    };
    const baas = await nieuw('Bo Plaatser'), maker = await nieuw('Mika Maker');
    const { id } = await f.ok('/api/zakelijk/kans', { soort: 'opdracht', titel: 'Illustrator gezocht' }, baas.token);
    await f.ok('/api/zakelijk/kans/reageer', { id, tekst: 'Ik teken graag' }, maker.token);
    browser = await h.startBrowser(pw);
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await ctx.addInitScript(t => { localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, baas.token);
    const page = await ctx.newPage(), fouten = h.letOpFouten(page, []);
    await page.goto(f.base + '/apps/app.html#tab=salon', { waitUntil: 'domcontentloaded' });
    await page.locator('#zakOpenBtn').click({ timeout: 60000 });
    await page.locator('[data-zaktab="kansen"]').click();
    await page.getByRole('button', { name: 'Kies Mika Maker' }).click();
    await page.locator('#kansLijst .zak-chip', { hasText: 'gekozen' }).waitFor();
    assert.equal(await page.locator('#kansLijst .js-ksluit').count(), 0);
    const n = (await f.ok('/api/notifications', {}, maker.token)).notifications.filter(x => /koos u/.test(x.body));
    assert.equal(n.length, 1);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 391);
    assert.deepEqual(fouten, []);
  } finally { if (browser) await browser.close(); await f.klaar(); }
});
