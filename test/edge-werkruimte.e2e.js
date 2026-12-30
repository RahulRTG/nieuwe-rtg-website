'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper');
const pw = laadPlaywright(), skip = geenBrowser(pw);
let srv, browser;
test.before(async () => { if (skip) return; srv = await startServer({ env: { RTG_AI_UIT: '1', SMTP_URL: '' } }); browser = await pw.chromium.launch(browserOpties(pw)); });
test.after(async () => { if (browser) await browser.close(); if (srv) await stop(srv.child); });
for (const width of [390, 1440]) test('Edge werkruimte: widgets, gesprekken en behoud van invoer op ' + width, { skip }, async () => {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  const page = await ctx.newPage(), fouten = letOpFouten(page, []);
  await ctx.addInitScript(() => { localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); });
  try {
    await page.goto(srv.base + '/apps/reizen.html', { waitUntil: 'domcontentloaded' });
    const edge = page.locator('.ds-edge'), lippen = edge.locator('.ds-edge__ontvouw');
    await lippen.waitFor(); assert.equal(await edge.locator('.ds-edge__balk').isVisible(), false);
    await lippen.click(); await page.getByLabel('Edge stand', { exact: true }).selectOption('paneel'); await page.locator('.ds-edgewerk__widget').first().waitFor();
    assert.equal(await lippen.isVisible(), false);
    assert.equal(await page.locator('.ds-edgewerk__widget').count(), 4);
    assert.equal(await page.locator('.ds-edgewerk__widget [data-state="guest"]').count(), 4);
    const vraag = page.getByRole('textbox', { name: 'Vraag Rahul', exact: true });
    await vraag.fill('Mijn concept blijft hier');
    await page.getByRole('button', { name: 'Klap de Edge in' }).click();
    await lippen.click(); await page.getByLabel('Edge stand', { exact: true }).selectOption('paneel'); assert.equal(await vraag.inputValue(), 'Mijn concept blijft hier');
    await page.locator('.ds-edgewerk').getByRole('button', { name: 'Verstuur naar Rahul' }).click();
    await page.getByText('Meld u aan om Rahul te spreken. Uw vraag blijft staan.').waitFor();
    assert.equal(await vraag.inputValue(), 'Mijn concept blijft hier');
    await page.locator('#dsEdgeOntvanger').selectOption('contacten');
    await page.frameLocator('.ds-edgewerk__contacten iframe').locator('#zoek').waitFor();
    assert.equal(await page.locator('.ds-edgewerk__contacten iframe').count(), 1);
    await page.locator('#dsEdgeOntvanger').selectOption('rahul');
    assert.equal(await vraag.inputValue(), 'Mijn concept blijft hier');
    await page.locator('#dsEdgeOntvanger').selectOption('contacten');
    assert.equal(await page.locator('.ds-edgewerk__contacten iframe').count(), 1);
    await page.locator('#dsEdgeOntvanger').selectOption('rahul');
    await page.getByRole('button', { name: 'Open Notities & Taken', exact: true }).click();
    await page.frameLocator('.ds-edgewerk__werkstuk iframe').locator('body').waitFor();
    await page.getByRole('button', { name: 'Terug naar widgets' }).click();
    await page.getByRole('button', { name: 'Open Notities & Taken', exact: true }).click();
    assert.equal(await page.locator('.ds-edgewerk__werkstuk iframe').count(), 1, 'werkstuk niet herladen');
    await page.getByRole('button', { name: 'Terug naar widgets' }).click();
    await page.getByRole('button', { name: 'Wijzig widgets' }).click();
    await page.locator('.ds-edgewerk__kiezer').getByText('Bestanden', { exact: true }).click();
    assert.equal(await page.locator('.ds-edgewerk__widget').count(), 3);
    await page.getByRole('button', { name: 'Wijzig widgets' }).click();
    await page.evaluate(() => document.activeElement.blur());
    assert.ok(await edge.evaluate(e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; }));
    fs.mkdirSync('../design-review/gebouwd', { recursive: true });
    await page.screenshot({ path: '../design-review/gebouwd/edge-' + width + '.png' });
    if (width === 390) {
      await page.setViewportSize({ width: 320, height: 568 });
      await page.evaluate(() => document.documentElement.dir = 'rtl');
      await vraag.focus();
      assert.equal(await page.locator('.ds-edgewerk__widgets').isVisible(), false, 'gesprek krijgt ruimte tijdens typen');
      const invoer = await vraag.boundingBox();
      assert.ok(invoer.x >= 0 && invoer.x + invoer.width <= 320 && invoer.y >= 0 && invoer.y + invoer.height <= 568, 'invoer bereikbaar bij klein RTL-venster');
    }
    await page.keyboard.press('Escape'); await lippen.waitFor();
    assert.deepEqual(fouten, []);
  } finally { await ctx.close(); }
});

