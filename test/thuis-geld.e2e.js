/* RTG Thuis via RTG Pay op de schermen, 390 breed: de gast boekt en betaalt, de host ziet
   dat het geld vaststaat, de gast annuleert met het bedrag vooraf, dient een klacht in, en de
   Ledenbalie beslist over het geld. Elke knop wordt echt ingedrukt. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const h = require('./helper'), pw = h.laadPlaywright();
const lusFixture = require('./lib/lus-fixture');
const { datumIn, plusDagen } = require('../server/kern/tijdzone');

test('betalen, vaststaan, annuleren en een besluit over het geld gaan via de knoppen', { skip: h.geenBrowser(pw) }, async () => {
  const f = await lusFixture('thuisgeld-e2e'), dag = n => plusDagen(datumIn(), n);
  let browser;
  try {
    const gast = await f.lid('Gast Scherm'), host = await f.lid('Host Scherm');
    h.maakBetaaldRtgTestaccount(f.map, gast.email); h.maakBetaaldRtgTestaccount(f.map, host.email);
    await f.ok('/api/thuis/huis', { huis: { titel: 'Tuinhuis', plaats: 'Haarlem', type: 'appartement', prijs: 90, maxGasten: 2, instant: true, annulering: 'gemiddeld' } }, host.token);
    browser = await h.startBrowser(pw);
    const open = async (pad, sleutel, token) => {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
      await ctx.addInitScript(([k, t]) => { localStorage.setItem(k, t); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, [sleutel, token]);
      const page = await ctx.newPage(), fouten = h.letOpFouten(page, []);
      await page.goto(f.base + pad, { waitUntil: 'domcontentloaded' });
      return { page, fouten, ctx };
    };
    const smal = async p => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth) <= 391, 'past op 390');
    const saldo = async wie => (await f.ok('/api/pay/overzicht', {}, wie.token)).saldo;
    const mijn = async () => (await f.ok('/api/thuis/mijn', {}, gast.token)).reizen;

    // boeken: het detailscherm zegt vooraf hoe de betaling loopt
    const g = await open('/apps/thuis.html', 'rtg_member_token', gast.token), p = g.page;
    await p.fill('#zPlaats', 'Haarlem'); await p.fill('#zVan', dag(2)); await p.fill('#zTot', dag(4)); await p.click('#zGo');
    await p.locator('.huis', { hasText: 'Tuinhuis' }).click();
    await p.getByText('Je betaalt via RTG Pay. De host krijgt het geld 1 dag na je vertrek.').waitFor();
    await p.locator('#bBoek').click();
    const reis = p.locator('[data-reis]').first();
    await reis.getByText('daarna vervalt de boeking', { exact: false }).waitFor();
    const [b] = await mijn(), knop = p.locator('#betaal-' + b.ref), maat = await knop.boundingBox();
    assert.match(await knop.innerText(), /Betaal €\u00a0180,00 met RTG Pay/); assert.ok(maat.x >= 0 && maat.x + maat.width <= 390);
    await knop.dblclick();
    await reis.getByText('€\u00a0180,00 staat vast bij RTG.', { exact: false }).waitFor();
    assert.equal((await mijn())[0].status, 'bevestigd'); await smal(p);

    // de host ziet hetzelfde bedrag
    const o = await open('/apps/thuis.html', 'rtg_member_token', host.token);
    await h.wachtOpNetstilte(o.page); // het scherm kan bij de eerste keer openen nog eens laden
    await o.page.locator('#tabHost').click();
    await o.page.locator('#hBord').getByText('Staat vast bij RTG', { exact: true }).waitFor();
    await o.page.locator('#hBord .boeking', { hasText: '180,00 staat vast bij RTG' }).waitFor(); await smal(o.page);
    assert.deepEqual(o.fouten, []); await o.ctx.close();

    // annuleren: eerst het bedrag, dan pas de knop die het doet
    const voor = await saldo(gast);
    await reis.getByRole('button', { name: 'Annuleer', exact: true }).click();
    await reis.getByText('krijg je €\u00a090,00 van €\u00a0180,00 terug', { exact: false }).waitFor();
    await reis.getByRole('button', { name: 'Toch niet' }).click();
    assert.equal(await saldo(gast), voor);
    await reis.getByRole('button', { name: 'Annuleer', exact: true }).click();
    await reis.getByRole('button', { name: 'Annuleer, €\u00a090,00 terug' }).click();
    await reis.getByText('€\u00a090,00 is terug op je RTG Pay.', { exact: false }).waitFor();
    assert.equal(await saldo(gast) - voor, 9000);

    // een klacht over een ander verblijf, vanaf de knop bij die reis
    const huis = (await f.ok('/api/thuis/huizen', {}, host.token)).huizen[0].id;
    const c = (await f.ok('/api/thuis/boek', { id: huis, van: dag(0), tot: dag(1), gasten: 1 }, gast.token)).boeking;
    await f.ok('/api/thuis/betaal', { ref: c.ref, totaal: 90 }, gast.token);
    await p.reload({ waitUntil: 'domcontentloaded' }); await p.locator('#tabReizen').click();
    await p.locator('[data-reis="' + c.ref + '"]').getByRole('link', { name: 'Klacht indienen' }).click();
    const vorm = p.locator('[data-klachtvorm]');
    await vorm.locator('textarea').fill('Er was geen warm water en niemand kwam.');
    await vorm.getByRole('button', { name: 'Klacht versturen' }).click();
    await p.locator('[data-klacht]').getByText('Er was geen warm water en niemand kwam.').waitFor();
    assert.deepEqual(g.fouten, []);

    // de balie ziet wat er vaststaat en kiest het bedrag
    const k = await open('/apps/kantoren.html?kamer=balie', 'rtg_office_token', f.een), rij = k.page.locator('#balKlachtRij [data-klachtrij]');
    await rij.getByText('€\u00a090,00 staat vast tot uw besluit.', { exact: false }).waitFor(); await smal(k.page);
    const nu = await saldo(gast);
    await rij.getByLabel('Uitleg voor het lid').fill('Zonder warm water krijgt u een deel terug.');
    await rij.getByLabel('Terug naar de gast in euro').fill('30');
    await rij.getByRole('button', { name: 'Betaal terug en sluit' }).click();
    await k.page.locator('#balKlachtRij').getByText('Er staan geen klachten open.').waitFor();
    assert.equal(await saldo(gast) - nu, 3000); assert.deepEqual(k.fouten, []);
    await p.reload({ waitUntil: 'domcontentloaded' });
    await p.locator('[data-klacht]').getByText('U krijgt €\u00a030,00 terug.', { exact: false }).waitFor();
  } finally { if (browser) await browser.close(); await f.klaar(); }
});
