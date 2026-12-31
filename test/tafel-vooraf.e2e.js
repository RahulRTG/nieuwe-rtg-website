/* VOORAF BETALEN OP HET SCHERM, op 390 px: de zaak vult het bedrag in, de gast leest de
   voorwaarden, betaalt met de knop en annuleert met geld terug; de zaak ziet betaald.
   Draai los: node --test test/tafel-vooraf.e2e.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { letOpFouten, laadPlaywright, browserOpties, geenBrowser, keurLidGoed, wachtOpWaarde } = require('./helper');
const opzet = require('./eten-lus-helper');

const pw = laadPlaywright(), skip = geenBrowser(pw);
let o, browser;
test.before(async () => { if (skip) return; o = await opzet({ naam: 'voorafscherm' }); browser = await pw.chromium.launch(browserOpties(pw)); });
test.after(async () => { if (browser) await browser.close(); if (o) await o.dicht(); });
const straks = () => new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);

async function scherm(pad, sleutel, token) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'nl-NL', serviceWorkers: 'block', reducedMotion: 'reduce' });
  await context.addInitScript(([k, t]) => { localStorage.setItem(k, t); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, [sleutel, token]);
  const page = await context.newPage(), fouten = letOpFouten(page, []), vragen = [];
  page.on('dialog', d => { vragen.push(d.message()); d.accept(d.type() === 'prompt' ? 'Een goede reden' : undefined); });
  await page.goto(o.base + pad, { waitUntil: 'domcontentloaded' });
  return { context, page, fouten, vragen };
}
const pastErin = async page => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'het scherm loopt niet uit op 390 px');

test('de zaak zet het aan, de gast betaalt en krijgt het terug', { skip, timeout: 120000 }, async () => {
  const lid = await o.lid();
  await keurLidGoed(o.base, lid, (await o.post('/api/state', {}, lid)).body.state.user.codename);
  assert.equal((await o.post('/api/pay/oplaad', { centen: 10000, idem: 'voorafscherm' }, lid)).status, 200);
  const saldo = async () => (await o.post('/api/pay/overzicht', {}, lid)).body.saldo;
  const voor = await saldo();
  const z = await scherm('/apps/leverancier.html', 'rtg_sup_token', o.MGR);
  const tab = async naam => { await z.page.waitForFunction(n => !!document.querySelector('[data-tab="' + n + '"]'), naam);
    await z.page.evaluate(n => document.querySelector('[data-tab="' + n + '"]').click(), naam); };
  let g;
  try {
    await tab('beheer');
    // Beheer opent met de eerste kaarten uitgeklapt; deze staat eronder en gaat open met een tik op de kop.
    const kop = z.page.locator('.card', { has: z.page.locator('#vaBedrag') }).last().locator('.tt-h').first();
    await kop.waitFor(); await kop.click();
    await z.page.getByText('U heeft geen bedrag ingevuld. Gasten betalen dus niets vooraf.').waitFor();
    await z.page.locator('#vaBedrag').fill('12.5'); await z.page.locator('#vaZet').click();
    await z.page.getByText(/Aan: een gast betaalt vooraf .*12,50 per persoon/).waitFor(); await pastErin(z.page);

    g = await scherm('/apps/foodcourt.html', 'rtg_member_token', lid);
    await g.page.locator('.resto[data-code="KIKUNOI"]').click();
    await g.page.locator('#rDatum').fill(straks());
    await g.page.waitForFunction(d => document.querySelector('#rDatum').value === d && document.querySelectorAll('#rSlots .slot').length > 8, straks());
    await g.page.locator('#rSlots .slot[data-tijd="19:00"]').click();
    await g.page.getByText(/U betaalt vooraf € 25,00 \(€ 12,50 per persoon\) met RTG Pay/).waitFor(); await pastErin(g.page);
    assert.equal(await saldo(), voor, 'kijken kost niets');
    await g.page.getByRole('button', { name: /^Betaal €\s25,00 en vraag deze tafel aan$/ }).click();
    await g.page.getByText(/Betaald: €\s25,00\. Aanvraag ontvangen/).waitFor();
    assert.equal(await saldo(), voor - 2500);

    await z.page.reload({ waitUntil: 'domcontentloaded' }); await tab('orders');
    await z.page.locator('#resWrap').getByText(/Vooraf betaald: € 25,00/).waitFor(); await pastErin(z.page);

    await g.page.locator('#bladTerug').click();
    await g.page.locator('#mijnTafels [data-tafel="annuleer"]').click();
    await wachtOpWaarde(async () => (await saldo()) === voor, { wat: 'het geld is terug' });
    assert.match(g.vragen.join(' '), /U krijgt €\s25,00 terug/);
    assert.deepEqual(z.fouten, []); assert.deepEqual(g.fouten, []);
  } finally { await z.context.close(); if (g) await g.context.close(); }
});

test('de zaakkaart in de app en Uw tafels: eerst de voorwaarden, dan betalen', { skip, timeout: 120000 }, async () => {
  const lid = await o.lid();
  await keurLidGoed(o.base, lid, (await o.post('/api/state', {}, lid)).body.state.user.codename);
  await o.post('/api/pay/oplaad', { centen: 10000, idem: 'voorafscherm2' }, lid);
  await o.post('/api/supplier/settings', { aanbetaling: { perPersoon: 12.5, aan: true } }, o.MGR);
  const r = await o.post('/api/reserveer', { supplierCode: 'KIKUNOI', datum: straks(), tijd: '12:00', personen: 2, aanbetalingCenten: 2500 }, lid);
  assert.equal(r.body.reservering.status, 'wacht-op-betaling');
  const g = await scherm('/apps/foodcourt.html', 'rtg_member_token', lid);
  try {
    // dezelfde hulp als de zaakkaart en het reisaanbod: de voorwaarden komen als vraag
    const uit = await g.page.evaluate(([datum]) => RTGTafelVooraf.vraag(api, { supplierCode: 'KIKUNOI', datum, tijd: '20:00', personen: 2 }), [straks()]);
    assert.equal(uit.status, 'aangevraagd'); assert.match(g.vragen[0], /U betaalt vooraf € 25,00/);
    await g.page.reload({ waitUntil: 'domcontentloaded' });
    await g.page.getByText(/Nog niet betaald: € 25,00\. Zonder betaling komt de tafel vrij om/).waitFor(); await pastErin(g.page);
    await g.page.locator('#mijnTafels [data-tafel="betaal"]').click();
    await g.page.locator('#mijnTafels [data-tafel="betaal"]').waitFor({ state: 'detached' });
    assert.equal((await o.post('/api/reserveringen/mijn', {}, lid)).body.reserveringen.filter(x => x.aanbetaling.stand === 'betaald').length, 2);
    assert.deepEqual(g.fouten, []);
  } finally { await g.context.close(); }
});
