/* RTG ETEN: DE WEG TERUG IN EEN ECHTE BROWSER, op een telefoon van 390 px.
   De routes staan in test/eten-lus.test.js; hier drukt een mens op de knoppen.
   Draai los: node --test test/eten-lus.e2e.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { letOpFouten, laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const opzet = require('./eten-lus-helper');

const pw = laadPlaywright(), skip = geenBrowser(pw);
let o, browser;
test.before(async () => { if (skip) return; o = await opzet({ naam: 'scherm' }); browser = await pw.chromium.launch(browserOpties(pw)); });
test.after(async () => { if (browser) await browser.close(); if (o) await o.dicht(); });

/* `antwoorden`: wat de mens in de vragen van het scherm invult, op volgorde. */
async function scherm(pad, sleutel, token, antwoorden) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'nl-NL', serviceWorkers: 'block', reducedMotion: 'reduce' });
  await context.addInitScript(([k, t]) => { localStorage.setItem(k, t); localStorage.setItem('rtg_lang', 'nl');
    localStorage.setItem('rtg_cookieinfo_v1', '1'); localStorage.setItem('rtg_eten_rol', 'management'); }, [sleutel, token]);
  const page = await context.newPage(), fouten = letOpFouten(page, []), vragen = [];
  page.on('dialog', d => { vragen.push(d.message()); return d.type() === 'prompt' ? d.accept(antwoorden.shift() || '') : d.accept(); });
  await page.goto(o.base + pad, { waitUntil: 'domcontentloaded' });
  return { context, page, fouten, vragen };
}
const gast = (token, ...a) => scherm('/apps/bestellen.html', 'rtg_member_token', token, a);
const zaak = (token, ...a) => scherm('/apps/leverancier.html', 'rtg_sup_token', token, a);
async function mijnBestellingen(page) {
  await page.locator('[data-shell-tab="lopend"], .tabs [data-tab="lopend"]').filter({ visible: true }).first().click();
  await page.locator('#lopendLijst .livekaart').first().waitFor();
}
async function werkblad(page) {
  await page.waitForFunction(() => !!document.querySelector('[data-tab="orders"]'));
  await page.evaluate(() => document.querySelector('[data-tab="orders"]').click());
  await page.locator('#etenWerkblad .eten-orders').waitFor();
}
const kaart = (page, id) => page.locator('#etenWerkblad .eten-order', { hasText: id });
const pastErin = async (page) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'het scherm loopt niet uit op 390 px');

test('de gast annuleert op zijn telefoon en leest dat zijn geld terug is', { skip, timeout: 120000 }, async () => {
  const lid = await o.lid(), id = await o.bestel(lid, { betalingWijze: 'online' });
  await o.betaalOnline(lid, id);
  const x = await gast(lid);
  try {
    await mijnBestellingen(x.page);
    await x.page.locator('[data-live="annuleer"]').click();
    await x.page.locator('#lopendLijst').getByText(/€\s?\d+,\d\d is terugbetaald/).waitFor();
    assert.match(x.vragen[0], /annuleren\? Je krijgt je geld terug/);
    await x.page.getByText('Je hebt deze bestelling geannuleerd.').waitFor();
    assert.equal(await x.page.locator('[data-live="annuleer"]').count(), 0);
    assert.equal((await o.rek(id)).status, 'geannuleerd');
    await pastErin(x.page);
    assert.deepEqual(x.fouten, []);
  } finally { await x.context.close(); }
});

test('de zaak weigert met een reden, en de gast leest die reden', { skip, timeout: 120000 }, async () => {
  const lid = await o.lid(), id = await o.bestel(lid);
  const z = await zaak(o.MGR, 'De vis is op');
  try {
    await werkblad(z.page);
    await kaart(z.page, id).locator('[data-eten-lus="weiger"]').click();
    await kaart(z.page, id).getByText('De vis is op').waitFor();
    assert.equal((await o.rek(id)).status, 'geannuleerd');
    assert.deepEqual(z.fouten, []);
  } finally { await z.context.close(); }
  const g = await gast(lid);
  try { await mijnBestellingen(g.page); await g.page.getByText('De vis is op.').waitFor(); } finally { await g.context.close(); }
});

test('een klacht: de zaak haalt het gerecht eraf, geeft het geld terug en antwoordt; de gast leest de uitkomst', { skip, timeout: 120000 }, async () => {
  const lid = await o.lid(), id = await o.bestel(lid, { betalingWijze: 'online' });
  await o.betaalOnline(lid, id);
  const g = await gast(lid, 'De soep was koud');
  try {
    await mijnBestellingen(g.page);
    await g.page.locator('[data-live="probleem"]').click();
    await g.page.locator('#lopendLijst').getByText('Je melding ligt bij de zaak.').waitFor();
    const z = await zaak(o.MGR, 'Soep was koud', 'Excuses, het geld is terug');
    try {
      await werkblad(z.page);
      const k = kaart(z.page, id), tik = async (doe) => k.locator('[data-eten-lus="' + doe + '"]').first().click();
      await k.getByText('De soep was koud').waitFor();
      await tik('correctie'); await k.locator('[data-eten-lus="geldterug"]').waitFor();
      await tik('geldterug'); await k.locator('[data-eten-lus="geldterug"]').waitFor({ state: 'detached' });
      await tik('klacht'); await k.getByText('Excuses, het geld is terug').waitFor();
      assert.deepEqual(z.fouten, []);
    } finally { await z.context.close(); }
    await g.page.reload({ waitUntil: 'domcontentloaded' });
    await mijnBestellingen(g.page);
    await g.page.locator('#lopendLijst').getByText('Antwoord van de zaak op je melding: Excuses, het geld is terug').waitFor();
    await g.page.locator('#lopendLijst').getByText(/staat niet meer op je rekening: Soep was koud\. .* is terugbetaald/).waitFor();
    await pastErin(g.page); assert.deepEqual(g.fouten, []);
  } finally { await g.context.close(); }
});
