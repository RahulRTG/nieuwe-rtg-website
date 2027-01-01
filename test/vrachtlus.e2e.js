/* De ontvanger en de vervoerder op een telefoon van 390 breed: volgen op code zonder
   account, koppelen, schade melden, antwoorden, en de klachtknop. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const h = require('./helper'), pw = h.laadPlaywright();
const lusFixture = require('./lib/lus-fixture');

test('zending volgen, schade melden, antwoord geven en lezen', { skip: h.geenBrowser(pw) }, async () => {
  const f = await lusFixture('vracht-e2e');
  let browser, n = 0;
  try {
    const lid = await f.lid('Ontvanger Scherm'), zaak = await f.manager('TERRAMAR'), idem = () => 'vracht-e2e-sleutel-' + (++n);
    const z = (await f.ok('/api/supplier/vracht/maak', { idem: idem(), klant: 'Atelier', inhoud: 'Zijden stoffen', gewichtKg: 12, colli: 2,
      van: { plaats: 'Madrid', land: 'Spanje' }, naar: { plaats: 'Ibiza', land: 'Spanje' }, etappes: [{ modaliteit: 'weg', van: 'Madrid', naar: 'Ibiza' }] }, zaak)).zending;
    browser = await h.startBrowser(pw);
    const scherm = async opslag => {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
      await ctx.addInitScript(o => { for (const [k, v] of Object.entries(o)) localStorage.setItem(k, v); }, { rtg_lang: 'nl', rtg_cookieinfo_v1: '1', ...opslag });
      const page = await ctx.newPage(); return { page, fouten: h.letOpFouten(page, []) };
    };
    const past = async p => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth) <= 391, 'past op 390');
    const MIJN = f.base + '/apps/mijnmall.html#vracht';

    const gast = await scherm({});
    await gast.page.goto(MIJN);
    await gast.page.locator('#vrachtCode').fill(z.volgcode);
    await gast.page.getByRole('button', { name: 'Volgen' }).click();
    await gast.page.locator('[data-zending]').getByText('Vrachtwagen: Madrid naar Ibiza').waitFor();
    assert.equal(await gast.page.getByRole('button', { name: 'Schade melden' }).count(), 0);
    await past(gast.page);

    const ik = await scherm({ rtg_member_token: lid.token });
    await ik.page.goto(MIJN);
    await ik.page.locator('#vrachtCode').fill(z.volgcode);
    await ik.page.getByRole('button', { name: 'Volgen' }).click();
    const kaart = ik.page.locator('[data-zending="' + z.ref + '"]');
    await kaart.getByRole('button', { name: 'Zending weigeren' }).waitFor();
    for (const wat of ['etappe', 'afleveren']) await f.ok('/api/supplier/vracht/' + wat, { id: z.id, idem: idem() }, zaak);
    await ik.page.reload();
    await kaart.getByRole('button', { name: 'Schade melden' }).click();
    await kaart.locator('textarea').fill('Een rol is nat geworden');
    await kaart.locator('form [type=submit]').click();
    await kaart.getByText('De vervoerder heeft nog niet geantwoord.').waitFor();
    await past(ik.page);

    const baas = await scherm({ rtg_sup_token: zaak });
    await baas.page.goto(f.base + '/apps/leverancier.html#tab=vracht', { waitUntil: 'domcontentloaded' });
    const vorm = baas.page.locator('[data-vrant="' + z.id + '"]');
    await vorm.locator('textarea').fill('Wij halen de rol op.');
    // er komt een ander bericht binnen en het bord tekent opnieuw: wat er getypt is blijft staan
    await vorm.evaluate(el => { el.dataset.oud = '1'; });
    const nog = (await f.ok('/api/supplier/vracht/maak', { idem: idem(), klant: 'Atelier', inhoud: 'Linnen', gewichtKg: 3, colli: 1,
      van: { plaats: 'Madrid', land: 'Spanje' }, naar: { plaats: 'Ibiza', land: 'Spanje' }, etappes: [{ modaliteit: 'weg', van: 'Madrid', naar: 'Ibiza' }] }, zaak)).zending;
    await f.ok('/api/vracht/koppel', { code: nog.volgcode }, lid.token);
    await baas.page.locator('[data-oud]').waitFor({ state: 'detached' });
    assert.equal(await vorm.locator('textarea').inputValue(), 'Wij halen de rol op.');
    await vorm.getByRole('button', { name: 'Antwoord versturen' }).click();
    await vorm.waitFor({ state: 'detached' });
    await past(baas.page);

    await ik.page.reload();
    await kaart.getByText('Wij halen de rol op.').waitFor();
    await kaart.getByRole('link', { name: 'Klacht indienen bij RTG' }).click();
    const klacht = ik.page.locator('[data-klachtvorm]');
    await klacht.locator('textarea').fill('Dit lost de schade niet op.');
    await klacht.getByRole('button', { name: 'Klacht versturen' }).click();
    await ik.page.locator('[data-klacht]').getByText('Zijden stoffen bij TerraMar Cargo').waitFor();
    assert.deepEqual([gast.fouten, ik.fouten, baas.fouten], [[], [], []]);
  } finally { if (browser) await browser.close(); await f.klaar(); }
});

test('Mijn Mall: een ontbrekende zendingenlijst is onbekend en geen lege voorraad', { skip: h.geenBrowser(pw) }, async () => {
  const f = await lusFixture('vracht-antwoord');
  let browser;
  try {
    const lid = await f.lid('Zendingen Antwoord');
    browser = await h.startBrowser(pw);
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    await ctx.addInitScript(token => {
      localStorage.setItem('rtg_member_token', token);
      localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1');
    }, lid.token);
    const page = await ctx.newPage(), fouten = h.letOpFouten(page, []);
    let antwoord = {};
    await page.route('**/api/vracht/mijn', route => route.fulfill({ status: 200,
      contentType: 'application/json', body: JSON.stringify(antwoord) }));
    await page.goto(f.base + '/apps/mijnmall.html#vracht');
    for (const waarde of [{}, { zendingen: null }, { zendingen: [] }]) {
      antwoord = waarde;
      await page.reload();
      await page.locator('#zendingenLijst > :first-child').waitFor({ state: 'attached' });
      const tekst = await page.locator('#zendingenLijst').textContent();
      if (Array.isArray(waarde.zendingen)) assert.match(tekst, /U volgt nu geen zending/);
      else {
        assert.match(tekst, /zendingen konden niet worden geladen/i);
        assert.doesNotMatch(tekst, /geen zending|undefined|null|TypeError/);
        assert.equal(await page.locator('#zendingenLijst [data-zending]').count(), 0);
      }
    }
    assert.deepEqual(fouten, []);
  } finally { if (browser) await browser.close(); await f.klaar(); }
});
