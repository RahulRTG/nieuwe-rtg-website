'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { letOpFouten,startServer, laadPlaywright, browserOpties, geenBrowser, edgeActies } = require('./helper');
const pw = laadPlaywright();
test('WorkOS toont contractvoorwaarden, weigert een verouderde bevestiging en registreert de nieuwe',
  { skip: geenBrowser(pw) }, async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-contract-browser-'));
  let child, browser;
  try {
    const s = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: tmp } }); child = s.child;
    const api = async (pad, body) => {
      const r = await fetch(s.base + '/api/bedrijf' + pad, { method: 'POST',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      return { status: r.status, body: await r.json() };
    };
    const w = (await api('/werkruimte/maak', { naam: 'Contractproef', land: 'NL' })).body;
    const l = (await api('/lid/aanmeld', { werkruimte: w.werkruimte, naam: 'Jurist' })).body;
    const beheer = { werkruimte: w.werkruimte, beheerToken: w.beheerToken };
    await api('/lid/besluit', { ...beheer, lidId: l.lidId, akkoord: true });
    await api('/lid/rollen', { ...beheer, lidId: l.lidId, rollen: ['directie'] });
    const auth = { werkruimte: w.werkruimte, lidToken: l.lidToken };
    const invoer = { ...auth, titel: 'Onderhoudsafspraak', wederpartij: 'Werkplaats', soort: 'arbeid',
      verplichtingen: ['Maandelijks onderhoud'] };
    browser = await pw.chromium.launch(browserOpties(pw));
    const page = await browser.newPage();
    const fouten = []; letOpFouten(page, fouten);
    await page.addInitScript(auth => {
      localStorage.setItem('rtg_werk_sessie', JSON.stringify(auth));
      localStorage.setItem('rtg_cookieinfo_v1', '1');
    }, auth);
    await page.goto(s.base + '/apps/werk.html');
    await page.waitForSelector('#inhoud:not([hidden])');
    await page.waitForSelector('body[data-rtg-edge-2-rendered="true"]');
    await edgeActies(page);
    await page.click('[data-wk="projecten"]');
    await page.click('[data-rtg-adaptive-close]');
    await page.selectOption('#mKeuze', 'recht');
    await page.fill('#a_h0_titel', invoer.titel);
    await page.fill('#a_h0_wederpartij', invoer.wederpartij);
    await page.selectOption('#a_h0_soort', 'arbeid');
    await page.selectOption('#a_h0_medewerkerId', l.lidId);
    const gemaakt = page.waitForResponse(r => r.url().endsWith('/contract/zet'));
    await page.click('#mActie [data-doe="0"]');
    const maak = await gemaakt;
    assert.equal(maak.status(), 200);
    const c = (await maak.json()).contract;
    assert.equal(c.medewerkerId, l.lidId);
    assert.equal((await api('/contract/zet', { ...invoer, contractId: c.id })).status, 200);
    async function vul() {
      await page.selectOption('#a_h1_contractId', c.id);
      await page.fill('#a_h1_naam', 'Jurist');
    }
    await vul();
    // Tijdens de echte bevestigingsdialoog verandert de bron via de echte API.
    const dialoog = page.waitForEvent('dialog');
    const klik = page.click('#mActie [data-doe="1"]');
    const d = await dialoog;
    assert.match(d.message(), /Maandelijks onderhoud/);
    assert.equal((await api('/contract/zet', { ...invoer, contractId: c.id,
      verplichtingen: ['Eenmalig onderhoud'] })).status, 200);
    const geweigerd = page.waitForResponse(r => r.url().endsWith('/contract/teken'));
    await d.accept(); await klik;
    assert.equal((await geweigerd).status(), 409);
    await page.waitForFunction(() => /voorwaarden zijn gewijzigd/.test(document.querySelector('#melding').textContent));
    await vul();
    const nieuw = page.waitForEvent('dialog');
    const klik2 = page.click('#mActie [data-doe="1"]');
    const d2 = await nieuw;
    assert.match(d2.message(), /Eenmalig onderhoud/);
    const geslaagd = page.waitForResponse(r => r.url().endsWith('/contract/teken'));
    await d2.accept(); await klik2;
    const r = await geslaagd;
    assert.equal(r.status(), 200);
    const uit = await r.json();
    assert.equal(uit.contract.handtekeningen.length, 1);
    assert.deepEqual(uit.contract.verplichtingen, ['Eenmalig onderhoud']);
    await edgeActies(page);
    await page.click('[data-wk="people"]');
    await page.click('[data-rtg-adaptive-close]');
    await page.waitForFunction(() => /1 arbeidscontract\(en\) gekoppeld/.test(document.querySelector('#wkOnboarding').textContent));
    assert.match(await page.textContent('#wkOnboarding'), /0 geregistreerd actief/);
    assert.ok(!(await page.textContent('#wkOnboarding')).includes('Eenmalig onderhoud'));
    assert.equal((await api('/contract/teken', { ...auth, contractId: c.id, partij: 'wederpartij',
      naam: 'Medewerker', voorwaardenVersie: uit.contract.handtekeningen[0].voorwaardenVersie })).status, 200);
    await edgeActies(page);
    await page.click('[data-wk="people"]');
    await page.click('[data-rtg-adaptive-close]');
    await page.waitForFunction(() => /1 geregistreerd actief/.test(document.querySelector('#wkOnboarding').textContent));
    await api('/lid/rollen', { ...beheer, lidId: l.lidId, rollen: ['jurist'] });
    await edgeActies(page);
    const geweigerdeInzage = page.waitForResponse(r => r.url().endsWith('/indienst'));
    await page.click('[data-wk="people"]');
    await page.click('[data-rtg-adaptive-close]');
    assert.equal((await geweigerdeInzage).status(), 403);
    assert.equal(await page.textContent('#wkOnboarding'), '');
    assert.equal(await page.textContent('#wkPerson'), '');
    assert.deepEqual(fouten, []);
  } finally {
    if (browser) await browser.close();
    if (child) child.kill('SIGKILL');
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
