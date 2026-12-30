/* Training: de DS-presentatie uit #821 met de bestaande widget-broncontroller. */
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
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-training-ds-'));
  srv = await h.startServer({ env: { RTG_DATA_DIR: tmp, SMTP_URL: '', RTG_AI_UIT: '1', RTG_EXTERNE_AI_UIT: '1' } });
  for (const naam of ['training-ds', 'training-gewoon']) {
    const u = await api('auth/register', { name: naam, email: naam + '@voorbeeld.test', phone: '0612345678', password: 'geheim12345', geboortedatum: '1980-01-01', tier: 'rtg' });
    if (naam === 'training-ds') token = u.token; else gewoon = u.token;
  }
  browser = await h.startBrowser(pw);
});
test.after(async () => { if (browser) await browser.close(); if (srv) await h.stop(srv.child); if (tmp) fs.rmSync(tmp, { recursive: true, force: true }); });
async function open(t = token, embed = false) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
  await ctx.addInitScript(v => { localStorage.setItem('rtg_member_token', v); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, t);
  const page = await ctx.newPage(), fouten = h.letOpFouten(page, []);
  await page.goto(srv.base + '/apps/training.html' + (embed ? '?embed=1' : ''));
  return { ctx, page, fouten };
}
async function deel(page, naam) {
  await page.getByRole('navigation', { name: 'Delen van deze app' }).getByRole('button', { name: naam, exact: true }).click();
}
test('Training bewaart vervolgwerk en herleest onzeker resultaat zonder tweede mutatie', { skip }, async () => {
  const { ctx, page, fouten } = await open(); let release;
  try {
    await page.locator('#trainingInvoer').click();
    await page.locator('#tNaam').fill('Eigen schema'); await page.locator('#tDuur').fill('20');
    await page.locator('#tDagen').fill('1,2,3,4,5,6,7');
    let arrived; const arrival = new Promise(r => arrived = r), held = new Promise(r => release = r);
    await page.route('**/api/training/zet', async route => { const response = await route.fetch(); arrived(); await held; await route.fulfill({ response }); });
    await page.locator('#tMaak').click(); await arrival;
    await page.locator('#tNaam').fill('Volgend eigen schema'); await page.locator('#tWat').fill('Vervolg na bewaren'); release();
    await page.waitForFunction(() => document.querySelector('#schema').textContent.includes('Eigen schema'));
    assert.equal(await page.locator('#tNaam').inputValue(), 'Volgend eigen schema');
    assert.equal(await page.locator('#tWat').inputValue(), 'Vervolg na bewaren');
    assert.equal(await page.locator('#tDuur').inputValue(), '');
    const source = await api('training', {}, token); assert.equal(source.schema.filter(t => t.naam === 'Eigen schema').length, 1);
    await page.unroute('**/api/training/zet');
    await deel(page, 'Iets los noteren');
    await page.locator('#lWat').fill('Mijn genoteerde wandeling'); await page.locator('#lDuur').fill('15');
    let writes = 0;
    await page.route('**/api/training/deed', async route => { writes++; await route.fetch(); await route.fulfill({ json: { ok: false } }); });
    await page.locator('#lNoteer').click(); await page.getByText('Geen bevestiging ontvangen. Controleer uw schema opnieuw.', { exact: true }).waitFor();
    await page.locator('#lWat').fill('Volgende wandeling'); await page.locator('#lNoteer').click();
    await page.getByText('Controleer uw schema opnieuw voordat u nog iets noteert.', { exact: true }).waitFor();
    assert.equal(writes, 1);
    await page.locator('#opnieuw').click();
    await page.waitForFunction(() => document.querySelector('#log').textContent.includes('Mijn genoteerde wandeling'));
    assert.equal(await page.locator('#lWat').inputValue(), 'Volgende wandeling');
    assert.equal(await page.locator('#tNaam').inputValue(), 'Volgend eigen schema');
    assert.equal((await api('training', {}, token)).gedaan.filter(g => g.wat === 'Mijn genoteerde wandeling').length, 1);
    assert.equal(writes, 1); assert.deepEqual(fouten, []);
  } finally { if (release) release(); await ctx.close(); }
});
test('gekozen training tekent via DS Edge af in de bestaande meting', { skip }, async () => {
  const rows = (await api('training', {}, token)).schema, id = rows.find(t => t.naam === 'Eigen schema').id;
  const { ctx, page, fouten } = await open();
  try {
    await page.goto(srv.base + '/apps/training.html?training=' + id);
    await page.locator('[data-deed]').waitFor();
    assert.equal(await page.locator('#trainingInvoer').isVisible(), false);
    await page.evaluate(() => RTGDs.edgeScherm.zet('balk'));
    await page.locator('.ds-edge__balk [data-ds-edge="acties"]').click();
    await page.locator('.ds-edge__blad').getByRole('button', { name: 'Training aftekenen', exact: true }).click();
    await page.locator('#vandaag').getByText(/afgetekend/).waitFor();
    assert.equal((await api('training', {}, token)).vandaagOpSchema.find(t => t.id === id).gedaan, true);
    assert.equal((await api('metingen', {}, token)).beeld.beweging.vandaag, 35);
    assert.equal(await page.evaluate(() => RTGAdaptief.context().object.id), id);
    assert.equal(await page.locator('.ds-kop').isVisible(), true); assert.equal(await page.locator('.ds-edge').count(), 1);
    assert.deepEqual(fouten, []);
  } finally { await ctx.close(); }
});
test('ingebedde Training gebruikt alleen DS en blijft bruikbaar in thema en RTL', { skip }, async () => {
  const { ctx, page, fouten } = await open(token, true);
  try {
    await page.locator('#trainingInvoer').click();
    assert.equal(await page.locator('html[data-ds]').count(), 1);
    assert.equal(await page.locator('.ds-edge').count(), 0); assert.equal(await page.locator('.ds-kop').isVisible(), false);
    await page.locator('.ds-persoonlijk__kop .ds-appmenu__knop').waitFor();
    const urls = await page.locator('link[rel="stylesheet"]').evaluateAll(ns => ns.map(n => n.href));
    const bladen = urls.flatMap(h => { const u = new URL(h); return u.pathname === PAD ? decodeer(u.searchParams.get('f')) : [u.pathname]; });
    assert.ok(bladen.includes('/ds/rtg-ds.css')); for (const p of bladen) assert.match(p, /^\/(ds|fonts)\//, p);
    const gronden = new Set();
    for (const [breedte, thema, richting] of [[320, 'licht', 'ltr'], [390, 'donker', 'rtl'], [820, 'rtg', 'ltr'], [1440, 'licht', 'ltr']]) {
      await page.setViewportSize({ width: breedte, height: 900 });
      await page.evaluate(([t, r]) => { RTGDs.weergave(t); document.documentElement.dir = r; }, [thema, richting]);
      gronden.add(await page.locator('body').evaluate(n => getComputedStyle(n).backgroundColor));
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
      assert.ok(await page.locator('#tMaak').evaluate(n => n.getBoundingClientRect().height >= 44));
      await page.screenshot({ path: '/tmp/rtg-training-ds-' + breedte + '.png', fullPage: true });
    }
    assert.equal(gronden.size, 3); assert.deepEqual(fouten, []);
  } finally { await ctx.close(); }
});
