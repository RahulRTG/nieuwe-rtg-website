'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper');
const pw = laadPlaywright(), skip = geenBrowser(pw); let srv, browser;
test.before(async () => { if (skip) return; srv = await startServer({ env: { RTG_AI_UIT: '1' } }); browser = await pw.chromium.launch(browserOpties(pw)); });
test.after(async () => { if (browser) await browser.close(); if (srv) await stop(srv.child); });
for (const width of [1440, 390]) test('atelier: drie leesbare thema’s, conceptbehoud en voorkeur op ' + width, { skip }, async () => {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  const post = async (path, body, token) => {
    const response = await fetch(srv.base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) });
    const value = await response.json(); assert.ok(response.ok, path); return value;
  };
  const stamp = Date.now(), account = await post('/api/auth/register', { name: 'Atelierproef', email: 'atelier' + stamp + '@e.test', phone: '06' + String(stamp).slice(-8), password: 'geheim123', geboortedatum: '1986-04-04', tier: 'rtg' });
  await post('/api/agenda/bewaar', { titel: 'Ontwerp bespreken', datum: new Date().toISOString().slice(0, 10), tijd: '15:30', locatie: 'Atelierproef' }, account.token);
  await post('/api/notities/bewaar', { soort: 'lijst', titel: 'Ontwerpreview', items: [{ t: 'Drie thema’s bekijken', af: false }] }, account.token);
  await ctx.addInitScript(token => { localStorage.setItem('rtg_member_token', token); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, account.token);
  const page = await ctx.newPage(), errors = letOpFouten(page, []); page.setDefaultTimeout(15000);
  try {
    await page.goto(srv.base + '/apps/reizen.html');
    await page.getByRole('button', { name: 'Open Edge', exact: true }).click();
    await page.getByLabel('Edge stand', { exact: true }).selectOption('werkruimte');
    await page.locator('.ds-edgewerk__widget').first().waitFor({ state: 'attached' });
    await page.waitForFunction(() => [...document.querySelectorAll('.ds-edgewerk__widget .wd-widget-content')].every(e => e.dataset.state && e.dataset.state !== 'loading'));
    if (width < 1024) await page.getByRole('button', { name: 'Toon Rahul & contacten', exact: true }).click();
    const vraag = page.getByRole('textbox', { name: 'Vraag Rahul', exact: true });
    await vraag.fill('Mijn onopgeslagen vraag');
    await page.evaluate(async () => {
      const image = new Image(); image.src = '/images/brand/rtg-painted-horizon.webp'; await image.decode();
    });
    const backgrounds = new Set();
    for (const thema of ['licht', 'donker', 'bordeaux']) {
      await page.getByLabel('Kleurthema', { exact: true }).selectOption(thema);
      assert.equal(await vraag.inputValue(), 'Mijn onopgeslagen vraag');
      assert.equal(await page.evaluate(() => localStorage.getItem('rtg.ds.weergave')), thema);
      const state = await page.evaluate(() => {
        const root = document.querySelector('.ds-edgewerk');
        const light = value => { const rgb = value.match(/[\d.]+/g).slice(0, 3).map(Number).map(n => { n /= 255; return n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4; }); return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722; };
        const pair = selector => { const s = getComputedStyle(root.querySelector(selector)); const a = light(s.color), b = light(s.backgroundColor); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05); };
        const s = getComputedStyle(root), r = root.getBoundingClientRect();
        return { background: s.backgroundColor, contrast: pair('.ds-edgewerk__gesprek'), action: pair('.ds-edgewerk__stuur'), fits: r.x >= 0 && r.right <= innerWidth + 1 && r.y >= 0 && r.bottom <= innerHeight + 1, overflow: document.documentElement.scrollWidth > innerWidth, art: getComputedStyle(root.querySelector('.ds-edgewereld__kunst')).backgroundImage };
      });
      backgrounds.add(state.background); assert.ok(state.contrast >= 4.5, thema + ' tekstcontrast: ' + state.contrast); assert.ok(state.action >= 4.5, thema + ' actiecontrast: ' + state.action);
      assert.ok(state.fits && !state.overflow, thema + ' binnen scherm'); assert.match(state.art, /rtg-painted-horizon/);
      fs.mkdirSync('../design-review/atelier', { recursive: true });
      await page.screenshot({ path: '../design-review/atelier/' + thema + '-' + width + '.png' });
      if (width < 1024) {
        await page.getByRole('button', { name: 'Toon Widgets', exact: true }).click();
        await page.screenshot({ path: '../design-review/atelier/' + thema + '-widgets-' + width + '.png' });
        await page.getByRole('button', { name: 'Toon Rahul & contacten', exact: true }).click();
      }
    }
    assert.equal(backgrounds.size, 3, 'drie verschillende paletten');
    await page.evaluate(() => { document.documentElement.dir = 'rtl'; });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.getByRole('button', { name: 'Klap de Edge in' }).click();
    await page.getByRole('button', { name: 'Open Edge', exact: true }).click();
    await page.getByLabel('Edge stand', { exact: true }).selectOption('werkruimte');
    if (width < 1024) await page.getByRole('button', { name: 'Toon Rahul & contacten', exact: true }).click();
    assert.equal(await vraag.inputValue(), 'Mijn onopgeslagen vraag');
    await page.reload();
    await page.getByRole('button', { name: 'Open Edge', exact: true }).click();
    assert.equal(await page.getByLabel('Kleurthema', { exact: true }).inputValue(), 'bordeaux');
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); }
});
