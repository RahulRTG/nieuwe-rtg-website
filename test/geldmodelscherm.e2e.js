/* HET GELDMODEL OP HET SCHERM: de boardroom zet de knop om, en de wallet van een
   lid toont dan waarom opladen uit staat in plaats van een knop die niets doet.
   Draai los: node --test test/geldmodelscherm.e2e.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stop, letOpFouten, laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const pw = laadPlaywright();

test('de drie geldmodellen zijn met een knop om te zetten', { skip: pw ? false : geenBrowser(), timeout: 120000 }, async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-geldmodelscherm-'));
  const srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  let browser;
  const post = (pad, body, tok) => fetch(srv.base + pad, { method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (tok || '') }, body: JSON.stringify(body || {}) }).then(r => r.json());
  try {
    const { token } = await post('/api/auth/login', { login: 'roellie.i@gmail.com', password: 'Imran', pasApp: 'business' });
    await post('/api/pay/oplaad', { centen: 2500, idem: 'gs-1' }, token);
    browser = await pw.chromium.launch(browserOpties(pw));
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await ctx.addInitScript(t => { localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_office_token', t); }, token);
    const page = await ctx.newPage();
    const fouten = []; letOpFouten(page, fouten);
    await page.goto(srv.base + '/apps/kantoren.html?kamer=bank', { waitUntil: 'domcontentloaded' });
    const staat = (id) => page.waitForSelector('[data-geldmodel="' + id + '"][aria-pressed="true"]', { timeout: 20000 });
    await staat('partner');
    await page.click('[data-geldmodel="direct"]');
    await staat('direct');

    const wallet = await ctx.newPage(); letOpFouten(wallet, fouten);
    await wallet.goto(srv.base + '/apps/pay.html', { waitUntil: 'domcontentloaded' });
    await wallet.waitForSelector('#pLaadUit:not([hidden])', { timeout: 20000 });
    assert.match(await wallet.innerText('#pLaadUit'), /rechtstreeks/);
    assert.equal(await wallet.isVisible('#pLaad'), false, 'geen oplaadknop die niets doet');

    // C zonder vinkje verandert niets, met vinkje wel
    const geweigerd = page.waitForResponse(r => r.url().endsWith('/bank/terugstorting'));
    await page.click('[data-geldmodel="gesloten"]');
    assert.equal((await geweigerd).status(), 409);
    await staat('direct');
    await page.check('#bankTegoedGezien');
    await page.click('[data-geldmodel="gesloten"]');
    await staat('gesloten');
    if (process.env.GELDMODEL_BEELD) {
      await (await page.$('#bankGeldmodel')).screenshot({ path: process.env.GELDMODEL_BEELD + '/kantoor.png' });
      await wallet.screenshot({ path: process.env.GELDMODEL_BEELD + '/wallet.png' });
    }
    assert.deepEqual(fouten.filter(f => !/409/.test(String(f))), []);
  } finally {
    if (browser) await browser.close();
    stop(srv.child);
    fs.rmSync(TMP, { recursive: true, force: true });
  }
});
