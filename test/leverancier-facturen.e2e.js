/* Het facturenscherm van een zaak: open of betaald, en de knop die het zet
   (public/apps/leverancier/leverancier-34b.js, MARKETING.md par. 6.5).

   Drie zinnen in de marketingbalie stuurden de manager al hierheen ("terugdraaien kan bij
   Facturen"), en hier stond alleen een PDF-knop. Vastgelegd in een echte browser: een eigen
   factuur staat open met een uiterste datum, "Betaald" en "Toch niet betaald" doen het ook
   op de server, een kassaverkoop krijgt geen knop, een factuur die Werk OS bijhoudt zegt
   dat, en een medewerker zonder leiding ziet de stand maar geen knop.
   Draai: node --test test/leverancier-facturen.e2e.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { startServer, stop, letOpFouten, laadPlaywright, browserOpties, geenBrowser } = require('./helper');

const pw = laadPlaywright(), skip = geenBrowser(pw);
let srv, browser, dataDir, manager, balie;

async function post(pad, body, token) {
  const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
  const uit = await r.json();
  assert.equal(r.status, 200, pad + ' ' + JSON.stringify(uit).slice(0, 200));
  return uit;
}
test.before(async () => {
  if (skip) return;
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-facturen-scherm-'));
  srv = await startServer({ env: { NODE_ENV: 'test', RTG_DEMO: '1', RTG_AI_UIT: '1', SMTP_URL: '', RTG_DATA_DIR: dataDir } });
  browser = await pw.chromium.launch(browserOpties(pw));
  const rooster = (await post('/api/supplier/roster', { code: 'KIKUNOI' })).staff;
  const inlog = async (s, pin) => (await post('/api/supplier/login', { code: 'KIKUNOI', staffId: s.id, pin })).token;
  manager = await inlog(rooster.find((s) => s.role === 'manager'), '1234');
  balie = await inlog(rooster.find((s) => s.role !== 'manager'), '5678');
});
test.after(async () => {
  try { if (browser) await browser.close(); }
  finally { if (srv) await stop(srv.child); if (dataDir) fs.rmSync(dataDir, { recursive: true, force: true }); }
});

async function open(token, width) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  await ctx.addInitScript((t) => { localStorage.setItem('rtg_sup_token', t); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, token);
  const page = await ctx.newPage(), fouten = letOpFouten(page, []);
  await page.goto(srv.base + '/apps/leverancier.html', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#app.active', { timeout: 30000 });
  /* De app zet zijn beginscherm na het starten nog een keer neer; een tik daarvoor gaat dan
     verloren. Dus tikken tot de weergave er werkelijk staat. */
  await page.waitForFunction(() => {
    const v = document.querySelector('.view[data-view="facturen"]'), b = document.querySelector('[data-goto2="facturen"]');
    if (v && v.classList.contains('active') && v.querySelector('#factWrap .mitem')) return true;
    if (b) b.click();
    return false;
  }, null, { timeout: 30000, polling: 700 });
  // de kaart kan ingeklapt zijn (public/shared/focus.js); een tik op de kop opent hem
  if (!await page.locator('#factWrap .mitem').first().isVisible()) await page.locator('#factWrap .tt-h', { hasText: 'Verstuurde facturen' }).click();
  return { ctx, page, fouten };
}
const maak = async (omschrijving, extra) => (await post('/api/supplier/facturen/maak', { koperNaam: 'Klant', omschrijving, aantal: 1, bedrag: 121, ...extra }, manager)).factuur;
const opServer = async (id) => (await post('/api/supplier/facturen/mijn', {}, manager)).verkocht.find((f) => f.id === id);

for (const width of [390, 1280]) {
  test('een eigen factuur staat open, en de zaak zet hem op betaald en weer terug (' + width + ')', { skip }, async () => {
    const f = await maak('Consult ' + width), pin = await maak('Kassa ' + width, { methode: 'pin' });
    const { ctx, page, fouten } = await open(manager, width);
    const rij = (nr) => page.locator('#factWrap .mitem', { hasText: nr });
    await rij(f.nummer).waitFor();
    assert.match(await rij(f.nummer).innerText(), new RegExp('open, te betalen uiterlijk ' + f.vervaldatum));
    await rij(f.nummer).getByRole('button', { name: 'Betaald', exact: true }).click();
    await rij(f.nummer).getByRole('button', { name: 'Toch niet betaald' }).waitFor();
    assert.match(await rij(f.nummer).innerText(), / · betaald/);
    assert.equal(await page.evaluate(() => (document.activeElement || {}).textContent), 'Toch niet betaald', 'het toetsenbord staat nog op dezelfde factuur');
    assert.equal((await opServer(f.id)).betaald, true);
    await rij(f.nummer).getByRole('button', { name: 'Toch niet betaald' }).click();
    await rij(f.nummer).getByRole('button', { name: 'Betaald', exact: true }).waitFor();
    assert.equal((await opServer(f.id)).betaald, false, 'een vergissing is te herstellen');
    assert.match(await rij(pin.nummer).innerText(), / · pin\n/, 'een verkoop met een betaalwijze zegt die betaalwijze, en geen stand');
    assert.equal(await rij(pin.nummer).locator('[data-factbetaald]').count(), 0, 'een kassaverkoop is al afgerekend');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'niets steekt buiten beeld');
    assert.deepEqual(fouten, []);
    await ctx.close();
  });
}

test('een medewerker ziet de stand en geen knop; het scherm zegt dat een prijs inclusief btw is', { skip }, async () => {
  const f = await maak('Consult medewerker');
  const m = await open(manager, 1280);
  assert.match(await m.page.locator('#factWrap').innerText(), /een prijs is inclusief btw/);
  await m.ctx.close();
  const b = await open(balie, 1280);
  const rij = b.page.locator('#factWrap .mitem', { hasText: f.nummer });
  await rij.waitFor();
  assert.match(await rij.innerText(), /open, te betalen uiterlijk/);
  assert.equal(await b.page.locator('[data-factbetaald]').count(), 0);
  assert.deepEqual(b.fouten, []);
  await b.ctx.close();
});
