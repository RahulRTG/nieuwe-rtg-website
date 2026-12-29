/* De verkoopafspraak in een echte browser, op een telefoon en een computer: de zaak
   leest het voorbeeld, aanvaardt en ziet daarna de inhouding per verkoop; het kantoor
   ziet wie aanvaardde. Draai: node --test test/verkoopafspraak.e2e.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { startServer, kantoorAlsPersoon, stop, letOpFouten, laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const pw = laadPlaywright(), skip = geenBrowser(pw);
const FOTO = process.env.FOTO_MAP;

for (const width of [390, 1280]) test('van akkoord tot inhouding op het scherm (' + width + ')', { skip }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-afspraakscherm-'));
  const srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: dir, RTG_AI_UIT: '1', RTG_COMMERCIE_RONDE_MS: '3600000' } });
  const browser = await pw.chromium.launch(browserOpties(pw));
  const post = async (pad, body, token) => { const r = await fetch(srv.base + pad, { method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
    const j = await r.json(); assert.equal(r.status, 200, pad + ' ' + JSON.stringify(j).slice(0, 200)); return j; };
  try {
    const office = (await post('/api/auth/login', { login: 'roellie.i@gmail.com', password: 'Imran', pasApp: 'business' })).token;
    const sup = (await post('/api/supplier/login', { username: 'rahul', password: 'Imran' })).token;
    const mail = 'scherm' + width + '@x.nl';
    require('./lib/historisch-account')(dir, { name: 'Koper', email: mail, phone: '0612345' + width, password: 'geheim123', tier: 'rtg' });
    const lid = (await post('/api/auth/login', { login: mail, password: 'geheim123', pasApp: 'rtg' })).token;
    await post('/api/supplier/menu', { menu: [{ id: 'ramen', name: 'Ramen', price: 110, publiekePrijs: 110, cat: 'Warm', station: 'keuken', sectie: 'warm' }] }, sup);

    // het kantoor legt eerst het abonnement van de zaak vast
    const kctx = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
    await kctx.addInitScript(t => { localStorage.setItem('rtg_office_token', t); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, await kantoorAlsPersoon(srv.base));
    const kp = await kctx.newPage(), kfouten = letOpFouten(kp, []);
    const naarGeld = async () => {
      await kp.goto(srv.base + '/apps/kantoren.html?kamer=boardroom', { waitUntil: 'domcontentloaded' });
      await kp.waitForSelector('#comAboZet', { state: 'visible', timeout: 30000 });
    };
    await naarGeld();
    await kp.selectOption('#comZaak', 'KIKUNOI');
    await kp.selectOption('#comPas', 'gratis');
    await kp.click('#comAboZet');
    await kp.waitForFunction(() => [...document.querySelectorAll('#comZaak option')].some(o => o.textContent === 'KIKUNOI · gratis'));

    const ctx = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 1, serviceWorkers: 'block', reducedMotion: 'reduce' });
    await ctx.addInitScript(t => { localStorage.setItem('rtg_sup_token', t); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, sup);
    const page = await ctx.newPage(), fouten = letOpFouten(page, []);
    const naarKaart = async () => {
      await page.goto(srv.base + '/apps/leverancier.html', { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#app.active', { timeout: 30000 });
      await page.locator('#homeBoek').click();   // de knop op Overzicht, dezelfde weg als een manager
      await page.waitForSelector('#vaKaart .st-row', { state: 'attached', timeout: 20000 });
      const kaart = page.locator('#vaKaart');
      if (!await kaart.locator('.st-row').first().isVisible()) await kaart.locator('h3').click();
      await kaart.scrollIntoViewIfNeeded();
      return kaart;
    };
    let kaart = await naarKaart();
    assert.match(await kaart.innerText(), /nog niet aanvaard/);
    assert.match(await kaart.innerText(), /15%: €\s?15,00 \+ €\s?3,15 btw/);
    if (FOTO) await kaart.screenshot({ path: path.join(FOTO, 'zaak-voor-' + width + '.png') });
    await kaart.locator('#vaLand').selectOption('NL');
    await kaart.locator('#vaOk').check();
    await kaart.locator('#vaGo').click();
    await page.waitForFunction(() => /geldt vanaf nu/.test((document.querySelector('#vaKaart') || {}).innerText || ''));

    // de factuurgegevens blijven staan na opnieuw openen
    await kaart.locator('#vaNaam').fill('Kikunoi BV');
    await kaart.locator('#vaAdres').fill('Kade 1');
    await kaart.locator('#vaPlaats').fill('1011 AB Amsterdam');
    await kaart.locator('#vaGegevens').click();
    await page.waitForFunction(() => /factuurgegevens zijn bewaard/.test((document.querySelector('#vaKaart') || {}).innerText || ''));

    const o = (await post('/api/order', { supplierCode: 'KIKUNOI', items: [{ id: 'ramen', qty: 1 }] }, lid)).order;
    await post('/api/order/pay', { ref: o.ref }, lid);
    for (const status of ['in bereiding', 'klaar', 'geserveerd']) await post('/api/supplier/order/status', { ref: o.ref, status }, sup);
    await post('/api/office/commercie/ronde', {}, office);
    kaart = await naarKaart();
    const rij = kaart.locator('.st-row', { hasText: o.ref });
    assert.match(await rij.innerText(), /15% = €\s?15,00 \+ €\s?3,15 btw[\s\S]*ingehouden[\s\S]*18,15/);
    assert.equal(await kaart.locator('#vaNaam').inputValue(), 'Kikunoi BV');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'geen zijwaarts schuiven');
    if (FOTO) await kaart.screenshot({ path: path.join(FOTO, 'zaak-na-' + width + '.png') });
    await naarGeld();
    const ziet = kp.locator('[data-comzaak="KIKUNOI"]');
    assert.match(await ziet.innerText(), /gratis ondernemer/);
    assert.equal(await ziet.locator('select').inputValue(), 'nl-21');
    if (FOTO) await kp.locator('#bGeld').screenshot({ path: path.join(FOTO, 'kantoor-' + width + '.png') });
    assert.deepEqual([fouten, kfouten], [[], []]);
    await ctx.close(); await kctx.close();
  } finally { await browser.close(); await stop(srv.child); fs.rmSync(dir, { recursive: true, force: true }); }
});
