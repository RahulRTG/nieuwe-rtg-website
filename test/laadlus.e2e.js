/* Een verzoek dat mislukt, wordt niet eindeloos herhaald -- in een echte browser.

   De brontoets (test/laadlus.test.js) kijkt naar de vorm van de code; deze telt
   wat er werkelijk over de lijn gaat als een verzoek steeds direct mislukt. Op
   de stand voor het herstel waren dat er honderden per seconde en reageerde de
   pagina niet meer. Draai: node --test test/laadlus.e2e.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, volgVerzoeken, zaakMensOpNaam } = require('./helper');

const pw = laadPlaywright();
const post = async (base, pad, body, token) => (await fetch(base + pad, { method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
  body: JSON.stringify(body || {}) })).json();

/* Laat het pad direct mislukken en tel de pogingen gedurende twee seconden na
   de eerste. Bij een lus antwoordt evaluate niet meer; daarom een eigen grens. */
async function pogingen(page, pad, openen) {
  let n = 0;
  await page.route('**' + pad, (r) => { n++; return r.abort('failed'); });
  await openen();
  for (let i = 0; i < 100 && !n; i++) await new Promise((z) => setTimeout(z, 200));
  assert.ok(n, pad + ' is nooit gevraagd; dan meet deze toets niets');
  await new Promise((z) => setTimeout(z, 2000));
  const leeft = await Promise.race([page.evaluate(() => 'ja'), new Promise((z) => setTimeout(() => z('nee'), 4000))]);
  return { n, leeft };
}

test('een mislukt verzoek laat de app van het lid en de zaak niet rondtollen', { skip: geenBrowser(pw), timeout: 170000 }, async (t) => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-laadlus-'));
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  let browser;
  try {
    browser = await pw.chromium.launch(browserOpties(pw));
    const open = async (sleutel, token) => {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
      await ctx.addInitScript(([k, v]) => { try { localStorage.setItem(k, v); } catch (e) { /* cel zonder opslag */ } }, [sleutel, token]);
      const page = await ctx.newPage(); await volgVerzoeken(page); return page;
    };
    await t.test('het beginscherm van het lid', async () => {
      const lid = await post(base, '/api/auth/register', { name: 'Lus Lid', email: 'laadlus' + process.pid + '@x.nl', phone: '0612345798',
        password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
      const page = await open('rtg_member_token', lid.token);
      const { n, leeft } = await pogingen(page, '/api/paspoort/mijn', () => page.goto(base + '/apps/app.html', { waitUntil: 'commit' }));
      assert.equal(leeft, 'ja', 'de pagina reageert niet meer na ' + n + ' pogingen');
      assert.ok(n < 15, n + ' pogingen in twee seconden: dat is een lus');
    });
    await t.test('de samenwerkingen van de zaak, met een knop om het opnieuw te proberen', async () => {
      const zaak = await post(base, '/api/supplier/roster', { code: 'KIKUNOI' });
      const baas = zaak.staff.find((s) => s.role === 'manager');
      const inlog = await post(base, '/api/supplier/login', { code: 'KIKUNOI', staffId: baas.id, pin: '1234' });
      const page = await open('rtg_sup_token', await zaakMensOpNaam(base, inlog.token, 'KIKUNOI'));
      const { n, leeft } = await pogingen(page, '/api/supplier/samenwerking/mijn', () => page.goto(base + '/apps/leverancier.html#samenwerking', { waitUntil: 'commit' }));
      assert.equal(leeft, 'ja', 'de pagina reageert niet meer na ' + n + ' pogingen');
      assert.ok(n < 15, n + ' pogingen in twee seconden: dat is een lus');
      const knop = page.locator('#swWrap button', { hasText: 'Probeer opnieuw' });
      assert.equal(await knop.count(), 1, 'het scherm zegt niet dat het laden mislukte');
      await page.unroute('**/api/supplier/samenwerking/mijn');
      await knop.evaluate((b) => b.click());
      await page.waitForFunction(() => !/Probeer opnieuw/.test(document.querySelector('#swWrap').textContent), null, { timeout: 15000 });
    });
  } finally {
    if (browser) await browser.close();
    stop(child);
    fs.rmSync(TMP, { recursive: true, force: true });
  }
});
