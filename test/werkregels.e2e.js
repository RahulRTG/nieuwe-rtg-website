'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stopHard, laadPlaywright, browserOpties, letOpFouten, edgeActies } = require('./helper');
test('beheerder vergelijkt en bevestigt een regel vanuit de echte werkapp', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-regelscherm-'));
  let srv, browser;
  try {
    srv = await startServer({ env: { RTG_DATA_DIR: tmp, SMTP_URL: '' } });
    const api = async (pad, body) => {
      const r = await fetch(srv.base + '/api/bedrijf' + pad, { method: 'POST',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      assert.equal(r.status, 200); return r.json();
    };
    const w = await api('/werkruimte/maak', { naam: 'Schermproef', land: 'NL' });
    const beheer = { werkruimte: w.werkruimte, beheerToken: w.beheerToken };
    const l = await api('/lid/aanmeld', { werkruimte: w.werkruimte, naam: 'Regelbeheerder' });
    await api('/lid/besluit', { ...beheer, lidId: l.lidId, akkoord: true });
    await api('/lid/rollen', { ...beheer, lidId: l.lidId, rollen: ['directie'] });
    const pw = laadPlaywright(); assert.ok(pw, 'een werkende browser is vereist');
    browser = await pw.chromium.launch(browserOpties(pw));
    const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
    const fouten = []; letOpFouten(page, fouten);
    await page.addInitScript(() => localStorage.setItem('rtg_cookieinfo_v1', '1'));
    await page.goto(srv.base + '/apps/werk.html', { waitUntil: 'domcontentloaded' });
    await page.fill('#iWerkruimte', w.werkruimte); await page.fill('#iToken', l.lidToken);
    await page.click('#inlogGa'); await page.waitForSelector('#inhoud:not([hidden])');
    await page.waitForSelector('body[data-rtg-edge-2-rendered="true"]');
    await edgeActies(page);
    await page.click('.rtg-edge-2-context:not([hidden]) [data-wk="settings"]');
    await page.click('[data-rtg-adaptive-close]');
    await page.click('[data-regels-open]');
    await page.waitForSelector('[data-regels-form]');
    await page.selectOption('#wkRegels [name="eist"]', ['geld.goedkeuren']);
    await page.click('[data-regels-form] button[type="submit"]');
    await page.waitForSelector('[data-regels-plan]');
    assert.match(await page.locator('[data-regels-uit]').textContent(), /500.01 EUR.*geld.goedkeuren/);
    assert.equal((await api('/regels', beheer)).regels.length, 0);
    await page.fill('#wkRegels [name="boven"]', '600');
    assert.equal(await page.locator('[data-regels-plan]').count(), 0, 'gewijzigd formulier verwerpt eerdere vergelijking');
    await page.click('[data-regels-form] button[type="submit"]');
    await page.click('[data-regels-plan]');
    await page.waitForSelector('[data-regels-doe]');
    assert.match(await page.locator('[data-regels-uit]').textContent(), /boven 600 EUR/);
    if (process.env.RTG_TEST_SCREENSHOT) await page.locator('#wkRegels').screenshot({ path: process.env.RTG_TEST_SCREENSHOT });
    assert.equal((await api('/regels', beheer)).regels.length, 0);
    await page.click('[data-regels-doe]');
    await page.waitForFunction(() => /Regel opgeslagen\. Actiebon:/.test(document.querySelector('[data-regels-uit]').textContent));
    const regels = (await api('/regels', beheer)).regels;
    assert.equal(regels.length, 1); assert.equal(regels[0].bovenCenten, 60000);
    assert.deepEqual(regels[0].eist, ['geld.goedkeuren']);
    // Een tweede beheerwijziging na het getoonde plan mag niet worden overschreven.
    await page.click('[data-regels-open]');
    await page.selectOption('#wkRegels [name="regelId"]', regels[0].id);
    await page.fill('#wkRegels [name="boven"]', '700');
    await page.click('[data-regels-form] button[type="submit"]');
    await page.click('[data-regels-plan]');
    await page.waitForSelector('[data-regels-doe]');
    await api('/regel/zet', { ...beheer, regelId: regels[0].id, soort: 'contract', boven: 650, eist: ['recht'] });
    await page.click('[data-regels-doe]');
    await page.waitForFunction(() => /De regels zijn gewijzigd/.test(document.querySelector('[data-regels-status]').textContent));
    const na = (await api('/regels', beheer)).regels;
    assert.equal(na.length, 1); assert.equal(na[0].bovenCenten, 65000);
    assert.deepEqual(na[0].eist, ['recht']);
    await page.click('[data-regels-open]');
    await page.selectOption('#wkRegels [name="regelId"]', regels[0].id);
    await page.selectOption('#wkRegels [name="herstelIndex"]', '0');
    assert.equal(await page.inputValue('#wkRegels [name="boven"]'), '600');
    assert.equal(await page.locator('#wkRegels [name="boven"]').isDisabled(), true);
    await page.click('[data-regels-form] button[type="submit"]');
    await page.click('[data-regels-plan]');
    await page.waitForSelector('[data-regels-doe]');
    assert.match(await page.locator('[data-regels-uit]').textContent(), /Herstel uit historieversie 1/);
    assert.equal((await api('/regels', beheer)).regels[0].bovenCenten, 65000);
    await page.click('[data-regels-doe]');
    await page.waitForFunction(() => /Regel opgeslagen/.test(document.querySelector('[data-regels-uit]').textContent));
    const herstel = (await api('/regels', beheer)).regels[0];
    assert.equal(herstel.id, regels[0].id); assert.equal(herstel.bovenCenten, 60000);
    assert.deepEqual(herstel.eist, ['geld.goedkeuren']);
    assert.equal(herstel.historie.length, 2);
    assert.equal(herstel.historie[1].was.bovenCenten, 65000);
    // Houd een echt simulatieantwoord tegen tijdens uitloggen en opnieuw
    // aanmelden met dezelfde credentials (A-B-A, niet slechts ander token).
    await page.click('[data-regels-open]');
    await page.selectOption('#wkRegels [name="eist"]', ['geld.goedkeuren']);
    let vrijgeven, ontvangen;
    const wacht = new Promise(resolve => { vrijgeven = resolve; });
    const onderweg = new Promise(resolve => { ontvangen = resolve; });
    await page.route('**/api/bedrijf/regels/simulatie', async route => {
      const antwoord = await route.fetch(); ontvangen();
      await wacht; await route.fulfill({ response: antwoord });
    }, { times: 1 });
    await page.click('[data-regels-form] button[type="submit"]');
    await onderweg;
    await page.evaluate(() => {
      const s = window.RTGWerk.sessie(); window.RTGWerk.wis(); window.RTGWerk.bewaar(s);
    });
    assert.equal(await page.locator('[data-regels-form]').count(), 0, 'sessiewissel wist oude invoer direct');
    const laat = page.waitForResponse('**/api/bedrijf/regels/simulatie');
    vrijgeven(); await (await laat).finished();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.equal(await page.locator('[data-regels-plan]').count(), 0, 'oud antwoord kan geen nieuw bevestigingspad openen');
    assert.equal(await page.locator('[data-regels-inhoud]').textContent(), '');
    await page.click('[data-regels-open]');
    await page.waitForSelector('[data-regels-form]');
    assert.deepEqual(fouten, []);
  } finally {
    if (browser) await browser.close();
    if (srv) await stopHard(srv.child);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
