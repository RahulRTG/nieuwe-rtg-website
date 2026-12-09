'use strict';
/* Echte HTTP-antwoorden mogen na ingetrokken rechten of een sessiewissel geen
 * klantgegevens, concepten of opslagmeldingen van de vorige medewerker tonen.
 * De vertraagde antwoorden zijn afkomstig van de echte server, geen API-mocks.
 */
const test = require('node:test'), assert = require('node:assert/strict');
const crypto = require('node:crypto'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stopHard, laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper');
const pw = laadPlaywright();

for (const scenario of ['ingetrokken rechten', 'andere sessie in dezelfde werkruimte', 'sessiewissel tijdens vernieuwen na opslaan',
  'aansluiten tijdens aanmelden', 'aansluiten tijdens toegangscontrole']) {
  test('dagelijkse werktafel wist oude gegevens bij ' + scenario, { skip: geenBrowser(pw), timeout: 60000 }, async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-praktijk-sessie-'));
    let srv, browser, los;
    try {
      srv = await startServer({ env: { RTG_DATA_DIR: tmp, SMTP_URL: '', RTG_AI_UIT: '1' } });
      const api = async (pad, body) => {
        const r = await fetch(srv.base + '/api/bedrijf' + pad, { method: 'POST',
          headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const d = await r.json(); assert.equal(r.status, 200, JSON.stringify(d)); return d;
      };
      const w = await api('/werkruimte/maak', { naam: 'Sessietoets', idem: crypto.randomUUID() });
      const beheer = { werkruimte: w.werkruimte, beheerToken: w.beheerToken };
      const maakLid = async (naam, rollen) => {
        const l = await api('/lid/aanmeld', { werkruimte: w.werkruimte, naam });
        await api('/lid/besluit', { ...beheer, lidId: l.lidId, akkoord: true });
        await api('/lid/rollen', { ...beheer, lidId: l.lidId, rollen });
        return { id: l.lidId, sessie: { werkruimte: w.werkruimte, lidToken: l.lidToken } };
      };
      const a = await maakLid('Ada', ['directie']), b = await maakLid('Bram', ['projectleider']);
      const doe = (pad, body) => api('/praktijk/' + pad, { ...beheer, idem: crypto.randomUUID(), ...body });
      await doe('inrichten', { profiel: 'winkel', land: 'NL', valuta: 'EUR', tijdzone: 'Europe/Amsterdam', versie: 0 });
      const aanbod = await doe('aanbod', { naam: 'Taart', soort: 'product', prijswijze: 'vast', bedragMinor: 4200, locatie: 'Utrecht' });
      await doe('vraag', { aanbodId: aanbod.aanbodId, klant: 'Privé klant Ada', vraag: 'Vertrouwelijke opdracht Ada' });
      browser = await pw.chromium.launch(browserOpties(pw));
      const context = await browser.newContext({ viewport: { width: 390, height: 900 }, serviceWorkers: 'block' });
      await context.addInitScript(s => {
        localStorage.setItem('rtg_werk_sessie', JSON.stringify(s)); localStorage.setItem('rtg_lang', 'nl');
      }, a.sessie);
      const page = await context.newPage(), fouten = []; letOpFouten(page, fouten);
      /* Deze werktafel meet na load de serverbevestigde praktijkkaart; de extra
         wacht is bewust zolang de kaart anders soms nog niet in de DOM staat. */
      await page.goto(srv.base + '/apps/werk.html', { waitUntil: 'load' });
      const paneel = page.locator('#praktijk');
      await paneel.getByText('Privé klant Ada', { exact: false }).waitFor();
      await paneel.locator('[data-pr-open="aanbod"] > summary').click();
      await paneel.getByLabel('Wat biedt u aan?').fill('Vertrouwelijk concept Ada');
      if (scenario.startsWith('aansluiten')) {
        await page.evaluate(() => { window.RTGWerk.wis(); window.RTGWerk.poort(); });
        const aansluiten = page.locator('#inlog details').filter({ has: page.getByText('Aansluiten bij uw organisatie', { exact: true }) });
        await aansluiten.locator('summary').click();
        await aansluiten.getByLabel('Werkruimtecode van uw organisatie').fill(w.werkruimte);
        await aansluiten.getByLabel('Uw naam').fill('Clara');
        const controle = scenario.endsWith('toegangscontrole');
        if (controle) {
          const antwoord = page.waitForResponse(r => r.url().endsWith('/lid/aanmeld'));
          await aansluiten.getByRole('button', { name: 'Toegang aanvragen', exact: true }).click();
          const lid = await (await antwoord).json();
          await api('/lid/besluit', { ...beheer, lidId: lid.lidId, akkoord: true });
          await api('/lid/rollen', { ...beheer, lidId: lid.lidId, rollen: ['directie'] });
        }
        let ontvangen;
        const klaar = new Promise(r => { ontvangen = r; }), hervat = new Promise(r => { los = r; });
        const pad = controle ? '/praktijk/beeld' : '/lid/aanmeld';
        await page.route('**/api/bedrijf' + pad, async route => {
          const response = await route.fetch(); assert.equal(response.status(), 200);
          ontvangen(); await hervat; await route.fulfill({ response });
        });
        await aansluiten.getByRole('button', { name: controle ? 'Controleer mijn toegang' : 'Toegang aanvragen', exact: true }).click();
        await klaar;
        await page.evaluate(s => { window.RTGWerk.bewaar(s); window.RTGWerk.poort(); }, b.sessie);
        const terug = page.waitForResponse(r => r.url().endsWith(pad));
        los(); await terug;
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        assert.equal(await page.evaluate(() => window.RTGWerk.sessie().lidToken), b.sessie.lidToken,
          'de oude toegangscontrole mag de nieuwe medewerker niet vervangen');
        assert.equal(await aansluiten.getByLabel('Uw naam').inputValue(), '', 'oude aanvraaggegevens zijn gewist');
        assert.equal(await aansluiten.locator('button').textContent(), 'Toegang aanvragen', 'geen oude toegangsknop');
        assert.equal(await aansluiten.locator('[role=status]').textContent(), '', 'geen oude aanvraagmelding');
      } else if (scenario === 'ingetrokken rechten') {
        await api('/lid/rollen', { ...beheer, lidId: a.id, rollen: ['projectleider'] });
        await page.evaluate(() => window.RTGPraktijk.laad());
        assert.doesNotMatch(await paneel.textContent(), /Privé klant Ada|Vertrouwelijke opdracht Ada/,
          'de echte 403 wist eerder toegestane gegevens');
        assert.equal(await paneel.locator('form').count(), 0, 'oude invoer kan niet meer worden verstuurd');
        assert.match(await paneel.textContent(), /rechten/);
        await api('/lid/rollen', { ...beheer, lidId: a.id, rollen: ['directie'] });
        await page.evaluate(() => window.RTGPraktijk.laad());
        assert.equal(await paneel.getByLabel('Wat biedt u aan?').inputValue(), '', 'herstel herleeft geen ingetrokken concept');
      } else {
        let ontvangen;
        const klaar = new Promise(r => { ontvangen = r; }), hervat = new Promise(r => { los = r; });
        await page.route('**/api/bedrijf/praktijk/beeld', async route => {
          if (route.request().postDataJSON().lidToken !== a.sessie.lidToken) return route.continue();
          const response = await route.fetch(); assert.equal(response.status(), 200);
          ontvangen(); await hervat; await route.fulfill({ response });
        });
        const naOpslaan = scenario === 'sessiewissel tijdens vernieuwen na opslaan';
        if (naOpslaan) await page.evaluate(() => document.querySelector('form[data-pr="inrichten"]').requestSubmit());
        else await page.evaluate(() => { window.oudeWerkvraag = window.RTGPraktijk.laad(); });
        await klaar;
        await page.evaluate(s => { window.RTGWerk.bewaar(s); window.RTGWerk.poort(); }, b.sessie);
        assert.doesNotMatch(await paneel.textContent(), /Privé klant Ada|Vertrouwelijke opdracht Ada/,
          'sessiewissel wist direct, ook als het werkruimte-id gelijk blijft');
        await page.evaluate(() => window.RTGPraktijk.laad());
        const terug = page.waitForResponse(r => r.url().endsWith('/praktijk/beeld') && r.request().postDataJSON().lidToken === a.sessie.lidToken);
        los(); await terug;
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        if (!naOpslaan) await page.evaluate(() => window.oudeWerkvraag);
        assert.doesNotMatch(await paneel.textContent(), /Privé klant Ada|Vertrouwelijke opdracht Ada/,
          'het vertraagde echte antwoord van Ada wordt niet op Brams scherm getoond');
        assert.equal(await paneel.locator('form').count(), 0);
        assert.equal(await page.evaluate(() => window.RTGWerk.sessie().lidToken), b.sessie.lidToken);
        if (naOpslaan) {
          assert.notEqual(await page.locator('#melding').textContent(), 'Bewaard.', 'geen succesmelding van de vorige sessie');
          const d = await doe('beeld', {}); assert.equal(d.profiel.versie, 2, 'de oude handeling was al echt opgeslagen');
        }
      }
      assert.deepEqual(fouten, []);
    } finally {
      if (los) los();
      if (browser) await browser.close();
      if (srv) await stopHard(srv.child);
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
}
