/* DE WIDGETS DOEN MEE (EDGE.md par. 16): een vastgezette widget toont de handelingen
   van zijn app uit hetzelfde register, brengt u bij de knop en geeft de vraag door aan
   Rahul. Zonder eigen lijst, en zonder iets uit te voeren. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper');
const pw = laadPlaywright(), skip = geenBrowser(pw);

test('van widget naar de knop, en van widget naar Rahul', { skip }, async () => {
  const srv = await startServer({ env: { SMTP_URL: '', RTG_AI_UIT: '1' } });
  const browser = await pw.chromium.launch(browserOpties(pw)), fouten = [];
  try {
    const lid = await fetch(srv.base + '/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Widget Proef', email: 'widget-' + Date.now() + '@voorbeeld.test', password: 'geheim12345', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' }) }).then(r => r.json());
    /* De intake is gedaan: zolang die openstaat, sluit de leden-app zijn werktafel. */
    const post = (pad, body) => fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + lid.token }, body: JSON.stringify(body) }).then(r => r.json());
    const intake = await post('/api/onboarding/status', {});
    await post('/api/onboarding/teken', { naam: 'Widget Proef', akkoord: true, contractVersion: intake.contract.versie });
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1050 }, serviceWorkers: 'block', reducedMotion: 'reduce', locale: 'nl-NL' });
    await ctx.addInitScript(t => { localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, lid.token);
    const page = await ctx.newPage(); letOpFouten(page, fouten); page.setDefaultTimeout(20000);
    const geschreven = []; page.on('request', r => { const p = new URL(r.url()).pathname; if (/agenda\/(toevoegen|antwoord|wis|nodig)/.test(p)) geschreven.push(p); });
    await page.goto(srv.base + '/apps/wereld.html', { waitUntil: 'domcontentloaded' });
    const widget = page.locator('.wd-favorites [data-widget="agenda"]');
    const doen = widget.locator('details', { hasText: 'Wat u hier kunt doen' });
    await doen.locator('summary').click();
    const knop = doen.locator('[data-rtg-handeling^="agenda."]').first(), naam = await knop.getAttribute('data-rtg-handeling');
    assert.match(naam, /^agenda\.\w+$/, 'dezelfde vaste naam als bij Rahul en de Edge');
    await doen.getByRole('button', { name: 'Vraag Rahul hierover' }).click();
    await page.getByText('Wat kan ik doen in Agenda?').first().waitFor();
    await page.locator('.rtg-rahul-plek', { hasText: '· Agenda' }).first().waitFor();

    await page.goto(srv.base + '/apps/wereld.html', { waitUntil: 'domcontentloaded' });
    await doen.locator('summary').click(); await knop.click();
    const kader = page.frameLocator('iframe[src*="agenda.html"]');
    await kader.getByRole('status').filter({ hasText: 'De handeling zelf doet u.' }).waitFor();
    assert.equal(await kader.locator(':focus').getAttribute('id'), naam.split('.')[1], 'de focus staat op de knop zelf');
    assert.equal(new URL(page.url()).pathname, '/apps/wereld.html', 'de app opent in het vlak van de widget');
    /* Vanuit de leden-app zelf: op de werktafel als blad, anders als eigen scherm. */
    await page.goto(srv.base + '/apps/app.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.RTGRahulBrengen && window.RTGCommand);
    await page.evaluate(async () => { const j = await (await fetch('/shared/handelingindex.json')).json(); window.RTGRahulBrengen.handeling(window, window.RTGRahulBrengen.opNaam(j, 'pay.gZet')); });
    await page.waitForFunction(() => [document, ...[...document.querySelectorAll('iframe')].map(f => { try { return f.contentDocument; } catch (e) { return null; } })]
      .some(x => x && x.activeElement && x.activeElement.id === 'gZet'));
    assert.deepEqual(geschreven, []); assert.deepEqual(fouten, []);
  } finally { await browser.close(); stop(srv.child); }
});
