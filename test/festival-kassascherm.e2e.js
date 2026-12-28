/* DE FESTIVALKASSA OP HET SCHERM.

   De kern en de route hebben hun eigen toetsen (festival-kassa, festival-routes). Wat die niet zien: of de knop
   RTG Pay ook echt een pas geeft, en of de medewerker leest WAAROM een betaling niet doorging. Die zin werd
   meteen overschreven door het verse aanbod, en dan is een verkoop voor zijn ogen verdwenen zonder uitleg.
   Draai: node --test test/festival-kassascherm.e2e.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stop, letOpFouten } = require('./helper');
const { laadBrowser, browserOpties, geenBrowser } = require('./browser');
const pw = laadBrowser();

test('RTG Pay aan de festivalkassa: een foute code zegt waarom, een goede geeft de pas', { skip: geenBrowser(pw) }, async () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-festkassa-'));
  const srv = await startServer({ env: { RTG_DATA_DIR: map, SMTP_URL: '' } });
  const post = async (pad, body, token) => (await fetch(srv.base + pad, { method: 'POST', body: JSON.stringify(body || {}),
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) } })).json();
  let browser;
  try {
    const { staff } = await post('/api/supplier/roster', { code: 'ESVEDRA' });
    const { token } = await post('/api/supplier/login', { code: 'ESVEDRA', staffId: staff.find(x => x.role === 'manager').id, pin: '1234' });
    const festival = (await post('/api/festival/nieuw', { naam: 'Testival' }, token)).festival.id;
    const editie = (await post('/api/festival/editie', { festival, jaar: 2027 }, token)).editie.id;
    await post('/api/festival/dag', { festival, editie, datum: new Date().toISOString().slice(0, 10), open: '00:00', sluit: '23:59' }, token);
    await post('/api/festival/plek', { festival, editie, naam: 'Terrein', soort: 'terrein', capaciteit: 50 }, token);
    await post('/api/festival/product', { festival, editie, naam: 'Dagkaart', prijs: 40, voorraad: 2, rechten: [{ soort: 'festival.entree' }] }, token);
    const lid = (await post('/api/login', { tier: 'rtg' })).token;
    assert.equal((await post('/api/pay/oplaad', { centen: 5000, idem: 'kassascherm' }, lid)).ok, true);

    browser = await pw.chromium.launch(browserOpties(pw));
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    const page = await ctx.newPage(), fouten = letOpFouten(page, []);
    await page.addInitScript(t => localStorage.setItem('rtg_sup_token', t), token);
    await page.goto(srv.base + '/apps/festival.html');
    await page.evaluate(() => document.querySelector('[data-blad="kassa"]').click());
    const zetVast = async () => {
      await page.click('#kassaAanbod button');
      await page.fill('#kassaKoper', 'Kobalt'); await page.click('#kassaZet');
      await page.waitForSelector('#kassaOpen:not([hidden])');
    };
    const aanbodVers = () => page.waitForResponse(r => r.url().endsWith('/api/festival/producten'));

    await zetVast();
    await page.fill('#kassaPayCode', 'KC-BESTAAT-NIET');
    const vers = aanbodVers(); await page.click('#kassaPay'); await vers;
    await page.waitForSelector('#kassaOpen', { state: 'hidden' });
    await page.waitForFunction(() => /2 vrij/.test(document.querySelector('#kassaAanbod').textContent));
    assert.match(await page.innerText('#kassaZin'), /betaalcode/i, 'de reden staat er nog als het aanbod ververst is');

    await zetVast();
    const { code } = await post('/api/pay/kascode', { maxCenten: 5000, idem: 'kassascherm-code' }, lid);
    await page.fill('#kassaPayCode', code); await page.click('#kassaPay');
    await page.waitForSelector('#kassaPas:not([hidden])');
    assert.match(await page.innerText('#kassaPasCode'), /^FP\./);
    assert.match(await page.innerText('#kassaPasBij'), /Kobalt · rtgpay · € 40,00/);
    assert.deepEqual(fouten, []);
  } finally {
    if (browser) await browser.close();
    stop(srv);
    fs.rmSync(map, { recursive: true, force: true });
  }
});
