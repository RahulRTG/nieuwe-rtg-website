/* Table: de DS-presentatie uit #821 met de bestaande widget-broncontroller. */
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
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-table-ds-'));
  srv = await h.startServer({ env: { RTG_DATA_DIR: tmp, SMTP_URL: '', RTG_AI_UIT: '1', RTG_EXTERNE_AI_UIT: '1' } });
  for (const naam of ['table-ds', 'table-gewoon']) {
    const u = await api('auth/register', { name: naam, email: naam + '@voorbeeld.test', phone: '0612345678', password: 'geheim12345', geboortedatum: '1980-01-01', tier: 'rtg' });
    if (naam === 'table-ds') token = u.token; else gewoon = u.token;
  }
  await h.elevateTier(srv.base, token, 'lifestyle'); browser = await h.startBrowser(pw);
});
test.after(async () => { if (browser) await browser.close(); if (srv) await h.stop(srv.child); if (tmp) fs.rmSync(tmp, { recursive: true, force: true }); });
async function open(t = token, embed = false) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
  await ctx.addInitScript(v => { localStorage.setItem('rtg_member_token', v); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, t);
  const page = await ctx.newPage(), fouten = h.letOpFouten(page, []);
  await page.goto(srv.base + '/apps/table.html' + (embed ? '?embed=1' : ''));
  return { ctx, page, fouten };
}
test('DS-scherm voert bestaande Table-hoofdtaak uit via toetsenbord en Edge', { skip }, async () => {
  const { ctx, page, fouten } = await open();
  try {
    await page.locator('#nN').waitFor(); assert.equal(await page.locator('html[data-ds]').count(), 1);
    const urls = await page.locator('link[rel="stylesheet"]').evaluateAll(ns => ns.map(n => n.href));
    const bladen = urls.flatMap(h => { const u = new URL(h); return u.pathname === PAD ? decodeer(u.searchParams.get('f')) : [u.pathname]; });
    assert.ok(bladen.includes('/ds/rtg-ds.css'));
    for (const p of bladen) assert.match(p, /^\/(ds|fonts)\//, p);
    await page.getByLabel('Naam gelegenheid', { exact: true }).fill('DS diner');
    await page.getByLabel('Locatie', { exact: true }).fill('Eigen zaal');
    await page.getByRole('button', { name: 'Aanmaken', exact: true }).click();
    await page.getByRole('navigation', { name: 'Delen van deze app' }).getByRole('button', { name: 'Gelegenheden', exact: true }).click();
    const diner = page.getByRole('button').filter({ hasText: 'DS diner' }); await diner.focus(); await page.keyboard.press('Enter');
    await page.locator('#gN').fill('Echte gast'); await page.locator('#mGe').fill('Menuconcept');
    await page.evaluate(() => RTGDs.edgeScherm.zet('balk'));
    await page.locator('.ds-edge__balk [data-ds-edge="acties"]').click();
    await page.locator('.ds-edge__blad').getByRole('button', { name: 'Gast toevoegen', exact: true }).click();
    await page.locator('.item').getByText('Echte gast', { exact: true }).waitFor();
    assert.equal(await page.locator('#mGe').inputValue(), 'Menuconcept');
    const bron = await api('member/rechterhand/table', {}, token), e = bron.events.find(x => x.naam === 'DS diner');
    assert.equal(e.gasten.length, 1); assert.equal(e.gasten[0].naam, 'Echte gast');
    assert.equal(await page.evaluate(() => RTGAdaptief.context().object.id), e.id);
    assert.equal(await page.locator('.ds-edge').count(), 1); assert.deepEqual(fouten, []);
  } finally { await ctx.close(); }
});
test('ingebed Table volgt DS-themas op smalle breedte en RTL zonder tweede Edge', { skip }, async () => {
  const { ctx, page, fouten } = await open(token, true);
  try {
    await page.locator('#nN').waitFor();
    assert.equal(await page.locator('.ds-edge').count(), 0);
    await page.locator('.ds-tafel__kop .ds-appmenu__knop').waitFor();
    assert.equal(await page.locator('.ds-appmenu__knop.amn-zweef').count(), 0, 'ingebed appmenu gebruikt eigen koprij');
    await page.getByRole('navigation', { name: 'Delen van deze app' }).getByRole('button', { name: 'Nieuwe gelegenheid', exact: true }).click();
    const gronden = new Set();
    for (const [breedte, thema, richting] of [[320, 'licht', 'ltr'], [390, 'donker', 'rtl'], [820, 'rtg', 'ltr'], [1440, 'licht', 'ltr']]) {
      await page.setViewportSize({ width: breedte, height: 900 });
      await page.evaluate(([t, r]) => { RTGDs.weergave(t); document.documentElement.dir = r; }, [thema, richting]);
      assert.equal(await page.locator('#nD').evaluate(n => getComputedStyle(n).colorScheme), thema === 'licht' ? 'light' : 'dark');
      gronden.add(await page.locator('body').evaluate(n => getComputedStyle(n).backgroundColor));
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, thema + ' ' + breedte);
      assert.ok(await page.locator('#nDoe').evaluate(n => n.getBoundingClientRect().height >= 44));
      await page.screenshot({ path: '/tmp/rtg-table-ds-' + breedte + '.png', fullPage: true });
    }
    assert.equal(gronden.size, 3); assert.deepEqual(fouten, []);
  } finally { await ctx.close(); }
});
test('DS-migratie behoudt de bestaande Lifestyle-toegangsgrens', { skip }, async () => {
  const { ctx, page } = await open(gewoon);
  try { await page.waitForFunction(() => document.querySelector('#main').textContent.includes('Lifestyle')); assert.equal(await page.locator('#nDoe').count(), 0); }
  finally { await ctx.close(); }
});
