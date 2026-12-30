/* Producten in De Salon, in een echte browser op 390 px: de zaak hangt met haar eigen knoppen
   producten aan een bericht, het lid ziet dat het zakelijk is, tikt en staat bij dat product op de
   bestaande bestelplek (RTG Eten en de Mall). Draai: node --test test/salon-producten.e2e.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { startServer, stop, letOpFouten, laadPlaywright, browserOpties, geenBrowser, maakBetaaldRtgTestaccount } = require('./helper');
const pw = laadPlaywright(), FOTO = process.env.FOTO_MAP;
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

test('van de keuze van de zaak tot de bestelplek van het product', { skip: geenBrowser(pw), timeout: 240000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-salonprodscherm-'));
  const srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: dir, RTG_AI_UIT: '1', DEMO_SUPPLIER: 'CANFERRER' } });
  const post = async (pad, body, token) => { const r = await fetch(srv.base + pad, { method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
    const j = await r.json(); assert.equal(r.status, 200, pad + ' ' + JSON.stringify(j).slice(0, 200)); return j; };
  const browser = await pw.chromium.launch(browserOpties(pw)), fouten = [];
  const pagina = async (opslag, pad) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
    await ctx.addInitScript(o => { for (const k in o) localStorage.setItem(k, o[k]); }, { rtg_lang: 'nl', rtg_cookieinfo_v1: '1', ...opslag });
    const p = await ctx.newPage(); letOpFouten(p, fouten);
    await p.goto(srv.base + pad, { waitUntil: 'domcontentloaded' }); return p;
  };
  const foto = async (p, naam) => { if (FOTO) await p.screenshot({ path: path.join(FOTO, naam) }); };
  try {
    const lid = (await post('/api/auth/register', { name: 'Tik Koper', email: 'tik@example.test', phone: '0612345615', password: 'geheim12345', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' })).token;
    maakBetaaldRtgTestaccount(dir, 'tik@example.test');
    const man = (await post('/api/supplier/roster', { code: 'KIKUNOI' })).staff.find(s => s.role === 'manager');
    const zaak = (await post('/api/supplier/login', { code: 'KIKUNOI', staffId: man.id, pin: '1234' })).token;

    // de zaak: producten kiezen en plaatsen
    const k = await pagina({ rtg_sup_token: zaak, rtg_sup_station: 'kantoor' }, '/apps/leverancier.html');
    await k.waitForSelector('[data-ksec="marketing"]', { state: 'attached', timeout: 30000 });
    await k.locator('[data-ksec="marketing"]').click();
    await k.locator('#kSpProd [data-salp="open"]').click();
    const vakjes = k.locator('#kSpProd input[type="checkbox"]');
    await vakjes.first().waitFor();
    await vakjes.nth(0).check(); await vakjes.nth(1).check();
    assert.match(await k.innerText('#kSpProd legend'), /2 van 6/i);
    await k.fill('#kSpText', 'Vanavond op tafel');
    await k.locator('#kSpProd').scrollIntoViewIfNeeded();
    await foto(k, 'salon-kiezen.png');
    const klaar = k.waitForResponse(r => r.url().endsWith('/api/supplier/salon/post'));
    await k.locator('#kSpPost').click();
    assert.equal((await klaar).status(), 200);

    // de boer: via dezelfde route, zodat het lid ook bij de Mall uitkomt
    const boer = (await post('/api/supplier/login', { username: 'rahul', password: 'Imran' })).token;
    await post('/api/supplier/salon/bio', { bio: 'Vers van het eigen erf op het eiland.', foto: PNG }, boer);
    for (const naam of ['Vijgenjam', 'Amandelen']) await post('/api/supplier/boerderij/product', { naam, prijs: 7.5, voorraad: 12, eenheid: 'pot' }, boer);
    const oogst = (await post('/api/supplier/salon/producten', {}, boer)).producten.filter(p => p.soort === 'oogst' && ['Vijgenjam', 'Amandelen'].includes(p.naam));
    assert.equal(oogst.length, 2);
    await post('/api/supplier/salon/post', { text: 'Van het land', producten: oogst.slice(0, 2).map(p => ({ soort: p.soort, id: p.id })) }, boer);
    await post('/api/supplier/boerderij/product', { id: oogst[1].id, voorraad: 0 }, boer);

    // het lid: ziet dat het zakelijk is, tikt en staat bij het product
    const s = await pagina({ rtg_member_token: lid }, '/apps/salon.html');
    const bericht = s.locator('[data-post]', { hasText: 'Vanavond op tafel' }).first();
    await bericht.waitFor({ timeout: 30000 });
    assert.match(await bericht.innerText(), /partner/i);
    assert.match(await bericht.locator('[data-salonproducten]').innerText(), /Zakelijk bericht\. Dit verkoopt .*€/s);
    assert.equal(await bericht.locator('[data-salonproduct]').count(), 2);
    await bericht.scrollIntoViewIfNeeded();
    await foto(s, 'salon-kijker.png');
    assert.equal(await s.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'geen zijwaarts schuiven');
    const naam = await bericht.locator('[data-salonproduct] b').first().innerText();
    const land = s.locator('[data-post]', { hasText: 'Van het land' }).first();
    assert.match(await land.locator('[data-salonproduct="uitverkocht"]').innerText(), /Uitverkocht/);
    assert.equal(await land.locator('[data-salonproducten] a').count(), 1, 'uitverkocht heeft geen knop');
    const mallAdres = await land.locator('[data-salonproducten] a').getAttribute('href');
    await bericht.locator('[data-salonproducten] a').first().click();
    await s.waitForURL(u => u.pathname === '/apps/bestellen.html');
    await s.waitForFunction(n => { const g = [...document.querySelectorAll('#kaartLijst .item .nm')]; return g.length >= 1 && g[0].textContent === n; }, naam);
    await s.waitForFunction(() => { const r = document.querySelector('#kaartLijst .item').getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight - 80; });
    await foto(s, 'salon-bestellen.png');
    await s.locator('#kaartLijst .item [aria-label="Eén meer"], #kaartLijst .item [aria-label="Samenstellen"]').first().click();

    const m = await pagina({ rtg_member_token: lid }, mallAdres);
    const knop = m.locator('#bladArt button[data-id="' + oogst[0].id + '"]');
    await knop.waitFor({ timeout: 30000 });
    await m.waitForFunction(id => document.activeElement && document.activeElement.dataset.id === id, oogst[0].id);
    assert.match(await m.locator('#bladArt .kaart', { hasText: 'Vijgenjam' }).innerText(), /7,50/, 'dezelfde prijs als bij het bericht');
    await foto(m, 'salon-mall.png');
    await knop.click();
    await m.waitForSelector('#kfBevestig');
    assert.deepEqual(fouten, []);
  } finally { await browser.close(); stop(srv.child); fs.rmSync(dir, { recursive: true, force: true }); }
});
