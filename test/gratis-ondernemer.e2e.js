/* De gratis ondernemer in een echte browser: het aanmeldscherm zegt wat het kost, en
   de ondernemer-poort brengt de manager naar de verkoopafspraak en daarna online.
   Draai: node --test test/gratis-ondernemer.e2e.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { startServer, stop, letOpFouten, laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const pw = laadPlaywright(), skip = geenBrowser(pw);
const FOTO = process.env.FOTO_MAP;

for (const width of [390, 1280]) test('van poort naar akkoord naar online (' + width + ')', { skip }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-gratisscherm-'));
  const srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: dir, RTG_AI_UIT: '1' } });
  const browser = await pw.chromium.launch(browserOpties(pw));
  const post = async (pad, body, token) => { const r = await fetch(srv.base + pad, { method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
    const j = await r.json(); assert.equal(r.status, 200, pad + ' ' + JSON.stringify(j).slice(0, 200)); return j; };
  const context = () => browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  try {
    const email = 'gratis' + width + '@rtg.test', password = 'Wachtwoord123';
    const eigenaar = (await post('/api/auth/register', { name: 'Gratis Ondernemer', email, phone: '+316123' + (10000 + width), password,
      geboortedatum: '1988-03-11', tier: 'guest' })).token;
    const ctx = await context(), page = await ctx.newPage(), fouten = letOpFouten(page, []);
    await page.goto(srv.base + '/apps/partner-worden.html', { waitUntil: 'domcontentloaded' });
    await page.locator('#kosten').scrollIntoViewIfNeeded();
    assert.match(await page.locator('#kosten').innerText(), /15% commissie/);
    assert.match(await page.locator('body').innerText(), /een gratis account is genoeg/i);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'geen zijwaarts schuiven');
    if (FOTO) await page.screenshot({ path: path.join(FOTO, 'aanmelden-' + width + '.png'), fullPage: true });

    await post('/api/partner/apply', { company: 'Gratis Tafel BV', type: 'restaurant', city: 'Rotterdam', contactName: 'A. Vragende', email,
      akkoord: true, bevoegd: true, waarheidsgetrouw: true, kvkNummer: '68750110', vestigingsnummer: '000037178598', bewijzen: { nvwa: 'NVWA-' + width } }, eigenaar);
    const office = (await post('/api/auth/login', { login: 'roellie.i@gmail.com', password: 'Imran', pasApp: 'business' })).token;
    const a = (await post('/api/office/state', {}, office)).state.partnerApplications.find(x => x.company === 'Gratis Tafel BV');
    for (const e of a.toelating.eisen) await post('/api/office/partner/controle', { id: a.id, onderdeel: e.id,
      uitkomst: e.id === 'vergunningenscan' ? 'niet_van_toepassing' : 'geverifieerd', referentie: 'Officieel register ' + e.id }, office);
    await post('/api/office/partner/decide', { id: a.id, action: 'goedkeuren' }, office);
    const sup = (await post('/api/supplier/mijn/login', { login: email, password })).token;
    await post('/api/supplier/salon/bio', { bio: 'Een kleine tafel met verse producten uit de streek.',
      foto: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' }, sup);

    const zctx = await context();
    await zctx.addInitScript(t => { localStorage.setItem('rtg_sup_token', t); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, sup);
    const zp = await zctx.newPage(), zfouten = letOpFouten(zp, []);
    await zp.goto(srv.base + '/apps/leverancier.html', { waitUntil: 'domcontentloaded' });
    // eerst de sprong naar de eigen sector-app laten landen
    await zp.waitForURL(/sector=restaurant/);
    const poort = zp.locator('.poort-kaart');
    await poort.locator('.p-stap').first().waitFor();
    await poort.locator('[data-rond="werk"]').click();
    await zp.waitForFunction(() => !document.querySelector('[data-rond="werk"]'));
    assert.doesNotMatch(await poort.innerText(), /kassa/i, 'geen kassastap zonder kassa');
    assert.equal(await poort.locator('[data-online]').isDisabled(), true);
    const kleur = await poort.evaluate(el => [el.querySelector('.p-rond h3'), el.querySelector('.p-rond')].map(x => getComputedStyle(x)).map((c, i) => i ? c.backgroundColor : c.color));
    assert.notEqual(kleur[0], 'rgb(255, 255, 255)', 'de koppen zijn leesbaar op het lichte vlak: ' + kleur);
    if (FOTO) await zp.screenshot({ path: path.join(FOTO, 'poort-' + width + '.png') });
    await poort.locator('[data-kamer="#boekhouding"]').click();
    const kaart = zp.locator('#vaKaart');
    await kaart.locator('.st-row').first().waitFor({ state: 'attached', timeout: 30000 });
    if (!await kaart.locator('#vaOk').isVisible()) await kaart.locator('h3').first().click();
    await kaart.locator('#vaLand').selectOption('NL');
    await kaart.locator('#vaOk').check();
    await kaart.locator('#vaGo').click();
    await zp.waitForFunction(() => /geldt vanaf nu/.test((document.querySelector('#vaKaart') || {}).innerText || ''));
    if (FOTO) await kaart.screenshot({ path: path.join(FOTO, 'kaart-' + width + '.png') });
    // opnieuw openen: ook een zaak die geen voorbeeldzaak is, blijft ingelogd
    await zp.goto(srv.base + '/apps/leverancier.html', { waitUntil: 'domcontentloaded' });
    await zp.waitForSelector('#app.active', { timeout: 30000 });
    await zp.waitForSelector('#homeBoek', { timeout: 30000 });
    if (FOTO) await zp.screenshot({ path: path.join(FOTO, 'overzicht-' + width + '.png') });
    await zp.locator('.poort-band .p-open').click();
    await zp.waitForFunction(() => { const b = document.querySelector('.poort-kaart [data-online]'); return b && !b.disabled; });
    await poort.locator('[data-online]').click();
    await zp.locator('.poort-toast').waitFor();
    assert.deepEqual([fouten, zfouten], [[], []]);
    await ctx.close(); await zctx.close();
  } finally { await browser.close(); await stop(srv.child); fs.rmSync(dir, { recursive: true, force: true }); }
});
