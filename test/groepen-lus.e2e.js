/* Groepen en vrienden met de knoppen, op 390 breed: een uitnodiging niet aannemen, een
   chatgroep verlaten en een vriendschap beeindigen; een gemiste oproep staat bij de meldingen.
   Draai los: node --test test/groepen-lus.e2e.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const h = require('./helper'), pw = h.laadPlaywright();
const lusFixture = require('./lib/lus-fixture');

test('uitnodiging, chatgroep en vriendschap eindigen op het scherm', { skip: h.geenBrowser(pw) }, async () => {
  const f = await lusFixture('groepen-e2e');
  let browser;
  try {
    const nieuw = async naam => { const l = await f.lid(naam); h.maakBetaaldRtgTestaccount(f.map, l.email);
      l.key = 'user-' + (await f.ok('/api/office/balie/zoek', { codenaam: l.codenaam }, f.een)).treffers[0].id;
      const st = await f.ok('/api/onboarding/status', {}, l.token);
      await f.ok('/api/onboarding/teken', { naam, akkoord: true, contractVersion: st.contract.versie }, l.token); return l; };
    const baas = await nieuw('Baas Scherm'), lid = await nieuw('Lid Scherm'), ander = await nieuw('Ander Scherm');
    for (const l of [lid, ander]) { await f.ok('/api/member/connect', { key: l.key }, baas.token); await f.ok('/api/member/connect/respond', { key: baas.key, action: 'accept' }, l.token); }
    const groep = (await f.ok('/api/genootschap/richt-op', { naam: 'Zeilkring', soort: 'geheim' }, baas.token)).groep.id;
    await f.ok('/api/genootschap/nodig-uit', { groep, wie: lid.codenaam }, baas.token);
    const chat = (await f.ok('/api/comm/begin', { met: [lid.key, ander.key], titel: 'Weekend weg' }, baas.token)).gesprek.id;
    for (const kind of ['ring', 'hangup']) await f.ok('/api/member/call', { toKey: lid.key, kind }, baas.token);

    browser = await h.startBrowser(pw);
    const open = async (pad, vooraf) => {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
      await ctx.addInitScript(t => { localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, lid.token);
      const page = await ctx.newPage(), fouten = h.letOpFouten(page, []);
      if (vooraf) await vooraf(page);
      await page.goto(f.base + pad, { waitUntil: 'domcontentloaded' });
      return { page, klaar: async () => {
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 391, 'past op 390');
        assert.deepEqual(fouten, []); await ctx.close(); } };
    };

    const g = await open('/apps/genootschap.html');
    await g.page.getByRole('button', { name: 'niet aannemen' }).click();
    await g.page.getByText('Zeilkring').waitFor({ state: 'detached' });
    await g.klaar();

    // het app-menu komt hier pas binnen als het gesprek al openstaat; ook dan is zijn lijst meteen compleet
    let laatMenuDoor; const menuMag = new Promise(r => { laatMenuDoor = r; });
    const c = await open('/apps/comm.html', p => p.route(/\/appmenu\.js/, async r => { await menuMag; await r.continue(); }));
    await c.page.locator('#gesprekken').getByText('Weekend weg').click();
    await c.page.locator('#draadTitel', { hasText: 'Weekend weg' }).waitFor();
    laatMenuDoor();
    await c.page.waitForFunction(() => { if (!window.RTGAppMenu) return false; window.RTGAppMenu.open(); return true; });
    await c.page.getByRole('button', { name: 'Groep verlaten' }).click();
    await c.page.locator('#verlaatJa').click();
    await c.page.locator('#gesprekken').getByText('Weekend weg').waitFor({ state: 'detached' });
    assert.equal((await f.ok('/api/comm/gesprek', { id: chat }, baas.token)).gesprek.aantal, 2);
    await c.klaar();

    const a = await open('/apps/app.html#tab=salon');
    await a.page.locator('a.notif-item', { hasText: 'Gemiste oproep' }).first().waitFor({ state: 'attached', timeout: 60000 });
    a.page.on('dialog', d => d.accept('4'));
    await a.page.locator('[data-dm="' + baas.key + '"]:visible').last().click();
    const kruis = await a.page.locator('#dmClose').boundingBox();
    assert.ok(kruis.x + kruis.width <= 390, 'sluiten valt binnen het scherm');
    await a.page.locator('#dm-sheet.open #dmBlok').click();
    await a.page.locator('#dm-sheet.open').waitFor({ state: 'detached' });
    assert.equal(await a.page.locator('#dm-scrim.open').count(), 0, 'het scherm eronder is weer vrij');
    assert.ok(!(await f.ok('/api/member/connections', {}, lid.token)).connections.some(x => x.key === baas.key));
    assert.equal((await f.ok('/api/member/connections', {}, lid.token)).blokkades.length, 0);
    await a.klaar();
  } finally { if (browser) await browser.close(); await f.klaar(); }
});
