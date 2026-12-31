/* Zakelijk kopen in een echte browser op 390 px: de medewerker kiest zijn bedrijf bij een
   hotel, de manager geeft akkoord, en na het verblijf handelen beide zaken de factuur af.
   Draai: node --test test/aankoop-schermen.e2e.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const opzet = require('./aankoop-helper');
const tijdzone = require('../server/kern/tijdzone');
const { laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper');

const pw = laadPlaywright(), skip = geenBrowser(pw);
let o, post, browser, baas, hotel, werker;
const dag = n => tijdzone.plusDagen(tijdzone.datumIn(new Date().toISOString()), n);

async function open(pad, sleutels) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', reducedMotion: 'reduce', locale: 'nl-NL' });
  await ctx.addInitScript(s => { localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, sleutels);
  const page = await ctx.newPage(), fouten = letOpFouten(page, []);
  await page.goto(o.base + pad, { waitUntil: 'domcontentloaded' });
  return { ctx, page, dicht: async () => { assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'niets steekt buiten beeld'); assert.deepEqual(fouten, []); await ctx.close(); } };
}
async function kiesGerecht(p) {
  await p.waitForFunction(() => !document.querySelector('#zaken .skelet') && !!document.querySelector('#zaken .zaakknop[data-zaak="KIKUNOI"]'));
  await p.locator('#zaken .zaakknop[data-zaak="KIKUNOI"]').click();
  await p.locator('#kaartLijst [data-plus]').first().click();
  await p.locator('#postcode').fill('1011AB'); await p.locator('#adres').fill('Damstraat 1');
  await p.locator('#bBestel').click();
}
const zegOpVraag = (page, ...antwoorden) => page.on('dialog', d => d.accept(antwoorden.length ? antwoorden.shift() : ''));

async function naarFacturen(v) {
  await v.waitForSelector('#app.active', { timeout: 30000 });
  await v.waitForFunction(() => { const w = document.querySelector('.view[data-view="facturen"]'), b = document.querySelector('[data-goto2="facturen"]');
    if (w && w.classList.contains('active') && w.querySelector('#factBedrijf .mitem')) return true; if (b) b.click(); return false; }, null, { timeout: 30000, polling: 700 });
  // een kaart kan dichtgeklapt staan: de kop opent hem
  for (const kop of await v.locator('#factBedrijf .tt-h').all()) if (!await kop.locator('xpath=..').locator('.mitem').first().isVisible()) await kop.click();
}
/* De verkoper opent Facturen en staat het bedrijf toe. */
async function staToe(token, org) {
  const v = await open('/apps/leverancier.html', { rtg_sup_token: token });
  await naarFacturen(v.page);
  await v.page.locator('[data-oprek="' + org + '"][data-oprekja="1"]').click();
  await v.page.waitForFunction(() => /mag op rekening kopen/.test((document.querySelector('#factOpRek') || {}).textContent || ''));
  if (process.env.FOTO_MAP) await v.page.screenshot({ path: process.env.FOTO_MAP + '/oprek-verkoper.png' });
  await v.dicht();
}

test.before(async () => {
  if (skip) return;
  o = await opzet({ naam: 'aankoop-scherm', env: { RTG_AI_UIT: '1' } }); post = o.post;
  browser = await pw.chromium.launch(browserOpties(pw));
  baas = await o.manager('MKKX'); hotel = await o.manager('HOSHI');
  werker = await o.inDienst(await o.lid('Nora Vermeer'), 'MKKX', 'Ibiza Executive Cars', baas);
});
test.after(async () => { if (browser) await browser.close(); if (o) await o.dicht(); });

test('hotel: kiezen, akkoord, factuur, vraag en creditnota, met de knoppen op het scherm', { skip }, async () => {
  const lid = await open('/apps/hotels.html', { rtg_member_token: werker.token }), p = lid.page;
  await p.locator('[data-huis="HOSHI"]').click();
  await p.locator('[data-kamer="r2"]').click();
  assert.equal(await p.locator('#rBoek').innerText(), 'Verblijf aanvragen', 'prive tot het lid iets anders kiest');
  await p.locator('#rAan').fill(dag(0)); await p.locator('#rVer').fill(dag(1));
  await p.locator('#rZakelijk [data-zakelijk="MKKX"]').click();
  assert.match(await p.locator('#rTotaal').innerText(), /op rekening van Ibiza Executive Cars/);
  // het hotel kiest per bedrijf: vragen, toestaan bij Facturen, en dan pas op rekening
  assert.match(await p.locator('#rZakelijk').innerText(), /kocht hier nog niet op rekening[\s\S]*prive kopen/);
  if (process.env.FOTO_MAP) await p.locator('#rZakelijk').screenshot({ path: process.env.FOTO_MAP + '/oprek-vraag.png' });
  await p.locator('#zakVraag').click();
  await p.getByText('besliste nog niet').waitFor();
  await staToe(hotel, 'MKKX');
  await p.locator('#rZakelijk [data-zakelijk=""]').click();
  await p.reload({ waitUntil: 'domcontentloaded' });
  await p.locator('[data-huis="HOSHI"]').click();
  await p.locator('[data-kamer="r2"]').click();
  await p.locator('#rAan').fill(dag(0)); await p.locator('#rVer').fill(dag(1));
  await p.locator('#rZakelijk [data-zakelijk="MKKX"]').click();
  assert.match(await p.locator('#rBoek').innerText(), /Aanvragen op rekening van Ibiza Executive Cars/);
  await p.locator('#zakReden').fill('Beurs op Ibiza');
  await p.locator('#rBoek').click();
  await p.getByText('Wacht op akkoord van uw bedrijf').waitFor();
  assert.match(await p.locator('#inhoud').innerText(), /Ibiza Executive Cars/);
  await lid.dicht();

  const zaak = await open('/apps/zakelijk.html', { rtg_pda_token: baas }), z = zaak.page;
  await z.locator('#tabs [data-tab="aankopen"]').click();
  const rij = z.locator('#kWacht .ds-lijst__rij', { hasText: 'Nora Vermeer' });
  await rij.waitFor(); assert.match(await rij.innerText(), /Beurs op Ibiza/);
  await rij.getByRole('button', { name: 'Akkoord' }).click();
  await z.waitForFunction(() => /wacht geen aankoop/.test(document.querySelector('#kWacht').textContent));
  await zaak.dicht();

  const id = (await post('supplier/receptie', {}, hotel)).body.aanvragen[0].id;
  await post('supplier/verblijf/beslis', { id, actie: 'bevestig' }, hotel);
  await post('supplier/verblijf/checkin', { id }, hotel);
  assert.equal((await post('supplier/verblijf/checkout', { id }, hotel)).status, 200);

  const na = await open('/apps/zakelijk.html', { rtg_pda_token: baas });
  zegOpVraag(na.page, 'Er is te veel gerekend');
  await na.page.locator('#tabs [data-tab="aankopen"]').click();
  await na.page.getByRole('button', { name: 'Factuur klopt niet' }).click();
  await na.page.getByText('uw vraag ligt bij de verkoper').waitFor();
  await na.dicht();

  const verkoper = await open('/apps/leverancier.html', { rtg_sup_token: hotel }), v = verkoper.page;
  zegOpVraag(v, '100', 'Korting op de nacht');
  await naarFacturen(v);
  assert.match(await v.locator('#factBedrijf').innerText(), /Er is te veel gerekend/);
  await v.locator('#factBedrijf').getByRole('button', { name: 'Crediteer' }).click();
  await v.waitForFunction(() => /creditnota RTG-/.test(document.querySelector('#factBedrijf').textContent));
  await verkoper.dicht();
  assert.equal((await o.overzicht(baas)).besteld[0].factuur.creditnotas[0].centen, 10000);
});

