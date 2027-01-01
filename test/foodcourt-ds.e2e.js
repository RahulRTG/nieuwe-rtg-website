/* Food Court: DS-presentatie met bestaande reserveringsbron en toestemming. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const h = require('./helper'), pw = h.laadPlaywright(), skip = h.geenBrowser(pw);
const { decodeer, PAD } = require('../server/middleware/stijlbundel-rij');
let srv, browser, tmp, token, gewoon;
async function api(pad, body, t) {
  const r = await fetch(srv.base + '/api/' + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (t || '') }, body: JSON.stringify(body || {}) });
  const data = await r.json(); assert.equal(r.status, 200, JSON.stringify(data)); return data;
}
test.before(async () => {
  if (skip) return;
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-foodcourt-ds-'));
  srv = await h.startServer({ env: { RTG_DATA_DIR: tmp, SMTP_URL: '', RTG_AI_UIT: '1', RTG_EXTERNE_AI_UIT: '1' } });
  for (const naam of ['foodcourt-ds', 'foodcourt-gewoon']) {
    const u = await api('auth/register', { name: naam, email: naam + '@voorbeeld.test', phone: '0612345678', password: 'geheim12345', geboortedatum: '1980-01-01', tier: 'rtg' });
    await h.keurLidGoed(srv.base, u.token, u.state.user.codename, '1980-01-01');
    if (naam === 'foodcourt-ds') token = u.token; else gewoon = u.token;
  }
  browser = await h.startBrowser(pw);
});
test.after(async () => { if (browser) await browser.close(); if (srv) await h.stop(srv.child); if (tmp) fs.rmSync(tmp, { recursive: true, force: true }); });
async function open(t = token, embed = false) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
  await ctx.addInitScript(v => { localStorage.setItem('rtg_member_token', v); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, t);
  const page = await ctx.newPage(), fouten = h.letOpFouten(page, []);
  await page.goto(srv.base + '/apps/foodcourt.html' + (embed ? '?embed=1' : ''));
  return { ctx, page, fouten };
}
test('Food Court houdt restaurantbediening toegankelijk in DS, embed, thema en RTL', { skip }, async () => {
  const { ctx, page, fouten } = await open(token, true); let writes = 0;
  page.on('request', r => { if (new URL(r.url()).pathname === '/api/reserveer') writes++; });
  try {
    await page.locator('.resto').first().waitFor();
    assert.equal(await page.locator('.ds-edge').count(), 0);
    assert.equal(await page.locator('.ds-kop').isVisible(), false);
    await page.locator('.night-hero-copy .ds-appmenu__knop').waitFor();
    const urls = await page.locator('link[rel="stylesheet"]').evaluateAll(ns => ns.map(n => n.href));
    const bladen = urls.flatMap(h => { const u = new URL(h); return u.pathname === PAD ? decodeer(u.searchParams.get('f')) : [u.pathname]; });
    assert.ok(bladen.includes('/ds/rtg-ds.css')); for (const p of bladen) assert.match(p, /^\/(ds|fonts)\//, p);
    const gronden = new Set();
    for (const [breedte, thema, richting] of [[320, 'licht', 'ltr'], [390, 'donker', 'rtl'], [820, 'rtg', 'ltr'], [1440, 'licht', 'ltr']]) {
      await page.setViewportSize({ width: breedte, height: 900 });
      await page.evaluate(([t, r]) => { RTGDs.weergave(t); document.documentElement.dir = r; }, [thema, richting]);
      gronden.add(await page.locator('body').evaluate(n => getComputedStyle(n).backgroundColor));
      assert.equal(await page.locator('#rDatum').evaluate(n => getComputedStyle(n).colorScheme), thema === 'licht' ? 'light' : 'dark');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
      const restaurant = page.locator('.resto').first();
      assert.equal(await restaurant.getAttribute('aria-haspopup'), 'dialog');
      assert.equal(await restaurant.getAttribute('aria-controls'), 'blad');
      await restaurant.focus(); await page.keyboard.press('Enter');
      await page.locator('#blad.open').waitFor();
      assert.equal(await page.locator('#blad').evaluate(n => n.scrollWidth <= n.clientWidth + 1), true);
      const vlak = await page.locator('#blad').boundingBox();
      assert.equal(vlak.y, 0); assert.equal(vlak.height, 900);
      for (const id of ['bladTerug', 'rPlus', 'rMin', 'rDatum']) assert.ok(await page.locator('#' + id).evaluate(n => n.getBoundingClientRect().height >= 44), id);
      const tijd = page.locator('.slot:not([disabled])').first();
      await tijd.waitFor();
      assert.equal(await tijd.getAttribute('aria-controls'), 'rReview');
      await tijd.focus(); await page.keyboard.press('Enter');
      await page.locator('#rReview').waitFor({ state: 'visible' });
      assert.equal(await page.locator('#rSubmit').isVisible(), true);
      assert.equal(writes, 0, 'een tijd kiezen toont eerst de aanvraag en verstuurt nog niets');
      await page.screenshot({ path: '/tmp/rtg-foodcourt-ds-' + breedte + '.png' });
      await page.locator('#bladTerug').click();
      await page.waitForFunction(() => document.activeElement === document.querySelector('.resto'));
    }
    assert.equal(gronden.size, 3); assert.equal(writes, 0); assert.deepEqual(fouten, []);
  } finally { await ctx.close(); }
});
