/* DE TAFEL OP HET SCHERM, op 390 px: de zaak stelt een andere tijd voor, de gast
   zegt ja, de zaak zegt toch af en de gast leest waarom; en de gast annuleert zelf.
   Draai los: node --test test/tafel-lus.e2e.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { letOpFouten, laadPlaywright, browserOpties, geenBrowser, keurLidGoed } = require('./helper');
const opzet = require('./eten-lus-helper');

const pw = laadPlaywright(), skip = geenBrowser(pw);
let o, browser;
test.before(async () => { if (skip) return; o = await opzet({ naam: 'tafelscherm' }); browser = await pw.chromium.launch(browserOpties(pw)); });
test.after(async () => { if (browser) await browser.close(); if (o) await o.dicht(); });
const morgen = () => new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);

async function scherm(pad, sleutel, token, antwoorden = []) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'nl-NL', serviceWorkers: 'block', reducedMotion: 'reduce' });
  await context.addInitScript(([k, t]) => { localStorage.setItem(k, t); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, [sleutel, token]);
  const page = await context.newPage(), fouten = letOpFouten(page, []);
  page.on('dialog', d => d.type() === 'prompt' ? d.accept(antwoorden.shift() || '') : d.accept());
  await page.goto(o.base + pad, { waitUntil: 'domcontentloaded' });
  return { context, page, fouten };
}
const pastErin = async (page) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'het scherm loopt niet uit op 390 px');

test('andere tijd, ja, toch afgezegd; en de gast annuleert een aanvraag zelf', { skip, timeout: 120000 }, async () => {
  const lid = await o.lid();
  await keurLidGoed(o.base, lid, (await o.post('/api/state', {}, lid)).body.state.user.codename);
  const vraag = async (tijd) => (await o.post('/api/reserveer', { supplierCode: 'KIKUNOI', datum: morgen(), tijd, personen: 2 }, lid)).body.reservering.id;
  const a = await vraag('19:00'), b = await vraag('12:00');
  const z = await scherm('/apps/leverancier.html', 'rtg_sup_token', o.MGR, ['21:15', '60', 'De keuken ligt stil']);
  const g = await scherm('/apps/foodcourt.html', 'rtg_member_token', lid);
  const herlaad = async (x) => x.page.reload({ waitUntil: 'domcontentloaded' });
  const bord = async () => { await z.page.waitForFunction(() => !!document.querySelector('[data-tab="orders"]'));
    await z.page.evaluate(() => document.querySelector('[data-tab="orders"]').click()); };
  const rij = z.page.locator('#resWrap [data-res="' + a + '"]'), tafels = g.page.locator('#mijnTafels');
  try {
    await bord();
    await rij.locator('.js-restijd').click();
    await rij.getByText(/voorgesteld in plaats van 19:00/).waitFor(); await pastErin(z.page);
    await herlaad(g);
    await tafels.getByText(/Om 19:00 lukt het niet\. De zaak kan u om 21:15 ontvangen/).waitFor(); await pastErin(g.page);
    await tafels.getByRole('button', { name: 'Ja, om 21:15' }).click();
    await tafels.getByText('Bevestigd door de zaak.').waitFor();
    await herlaad(z); await bord();
    await rij.locator('.js-resaf').click(); await rij.waitFor({ state: 'detached' });
    await herlaad(g);
    await tafels.getByText('De zaak heeft deze tafel geannuleerd: De keuken ligt stil.').waitFor();
    await tafels.locator('[data-tafel="annuleer"][data-id="' + b + '"]').click();
    await tafels.locator('[data-id="' + b + '"]').waitFor({ state: 'detached' });
    assert.equal((await o.post('/api/reserveringen/mijn', {}, lid)).body.reserveringen.find(r => r.id === b).status, 'geannuleerd');
    assert.deepEqual(z.fouten, []); assert.deepEqual(g.fouten, []);
  } finally { await z.context.close(); await g.context.close(); }
});