test('Eten: het bedrijf kiezen bij het betalen, akkoord, en geen kassaknop bij de zaak', { skip }, async () => {
  const eten = await o.manager('KIKUNOI');
  await post('supplier/horeca/bezorg/zone', { open: true, zones: [{ id: 'z1', naam: 'Centrum', postcodes: ['1011'], kosten: 3.5, minimum: 1, gratisVanaf: 4000, minuten: 30 }] }, eten);
  await o.opRekening(werker, 'MKKX', 'KIKUNOI', eten);
  const lid = await open('/apps/bestellen.html?zaak=KIKUNOI', { rtg_member_token: werker.token }), p = lid.page;
  await kiesGerecht(p);
  await p.locator('#checkoutLaag').waitFor();
  assert.equal(await p.locator('#checkoutZakelijk input').count(), 0, 'prive tot het lid iets anders kiest');
  await p.locator('.betaaloptie', { hasText: 'Op rekening van Ibiza Executive Cars' }).click();
  assert.match(await p.locator('#bBevestig').innerText(), /Bestellen op rekening van Ibiza Executive Cars/);
  await p.locator('#zakReden').fill('Teamlunch');
  await p.locator('#bBevestig').click();
  const kaart = p.locator('#lopendLijst .livekaart').first();
  await kaart.waitFor();
  assert.match(await kaart.innerText(), /Wacht op akkoord/); assert.match(await kaart.innerText(), /Op rekening van Ibiza Executive Cars/);
  await lid.dicht();

  const zaak = await open('/apps/zakelijk.html', { rtg_pda_token: baas });
  await zaak.page.locator('#tabs [data-tab="aankopen"]').click();
  const rij = zaak.page.locator('#kWacht .ds-lijst__rij', { hasText: 'Teamlunch' });
  await rij.getByRole('button', { name: 'Akkoord' }).click();
  await zaak.page.waitForFunction(() => /wacht geen aankoop/.test(document.querySelector('#kWacht').textContent));
  await zaak.dicht();

  const keuken = await open('/apps/leverancier.html', { rtg_sup_token: eten, rtg_eten_rol: 'management' }), k = keuken.page;
  await k.waitForFunction(() => !!document.querySelector('[data-tab="orders"]'));
  await k.evaluate(() => document.querySelector('[data-tab="orders"]').click());
  await k.locator('#etenWerkblad .eten-order', { hasText: 'Op factuur naar Ibiza Executive Cars' }).waitFor();
  await keuken.dicht();
});

test('de medewerker ziet op Zakelijk alleen zijn eigen aankopen', { skip }, async () => {
  const s = await open('/apps/zakelijk.html', { rtg_pda_token: werker.werk, rtg_member_token: werker.token });
  await s.page.locator('#mLijst .ds-lijst__rij').first().waitFor();
  assert.match(await s.page.locator('#mLijst').innerText(), /Aguamarina Ibiza/);
  assert.equal(await s.page.locator('#vBeeld').isHidden(), true);
  await s.dicht();
});

test('een bedrijf zonder vervoer stelt zijn regels in op hetzelfde scherm', { skip }, async () => {
  const s = await open('/apps/zakelijk.html', { rtg_sup_token: hotel });
  await s.page.locator('#vBeeld').waitFor();
  await s.page.locator('#tabs [data-tab="aankopen"]').click();
  assert.match(await s.page.locator('#kStand').innerText(), /nog geen bedrag/);
  await s.page.locator('#kGrens').fill('75');
  await s.page.locator('#kBewaar').click();
  await s.page.getByText('Vanaf € 75,00 beslist een manager.').waitFor();
  assert.equal((await o.overzicht(hotel)).beleid.akkoordVanaf, 7500);
  await s.dicht();
});