test('Edge gebruikt echte taken, bewaart werkstuk en draagt Rahul over aan zijn owner', { skip }, async () => {
  const post = async (pad, body, token) => {
    const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) });
    const j = await r.json(); assert.equal(r.ok, true, pad + ': ' + JSON.stringify(j)); return j;
  };
  const t = Date.now();
  const reg = await post('/api/auth/register', { name: 'Edge proef', email: 'edge' + t + '@e.test', phone: '06' + String(t).slice(-8), password: 'geheim123', geboortedatum: '1986-04-04', tier: 'rtg' });
  const datum = new Date().toISOString().slice(0, 10);
  await post('/api/agenda/bewaar', { titel: 'Vertrek voorbereiden', datum, tijd: '15:30', locatie: 'Mijn reis' }, reg.token);
  const lijst = await post('/api/notities/bewaar', { soort: 'lijst', titel: 'Voor vertrek', items: [{ t: 'Paspoort meenemen', af: false }] }, reg.token);
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  await ctx.addInitScript(token => { localStorage.setItem('rtg_member_token', token); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, reg.token);
  const page = await ctx.newPage(), fouten = letOpFouten(page, []);
  try {
    await page.goto(srv.base + '/apps/agenda.html');
    await page.getByRole('button', { name: 'Open Edge', exact: true }).click(); await page.getByLabel('Edge stand', { exact: true }).selectOption('paneel');
    const kaart = page.locator('.ds-edgewerk__widget[data-widget="notities"]');
    await kaart.getByRole('checkbox', { name: 'Paspoort meenemen' }).click();
    await page.waitForFunction(() => document.querySelector('.ds-edgewerk__widget[data-widget="notities"] input')?.checked);
    const bewaard = await post('/api/notities/mijn', {}, reg.token);
    assert.equal(bewaard.eigen.find(x => x.id === lijst.id).items[0].af, true);
    // De widgetactie opent de bestaande editor, zonder nieuwe bewaarroutine.
    await kaart.getByRole('button', { name: /taak|lijst/i }).click();
    const frame = page.frameLocator('.ds-edgewerk__werkstuk iframe');
    await frame.locator('#ntScrim.open').waitFor();
    await frame.locator('#ntTitel').fill('Mijn onopgeslagen lijst');
    await page.getByRole('button', { name: 'Klap de Edge in' }).click();
    await page.getByRole('button', { name: 'Open Edge', exact: true }).click(); await page.getByLabel('Edge stand', { exact: true }).selectOption('paneel');
    assert.equal(await frame.locator('#ntTitel').inputValue(), 'Mijn onopgeslagen lijst');
    await page.getByRole('button', { name: 'Terug naar widgets' }).click();
    await page.waitForFunction(() => window.RTGMetgezel?.inEdge);
    const vraag = page.locator('.ds-edgewerk__invoer textarea');
    await vraag.fill('Help mij mijn reis voor te bereiden');
    await page.locator('.ds-edgewerk__stuur').click();
    await page.locator('.ds-rahul--edge').waitFor();
    await page.waitForFunction(() => !document.querySelector('.ds-edgewerk__stuur').disabled);
    assert.equal(await page.locator('.ds-rahul--edge').count(), 1);
    assert.match(await page.locator('.ds-rahul--edge .rtg-command-log').innerText(), /Help mij mijn reis/);
    await page.getByRole('button', { name: 'Context en besluiten', exact: true }).click();
    assert.equal(await page.locator('.ds-rahul--edge .rtg-command-context').isVisible(), true);
    await page.getByRole('button', { name: 'Context en besluiten', exact: true }).click();
    await page.screenshot({ path: '../design-review/gebouwd/edge-aangemeld-1440.png' });
    // Een accountwissel verwijdert bestaande werkstukken en gesprek uit Edge.
    await page.evaluate(() => { localStorage.removeItem('rtg_member_token'); window.dispatchEvent(new Event('focus')); });
    await page.getByRole('button', { name: 'Open Edge', exact: true }).waitFor();
    assert.equal(await page.locator('.ds-edgewerk iframe').count(), 0);
    assert.equal(await vraag.inputValue(), '');
    assert.deepEqual(fouten, []);
  } finally { await ctx.close(); }
});
