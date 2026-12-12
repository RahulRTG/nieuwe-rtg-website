'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stopHard, laadPlaywright, browserOpties, letOpFouten } = require('./helper');
const { haalSessies } = require('../scripts/lib/proefsessies');
let srv, browser, data, token;
test.before(async () => {
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-sitemaker-beelden-'));
  srv = await startServer({ env: { RTG_DATA_DIR: data, SMTP_URL: '', PG_URL: '', DATABASE_URL: '' } });
  const rollen = await haalSessies(srv.base, ['lid'], { betaaldeTestDatamap: data });
  assert.deepEqual(rollen.overgeslagen, []);
  token = rollen.sessies.lid.waarde;
  const pw = laadPlaywright(); assert.ok(pw, 'een echte browser is nodig');
  browser = await pw.chromium.launch(browserOpties(pw));
});
test.after(async () => {
  if (browser) await browser.close();
  if (srv) await stopHard(srv.child);
  if (data) fs.rmSync(data, { recursive: true, force: true });
});
for (const breedte of [1280, 1100, 1440]) test('Website: beide beeldknoppen blijven met de muis bereikbaar bij ' + breedte + ' px', async () => {
  const ctx = await browser.newContext({ viewport: { width: breedte, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  await ctx.addInitScript(t => {
    localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); localStorage.setItem('rtg_member_token', t);
  }, token);
  const page = await ctx.newPage(), fouten = []; letOpFouten(page, fouten);
  try {
    await page.goto(srv.base + '/apps/sitemaker.html', { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForSelector('body[data-rtg-desktop-state="ready"]');
    for (const selector of ['.wp-edit-atmosphere', '.wp-edit-images']) {
      await page.locator(selector).click({ timeout: 4000 });
      await page.waitForSelector('.pi-editor[open]', { timeout: 4000 });
      await page.keyboard.press('Escape');
      await page.waitForSelector('.pi-editor[open]', { state: 'hidden', timeout: 4000 });
    }
    assert.deepEqual(fouten, []);
  } finally { await ctx.close(); }
});
