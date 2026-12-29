'use strict';
/* Een manager richt zijn eigen jachthaven in vanuit de leverancier-app, en een
   medewerker kan dat niet (kern/inrichting.js, leverancier-55z.js). */
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, stop, letOpFouten, laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const pw = laadPlaywright();

test('de manager voegt een ligplaats toe, wijzigt hem en haalt hem weg', { skip: geenBrowser(pw) }, async () => {
  const { child, base } = await startServer({ env: { SMTP_URL: '' } });
  let browser;
  try {
    const post = (p, b, t) => fetch(base + p, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, t ? { Authorization: 'Bearer ' + t } : {}), body: JSON.stringify(b || {}) })
      .then(async r => Object.assign({ status: r.status }, await r.json()));
    const staff = (await post('/api/supplier/roster', { code: 'PORTELL' })).staff;
    const in_ = async (m, pin = '1234') => (await post('/api/supplier/login', { code: 'PORTELL', staffId: m.id, pin })).token;
    const token = await in_(staff.find(m => m.role === 'manager'));
    // de vrije voorbeeldplaatsen gaan eerst weg, zoals bij een echte zaak
    const beeld = await post('/api/supplier/inrichting', {}, token);
    assert.equal(beeld.magAanpassen, true);
    for (const r of beeld.onderdelen[0].lijsten[0].rijen.filter(r => !r.vol)) {
      assert.equal((await post('/api/supplier/inrichting/rij/weg', { cap: 'marina', lijst: 'ligplaatsen', id: r.id }, token)).ok, true);
    }
    assert.equal((await post('/api/supplier/inrichting/basis', { cap: 'golf', waarden: {} }, token)).status, 403, 'een haven is geen golfclub');
    assert.equal((await post('/api/supplier/inrichting/rij', { cap: 'marina' })).status, 401);
    const mens = staff.find(m => m.role !== 'manager');
    if (mens) {
      const ander = await in_(mens, '5678'); assert.ok(ander);
      assert.equal((await post('/api/supplier/inrichting/rij', { cap: 'marina', lijst: 'ligplaatsen', waarden: { nr: 'X1', lengteMax: 5, dagprijs: 5 } }, ander)).status, 403);
    }
    browser = await pw.chromium.launch(browserOpties(pw));
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'nl-NL', serviceWorkers: 'block' });
    await ctx.addInitScript(t => { localStorage.setItem('rtg_sup_token', t); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, token);
    const p = await ctx.newPage(), fouten = []; letOpFouten(p, fouten);
    p.on('dialog', d => d.accept());
    await p.goto(base + '/apps/leverancier.html', { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('#app.active', { timeout: 20000 });
    await p.evaluate(() => { document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.dataset.view === 'marina')); });
    const kaart = p.locator('[data-inricht="marina"] [data-inkaart]');
    await kaart.waitFor();
    if (await kaart.getAttribute('open') == null) await kaart.locator('> summary').click();
    const nieuw = kaart.locator('details').last();
    await nieuw.locator('summary').click();
    await nieuw.locator('[data-inv="nr"]').fill('A1');
    await nieuw.locator('[data-inv="lengteMax"]').fill('12,5');
    await nieuw.locator('[data-inbewaar]').click();
    await p.waitForFunction(() => /prijs per dag/.test(document.querySelector('[data-inmeld]').textContent));
    await nieuw.locator('[data-inv="dagprijs"]').fill('40');
    await nieuw.locator('[data-inbewaar]').click();
    const rij = kaart.locator('details', { hasText: 'A1' });
    await rij.waitFor();
    assert.match(await rij.locator('summary').innerText(), /lengte in meters: 12\.5 · Prijs per dag: 40/);
    await p.waitForFunction(() => /A1/.test(document.querySelector('#marWrap').innerText), null, { timeout: 10000 });
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    if (process.env.RTG_BEELD) for (const w of [390, 1280]) { await p.setViewportSize({ width: w, height: 900 }); await rij.locator('summary').click(); await kaart.scrollIntoViewIfNeeded(); await p.waitForTimeout(500); await p.screenshot({ path: process.env.RTG_BEELD + w + '.png' }); }
    if (await rij.getAttribute('open') == null) await rij.locator('summary').click();
    await rij.locator('[data-inweg]').click();
    await rij.waitFor({ state: 'detached' });
    assert.deepEqual(fouten, []);
  } finally { if (browser) await browser.close(); await stop(child); }
});
