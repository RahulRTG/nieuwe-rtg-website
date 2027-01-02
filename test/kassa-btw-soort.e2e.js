/* DE SOORT VAN EEN EIGEN ARTIKEL OP HET KASSASCHERM (public/apps/kassa.html): kiezen, verkopen, en
   in de factuur, het dagrapport en de maandboekhouding hetzelfde btw-tarief terugzien. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { startServer, stop, letOpFouten, laadPlaywright, browserOpties, geenBrowser, wachtOpTekst, wachtOpWaarde } = require('./helper');
const pw = laadPlaywright();

test('wijn, spa en een tosti als eigen artikel: elk zijn eigen tarief, overal hetzelfde', { skip: geenBrowser(pw) }, async t => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-kassasoort-'));
  const srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: map, RTG_DEMO: '1' } });
  let browser;
  t.after(async () => { if (browser) await browser.close(); await stop(srv.child); fs.rmSync(map, { recursive: true, force: true }); });
  const api = async (pad, body, token) => (await fetch(srv.base + '/api/supplier/' + pad, { method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) })).json();
  const baas = (await api('roster', { code: 'KIKUNOI' })).staff.find(x => x.role === 'manager');
  const zaak = (await api('login', { code: 'KIKUNOI', staffId: baas.id, pin: '1234' })).token;
  await api('settings', { land: 'NL' }, zaak);
  // dit stond er al voordat de kassa naar de soort vroeg
  assert.ok((await api('kassa/artikel', { naam: 'Oud artikel', prijs: 7 }, zaak)).ok);
  assert.match((await api('kassa/artikel', { naam: 'Fout', prijs: 7, soort: 'onzin' }, zaak)).error, /Kies eten/);

  browser = await pw.chromium.launch(browserOpties(pw));
  const ctx = await browser.newContext({ viewport: { width: 390, height: 900 }, serviceWorkers: 'block' }), page = await ctx.newPage(), fouten = [];
  letOpFouten(page, fouten);
  await page.addInitScript(o => { for (const [k, v] of Object.entries(o)) localStorage.setItem(k, v); }, { rtg_sup_token: zaak, rtg_lang: 'nl', rtg_cookieinfo_v1: '1' });
  await page.goto(srv.base + '/apps/kassa.html', { waitUntil: 'domcontentloaded' });
  await page.locator('#nSoort').waitFor();

  await page.locator('#nNaam').fill('Huiswijn'); await page.locator('#nPrijs').fill('9');
  await page.locator('#nVoeg').click();
  await wachtOpTekst(page, /Kies eerst de soort/, { in: '#uitkomst' });
  assert.equal(await page.locator('[data-naam="Huiswijn"]').count(), 0, 'zonder soort komt het artikel er niet bij');
  const gekozen = { Huiswijn: ['9', 'drank'], 'Spa rood': ['3', 'fris'], Tosti: ['6', 'eten'] };
  for (const [naam, [prijs, soort]] of Object.entries(gekozen)) {
    await page.locator('#nNaam').fill(naam); await page.locator('#nPrijs').fill(prijs); await page.locator('#nSoort').selectOption(soort);
    await page.locator('#nVoeg').click(); await page.locator('[data-naam="' + naam + '"]').waitFor();
  }
  await page.getByLabel('Soort van Oud artikel').selectOption('drank');
  await wachtOpWaarde(async () => (await api('kassa/instel', {}, zaak)).artikelen.find(a => a.naam === 'Oud artikel').soort === 'drank', { wat: 'de soort van het oude artikel' });
  await page.locator('#soortOpen').waitFor({ state: 'hidden' });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'past op een telefoon');
  if (process.env.SOORT_BEELD) await page.screenshot({ path: process.env.SOORT_BEELD });

  // per soort de omzet en het tarief uit de maandboekhouding van de zaak
  const potten = async () => { const r = await api('finance', {}, zaak); return Object.fromEntries(r.btw.map(b => [b.cat, b])); };
  const voor = await potten();
  for (const naam of Object.keys(gekozen)) await page.locator('[data-naam="' + naam + '"]').click();
  const antwoord = page.waitForResponse(r => r.url().endsWith('/api/supplier/pos/sale'));
  await page.locator('#payContant').click();
  const { sale, factuur } = await (await antwoord).json();
  await wachtOpTekst(page, /^Afgerekend:/, { in: '#uitkomst' });
  assert.deepEqual(sale.items.map(i => i.btwCat), ['drank', 'fris', 'eten']);
  const na = await potten(), soorten = ['drank', 'fris', 'eten'], omzet = (p, c) => p[c] ? p[c].omzet : 0;
  assert.deepEqual(soorten.map(c => Math.round((omzet(na, c) - omzet(voor, c)) * 100) / 100), [9, 3, 6], 'de boekhouding');
  assert.deepEqual(soorten.map(c => na[c].tarief), [21, 9, 9], 'het tarief per soort');
  const stuk = (await api('facturen/mijn', {}, zaak)).verkocht.find(f => f.nummer === factuur.nummer);
  assert.deepEqual(stuk.regels.map(r => r.btw), soorten.map(c => na[c].tarief), 'de factuur rekent hetzelfde');
  assert.deepEqual(fouten, []);
});
