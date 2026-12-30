/* NIEMAND THUIS EN DE RIT TERUG, op de schermen waar het gebeurt: de telefoon
   van de bezorger, het bezorgblad van de zaak en RTG Eten; telkens op 390 px.
   Draai los: node --test test/bezorg-mislukt.e2e.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { letOpFouten, laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const opzet = require('./eten-lus-helper');

const pw = laadPlaywright(), skip = geenBrowser(pw);
let o, browser;
test.before(async () => {
  if (skip) return;
  o = await opzet({ naam: 'misluktscherm' });
  await o.post('/api/supplier/bezorg/product', { name: 'Paella', price: 24 }, o.MGR);
  await o.post('/api/supplier/bezorg/instellingen', { aan: true, ophalen: true, bezorgen: true }, o.MGR);
  browser = await pw.chromium.launch(browserOpties(pw));
});
test.after(async () => { if (browser) await browser.close(); if (o) await o.dicht(); });

async function scherm(pad, opslag, antwoorden = []) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'nl-NL', serviceWorkers: 'block', reducedMotion: 'reduce' });
  await context.addInitScript(k => { for (const [a, b] of Object.entries(k)) localStorage.setItem(a, b); },
    Object.assign({ rtg_lang: 'nl', rtg_cookieinfo_v1: '1', rtg_eten_rol: 'management' }, opslag));
  const page = await context.newPage(), fouten = letOpFouten(page, []);
  page.on('dialog', d => d.type() === 'prompt' ? d.accept(antwoorden.shift() || '') : d.accept());
  await page.goto(o.base + pad, { waitUntil: 'domcontentloaded' });
  return { context, page, fouten, dicht: () => context.close() };
}
const tab = async (page, naam) => {
  await page.waitForFunction(n => !!document.querySelector('[data-tab="' + n + '"]'), naam);
  await page.evaluate(n => document.querySelector('[data-tab="' + n + '"]').click(), naam);
};
const pastErin = async (page) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'het scherm loopt niet uit op 390 px');
async function levering(lid) {
  const p = (await o.post('/api/bezorg/partners', {}, lid)).body.partners.find(x => x.code === 'KIKUNOI').producten[0];
  const ref = (await o.post('/api/bezorg/bestel', { supplierCode: 'KIKUNOI', levering: 'bezorgen', adres: 'Mar 12', items: [{ id: p.id, qty: 1 }] }, lid)).body.order.ref;
  await o.post('/api/order/pay', { ref }, lid);
  await o.post('/api/supplier/bezorg/inpak', { ref, bon: ref, tas: 'tas 1', items: [p.id] }, o.MENS);
  await o.post('/api/supplier/bezorg/neem', { ref }, o.MENS);
  return ref;
}
const rijd = async (ref) => { await o.post('/api/supplier/bezorg/pakcheck', { ref }, o.MENS); await o.post('/api/supplier/bezorg/status', { ref, status: 'onderweg' }, o.MENS); };
const stand = async (lid, ref) => (await o.post('/api/bezorg/volg', { ref }, lid)).body.order;

test('de bezorger: rit teruggeven, niemand thuis, opnieuw bezorgen', { skip, timeout: 120000 }, async () => {
  const lid = await o.lid(), ref = await levering(lid);
  const x = await scherm('/apps/personeel.html', { rtg_pda_token: o.MENS, rtg_pda_code: 'KIKUNOI' });
  /* Zoals in gatendicht-scherm.e2e.js: de brug van de Team Room opent het blad, en
     de tik gaat naar de knop zelf (de kaart klapt na elke hertekening dicht). */
  const blad = async () => { await x.page.waitForFunction(() => !!window.RTGTeamRoomBrug && !!document.querySelector('[data-pdmis]'));
    await x.page.evaluate(() => window.RTGTeamRoomBrug.open('bezorgen')); };
  try {
    const knop = (doe) => x.page.locator('[data-pdmis="' + doe + '"][data-ref="' + ref + '"]');
    const tik = (doe) => knop(doe).evaluate(b => b.click());
    await blad(); await tik('teruggeef'); await knop('teruggeef').waitFor({ state: 'detached' });
    assert.equal((await stand(lid, ref)).bezorger, undefined);
    await o.post('/api/supplier/bezorg/neem', { ref }, o.MENS); await rijd(ref);
    await x.page.reload({ waitUntil: 'domcontentloaded' });
    await blad(); await tik('niet-thuis'); await knop('niet-thuis/besluit').waitFor({ state: 'attached' });
    assert.equal((await stand(lid, ref)).status, 'niet thuis');
    await pastErin(x.page);
    await tik('niet-thuis/besluit'); await knop('niet-thuis/besluit').waitFor({ state: 'detached' });
    assert.equal((await stand(lid, ref)).status, 'klaar');
    assert.deepEqual(x.fouten, []);
  } finally { await x.dicht(); }
});

