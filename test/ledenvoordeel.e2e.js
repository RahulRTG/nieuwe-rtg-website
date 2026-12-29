/* ============================================================================
   HET LEDENVOORDEEL OP HET SCHERM: de manager kiest het in de zaak-app, het lid
   ziet de lagere prijs op de kaart, en het kantoor leest wie meedoet.
   De som zelf staat in test/ledenvoordeel.test.js.

   Draai los: node --test test/ledenvoordeel.e2e.js
   ========================================================================== */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { startServer, stop, letOpFouten, laadPlaywright, browserOpties, geenBrowser, wachtOpRust } = require('./helper');
const pw = laadPlaywright();
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-lvs-'));
let srv, base, sup, browser;
const post = (p, b, t) => fetch(base + p, { method: 'POST',
  headers: Object.assign({ 'Content-Type': 'application/json' }, t ? { Authorization: 'Bearer ' + t } : {}),
  body: JSON.stringify(b || {}) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));

test.before(async () => {
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } }); base = srv.base;
  sup = (await post('/api/supplier/login', { username: 'rahul', password: 'Imran' })).body.token;
  if (!geenBrowser(pw)) browser = await pw.chromium.launch(browserOpties(pw));
});
test.after(async () => {
  if (browser) await browser.close();
  stop(srv && srv.child);
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
});

test('de manager kiest, het lid ziet de lagere prijs en het kantoor leest mee', { skip: geenBrowser(pw) }, async () => {
  const fouten = [], paginas = [];
  const open = async (pad, opslag) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await ctx.addInitScript(o => { for (const [k, v] of Object.entries(o)) localStorage.setItem(k, v); }, { rtg_cookieinfo_v1: '1', rtg_lang: 'nl', ...opslag });
    await ctx.route('**/api/onboarding/status', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"klaar":true}' }));
    const page = await ctx.newPage(); letOpFouten(page, fouten); paginas.push(page);
    await page.goto(base + pad, { waitUntil: 'domcontentloaded' });
    return page;
  };
  const zaak = await open('/apps/leverancier.html', { rtg_sup_token: sup });
  await zaak.waitForSelector('#lvPct', { state: 'attached', timeout: 20000 });
  await zaak.evaluate(() => { const t = document.querySelector('[data-tab="beheer"]'); if (t) t.click(); });
  await zaak.waitForSelector('#lvPct', { state: 'visible', timeout: 20000 });
  assert.match(await zaak.textContent('#lvUitleg'), /geen ledenvoordeel/);
  await zaak.fill('#lvPct', '10');
  assert.match(await zaak.textContent('#lvUitleg'), /€ 18,00.*betaalt u zelf/, 'wat het kost staat er voor het opslaan');
  // een live verversing wist niet wat er staat
  const ververst = zaak.waitForResponse(r => r.url().includes('/api/supplier/state'), { timeout: 20000 });
  await post('/api/supplier/settings', { reservationsOpen: false }, sup);
  await ververst;
  await wachtOpRust(zaak, 'body', { rondes: 3 });
  assert.equal(await zaak.inputValue('#lvPct'), '10');
  if (process.env.LV_BEELD) await zaak.locator('.card:has(#lvPct)').screenshot({ path: process.env.LV_BEELD + '-zaak.png' });
  await zaak.click('#lvZet');
  await zaak.waitForFunction(() => { const v = document.querySelector('#lvPct'); return v && v.dataset.nu === '10'; }, null, { timeout: 10000 });
  assert.equal((await post('/api/supplier/state', {}, sup)).body.state.settings.ledenvoordeelPct, 10);

  require('./lib/historisch-account')(TMP, { name: 'Lid Scherm', email: 'lvs@voorbeeld.nl', phone: '0612345679', password: 'geheim123', tier: 'rtg' });
  const lid = (await post('/api/auth/login', { login: 'lvs@voorbeeld.nl', password: 'geheim123', pasApp: 'rtg' })).body.token;
  const app = await open('/apps/app.html', { rtg_member_token: lid });
  await app.waitForFunction(() => document.querySelector('[data-tab]'), null, { timeout: 20000 });
  await app.evaluate(() => { const t = document.querySelector('[data-tab="terplaatse"],[data-goto="terplaatse"]'); if (t) t.click(); });
  await app.waitForSelector('[data-menu="KIKUNOI"]', { state: 'attached', timeout: 20000 });
  await app.evaluate(() => document.querySelector('[data-menu="KIKUNOI"]').click());
  await app.waitForSelector('#msBody .ms-item', { timeout: 15000 });
  assert.match(await app.textContent('#msMeta'), /10% ledenvoordeel in deze prijzen/);
  const kaart = (await post('/api/supplier/state', {}, sup)).body.state.menu.find(m => !m.uitverkocht);
  const getoond = await app.textContent('#msBody .ms-item[data-id="' + kaart.id + '"] .pr');
  assert.equal(Number(getoond.replace(/[^0-9,]/g, '').replace(',', '.')), Math.round(kaart.price * 90) / 100);
  if (process.env.LV_BEELD) await app.screenshot({ path: process.env.LV_BEELD + '-lid.png' });

  const eigenaar = (await post('/api/auth/login', { login: 'roellie.i@gmail.com', password: 'Imran', pasApp: 'business' })).body.token;
  const kantoor = await open('/apps/kantoren.html?kamer=boardroom', { rtg_office_token: eigenaar });
  await kantoor.waitForFunction(() => /10%/.test((document.querySelector('#gStand') || {}).textContent || ''), null, { timeout: 20000 });
  assert.match(await kantoor.textContent('#gStand'), /elke zaak zelf/);
  assert.equal(await kantoor.locator('#gKorZet').count(), 0, 'het kantoor heeft geen knop meer');
  assert.deepEqual(fouten, [], 'geen scriptfouten');
});
