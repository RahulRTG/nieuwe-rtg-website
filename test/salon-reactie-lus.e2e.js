/* Reageren en opruimen met de knoppen, op 390 breed: een lid plaatst in de ledenapp een
   reactie en haalt hem weer weg, een beperkte post zegt dat, en een zaak haalt haar eigen
   post uit De Salon. Draai los: node --test test/salon-reactie-lus.e2e.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const h = require('./helper'), pw = h.laadPlaywright();
const lusFixture = require('./lib/lus-fixture');

test('reageren, weghalen en een eigen zaakpost opruimen', { skip: h.geenBrowser(pw) }, async () => {
  const f = await lusFixture('salonreactie-e2e');
  let browser;
  try {
    const lid = async naam => { const l = await f.lid(naam); h.maakBetaaldRtgTestaccount(f.map, l.email);
      l.key = 'user-' + (await f.ok('/api/office/balie/zoek', { codenaam: l.codenaam }, f.een)).treffers[0].id; return l; };
    const maker = await lid('Maker'), lezer = await lid('Lezer');
    await f.ok('/api/member/connect', { key: maker.key }, lezer.token);
    await f.ok('/api/member/connect/respond', { key: lezer.key, action: 'accept' }, maker.token);
    await f.ok('/api/salon/plaats', { tekst: 'Zonsopkomst boven de duinen', publiek: 'vrienden' }, maker.token);
    await f.ok('/api/salon/plaats', { tekst: 'Alleen om te kijken', publiek: 'vrienden', reactiesVan: 'niemand' }, maker.token);
    browser = await h.startBrowser(pw);
    const open = async (pad, opslag) => {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
      await ctx.addInitScript(o => { for (const k of Object.keys(o)) localStorage.setItem(k, o[k]); }, { rtg_lang: 'nl', rtg_cookieinfo_v1: '1', ...opslag });
      const page = await ctx.newPage(), fouten = h.letOpFouten(page, []);
      // Alleen de proef bewaart de echte API-instantie om een sessiewissel te
      // simuleren. Productiecode krijgt geen testdeur of afwijkende API.
      await page.addInitScript(() => {
        let app; window.salonProefApis = [];
        Object.defineProperty(window, 'RTGApp', { configurable: true, get: () => app, set(v) {
          app = v; const maak = v.maakAPI;
          v.maakAPI = function(...args) { const api = maak.apply(this, args); window.salonProefApis.push(api); return api; };
        } });
      });
      await page.goto(f.base + pad, { waitUntil: 'domcontentloaded' });
      return { page, klaar: async () => {
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 391, 'past op 390');
        assert.deepEqual(fouten, []); await ctx.close(); } };
    };

    const st = await f.ok('/api/onboarding/status', {}, lezer.token);
    await f.ok('/api/onboarding/teken', { naam: 'Lezer Scherm', akkoord: true, contractVersion: st.contract.versie }, lezer.token);
    const a = await open('/apps/app.html#tab=salon', { rtg_member_token: lezer.token });
    const kaart = a.page.locator('.post', { hasText: 'Zonsopkomst boven de duinen' });
    await kaart.locator('.js-comm').click({ timeout: 60000 });
    // een live update tijdens het typen pakt niets af
    const veld = kaart.locator('.cform input');
    await veld.fill('Halve zin'); await veld.press('ArrowLeft'); await kaart.evaluate(el => { el.dataset.oud = '1'; });
    const hertekend = () => a.page.locator('.post[data-oud]').waitFor({ state: 'detached' });
    await f.ok('/api/salon/plaats', { tekst: 'Live erbij', publiek: 'vrienden' }, maker.token); await hertekend();
    assert.equal(await veld.inputValue(), 'Halve zin');
    assert.ok(await kaart.locator('.clist').evaluate(el => el.parentElement.classList.contains('open')), 'de reacties blijven open');
    assert.deepEqual(await veld.evaluate(el => [document.activeElement === el, el.selectionStart]), [true, 8]);
    // en een reactie die onderweg is terwijl het bericht wordt hertekend, komt er een keer te staan
    await kaart.evaluate(el => { el.dataset.oud = '1'; });
    let door; const wacht = new Promise(r => { door = r; });
    await a.page.route('**/api/comment', async r => { await wacht; await r.continue(); });
    await veld.fill('Onderweg'); await kaart.locator('.cform button').click();
    await f.ok('/api/salon/plaats', { tekst: 'Nog een', publiek: 'vrienden' }, maker.token); await hertekend();
    assert.equal(await veld.inputValue(), 'Onderweg', 'tot het antwoord er is, blijft de tekst staan');
    door(); await kaart.locator('.comment', { hasText: 'Onderweg' }).waitFor();
    await a.page.waitForFunction(() => Array.from(document.querySelectorAll('.post')).some(p =>
      p.textContent.includes('Zonsopkomst boven de duinen') && !p.querySelector('.cform button').disabled));
    assert.equal(await kaart.locator('.comment').count(), 1); assert.equal(await veld.inputValue(), '');
    await a.page.unroute('**/api/comment');
    await kaart.getByRole('button', { name: 'Weghalen' }).click();
    await kaart.locator('.js-comm', { hasText: '(0)' }).waitFor();
    await kaart.locator('.cform input').fill('Wat een <b>licht</b>');
    // Een echte Salon-update tijdens typen mag het paneel en het concept niet wissen.
    await f.ok('/api/salon/plaats', { tekst: 'Een tweede blik op de duinen', publiek: 'vrienden' }, maker.token);
    await a.page.locator('.post', { hasText: 'Een tweede blik op de duinen' }).waitFor();
    assert.equal(await kaart.locator('.comments').isVisible(), true, 'de open reactie blijft open na live bijwerken');
    assert.equal(await kaart.locator('.cform input').inputValue(), 'Wat een <b>licht</b>', 'het getypte concept blijft staan');
    let leverAntwoord, antwoordAf;
    const wachtAntwoord = new Promise(resolve => { leverAntwoord = resolve; });
    const antwoordKlaar = new Promise(resolve => { antwoordAf = resolve; });
    await a.page.route('**/api/comment', async route => {
      const response = await route.fetch(); // echte servercommit en echte live-update
      await wachtAntwoord;
      try { await route.fulfill({ response }); } finally { antwoordAf(); }
    });
    try {
      await kaart.locator('.cform button').click();
      await kaart.locator('.clist', { hasText: 'Wat een <b>licht</b>' }).waitFor();
      assert.equal(await kaart.locator('.cform button').isDisabled(), true, 'ook de herbouwde knop wacht op het lopende antwoord');
      await kaart.locator('.cform input').fill('Mijn volgende concept');
    } finally { leverAntwoord(); }
    await antwoordKlaar;
    await kaart.locator('.cform button').waitFor({ state: 'visible' });
    await a.page.waitForFunction(() => Array.from(document.querySelectorAll('.post')).some(p =>
      p.textContent.includes('Zonsopkomst boven de duinen') && !p.querySelector('.cform button').disabled));
    assert.equal(await kaart.locator('.cform input').inputValue(), 'Mijn volgende concept', 'laat antwoord wist nieuw getypte tekst niet');
    assert.equal(await kaart.locator('.comment', { hasText: 'Wat een <b>licht</b>' }).count(), 1, 'HTTP-bevestiging verdubbelt de live-reactie niet');
    await a.page.unroute('**/api/comment');
    assert.ok((await f.ok('/api/notifications', {}, maker.token)).notifications.some(n => /Nieuwe reactie/.test(n.body)));
    await a.page.reload({ waitUntil: 'domcontentloaded' });
    await kaart.locator('.js-comm').click({ timeout: 60000 });
    await kaart.getByRole('button', { name: 'Weghalen' }).click();
    await a.page.locator('.post', { hasText: 'Zonsopkomst' }).locator('.js-comm', { hasText: '(0)' }).waitFor();
    await a.page.locator('.post', { hasText: 'Alleen om te kijken' }).locator('.js-comm').dispatchEvent('click');
    assert.equal(await a.page.locator('.post', { hasText: 'Alleen om te kijken' }).locator('.js-comm').isDisabled(), true);
    await kaart.locator('.cform input').fill('Privéconcept van de lezer');
    await a.page.evaluate(token => {
      window.salonProefApis.find(api => typeof api.sessieVersie === 'function').token = token;
    }, maker.token);
    await f.ok('/api/salon/plaats', { tekst: 'De nieuwe sessie kijkt mee', publiek: 'vrienden' }, maker.token);
    await a.page.locator('.post', { hasText: 'De nieuwe sessie kijkt mee' }).waitFor();
    assert.equal(await kaart.locator('.cform input').inputValue(), '', 'andere sessie erft geen concept');
    assert.equal(await kaart.locator('.comments').isVisible(), false, 'andere sessie erft geen geopende reactie');
    await a.klaar();

    const man = (await f.ok('/api/supplier/roster', { code: 'KIKUNOI' })).staff.find(x => x.role === 'manager');
    const zaak = (await f.ok('/api/supplier/login', { code: 'KIKUNOI', staffId: man.id, pin: '1234' })).token;
    const id = (await f.ok('/api/supplier/salon/post', { text: 'De kaart met een fout erin' }, zaak)).postId;
    const s = await open('/apps/leverancier.html', { rtg_sup_token: zaak, rtg_sup_station: 'kantoor' });
    await s.page.locator('[data-ksec="marketing"]').click({ timeout: 60000 });
    const knop = s.page.locator('[data-postweg="' + id + '"]');
    await knop.click(); await knop.getByText('Ja, haal weg').click();
    await knop.waitFor({ state: 'detached' });
    assert.ok(!(await f.ok('/api/state', {}, lezer.token)).state.posts.some(p => p.id === id));
    await s.klaar();
  } finally { if (browser) await browser.close(); await f.klaar(); }
});