test('de zaak: niemand thuis, terug naar de zaak zonder geld terug, met een reden', { skip, timeout: 120000 }, async () => {
  const lid = await o.lid(), ref = await levering(lid); await rijd(ref);
  const x = await scherm('/apps/leverancier.html', { rtg_sup_token: o.MGR }, ['Drie keer aangebeld']);
  try {
    await tab(x.page, 'bezorg');
    const knop = (doe) => x.page.locator('[data-bzmis="' + doe + '"][data-ref="' + ref + '"]');
    await knop('nietthuis').click(); await knop('geldterug').waitFor(); await pastErin(x.page);
    await knop('geengeld').click(); await knop('geengeld').waitFor({ state: 'detached' });
    const order = await stand(lid, ref);
    assert.equal(order.status, 'retour'); assert.equal(order.nietThuis[0].reden, 'Drie keer aangebeld');
    assert.deepEqual(x.fouten, []);
  } finally { await x.dicht(); }
});

test('het bezorgscherm van de horeca kent dezelfde knoppen', { skip, timeout: 120000 }, async () => {
  const lid = await o.lid(), ref = await levering(lid); await rijd(ref);
  const x = await scherm('/apps/horeca-bezorg.html', { rtg_sup_token: o.MENS });
  try {
    const bon = x.page.locator('#rRitten .bon', { hasText: ref });
    await bon.getByRole('button', { name: 'Niemand thuis' }).click();
    await bon.getByRole('button', { name: 'Opnieuw bezorgen' }).click();
    await bon.getByText('vrij om aan te nemen').waitFor();
    assert.equal((await stand(lid, ref)).status, 'klaar');
    await pastErin(x.page); assert.deepEqual(x.fouten, []);
  } finally { await x.dicht(); }
});

test('RTG Eten: de zaak meldt niemand thuis en bezorgt opnieuw; de gast leest het', { skip, timeout: 120000 }, async () => {
  const lid = await o.lid(), id = await o.bestel(lid);
  for (const s of ['geaccepteerd', 'in-bereiding', 'klaar', 'overgedragen', 'onderweg']) await o.stand(id, s);
  const x = await scherm('/apps/leverancier.html', { rtg_sup_token: o.MGR });
  try {
    await tab(x.page, 'orders');
    const kaart = x.page.locator('#etenWerkblad .eten-order', { hasText: id });
    await kaart.locator('[data-eten-lus="nietthuis"]').click(); await kaart.locator('[data-eten-lus="opnieuw"]').waitFor();
    const g = await scherm('/apps/bestellen.html', { rtg_member_token: lid });
    try {
      await g.page.locator('[data-shell-tab="lopend"], .tabs [data-tab="lopend"]').filter({ visible: true }).first().click();
      await g.page.locator('#lopendLijst').getByText('Er deed niemand open.').first().waitFor();
      await pastErin(g.page); assert.deepEqual(g.fouten, []);
    } finally { await g.dicht(); }
    await kaart.locator('[data-eten-lus="opnieuw"]').click(); await kaart.locator('[data-eten-lus="opnieuw"]').waitFor({ state: 'detached' });
    assert.equal((await o.order(id)).nietThuis[0].besluit, 'opnieuw');
    assert.deepEqual(x.fouten, []);
  } finally { await x.dicht(); }
});
