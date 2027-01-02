/* EEN RETOUR OP HET KASSASCHERM (public/apps/kassa.html): het bonnummer invullen, de echt
   betaalde prijs terugzien, en zonder bonnummer lezen dat de btw dan blijft staan. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { startServer, stop, letOpFouten, laadPlaywright, browserOpties, geenBrowser, wachtOpTekst } = require('./helper');
const pw = laadPlaywright();

test('retour met en zonder bonnummer', { skip: geenBrowser(pw) }, async t => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-kasretour-'));
  const srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: map, RTG_DEMO: '1' } });
  let browser;
  t.after(async () => { if (browser) await browser.close(); await stop(srv.child); fs.rmSync(map, { recursive: true, force: true }); });
  const api = async (pad, body, token) => (await fetch(srv.base + '/api/supplier/' + pad, { method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) })).json();
  const baas = (await api('roster', { code: 'KIKUNOI' })).staff.find(x => x.role === 'manager');
  const zaak = (await api('login', { code: 'KIKUNOI', staffId: baas.id, pin: '1234' })).token;
  await api('kassa/artikel', { naam: 'Retourthee', prijs: 10, soort: 'fris' }, zaak);
  const { sale } = await api('pos/sale', { total: 9, method: 'contant', korting: { bedrag: 1, reden: 'vaste klant' }, items: [{ name: 'Retourthee', qty: 1, price: 10 }] }, zaak);

  browser = await pw.chromium.launch(browserOpties(pw));
  const ctx = await browser.newContext({ viewport: { width: 390, height: 900 }, serviceWorkers: 'block' }), page = await ctx.newPage(), fouten = [];
  letOpFouten(page, fouten);
  await page.addInitScript(o => { for (const [k, v] of Object.entries(o)) localStorage.setItem(k, v); }, { rtg_sup_token: zaak, rtg_lang: 'nl', rtg_cookieinfo_v1: '1' });
  await page.goto(srv.base + '/apps/kassa.html', { waitUntil: 'domcontentloaded' });
  const retour = async nummer => {
    await page.locator('[data-naam="Retourthee"]').click();
    await page.locator('#pRetour').click();
    await page.locator('#vraagVeld').fill('koud'); await page.locator('#vraagOk').click();
    await wachtOpTekst(page, /^Bonnummer$/, { in: '#vraagKop' });
    await page.locator('#vraagVeld').fill(nummer); await page.locator('#vraagOk').click();
  };
  await retour(sale.bon.toLowerCase());
  await wachtOpTekst(page, /Retour geboekt: .*9,00.*creditnota/, { in: '#uitkomst' });
  await retour('');
  await wachtOpTekst(page, /Retour geboekt: .*10,00.*Zonder bonnummer/, { in: '#uitkomst' });
  assert.deepEqual(fouten, []);
});
