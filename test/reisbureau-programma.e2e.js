/* Werkelijke browser + HTTP + SQLite. Aanbieders/aanbod en leveringsbewijzen
   zijn lokale fixtures, geen operationele of externe marktkwalificatie. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stop, laadPlaywright, browserOpties, letOpFouten } = require('./helper');
const { maakReisketenFixture, goed } = require('./lib/reisketen-fixture');

test('jubileum via werktafel: zeven bijdragen, offerte, levering, evaluatie en veilig hergebruik', async t => {
  const pw = laadPlaywright({ eigenDriver: false }); assert.ok(pw && pw.chromium);
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-programma-'));
  const srv = await startServer({ env: { RTG_DATA_DIR: map, SMTP_URL: '', OFFICE_CODE: 'RTG-OFFICE' } });
  let browser;
  try {
    const x = await maakReisketenFixture(srv.base, { datamap: map, betaaldeReizigers: ['81', '82'] });
    const publicatie = goed(await x.api('/api/supplier/service', { action: 'add', name: 'Lokale ontmoeting en leren',
      price: 35, duurMin: 60, desc: 'Alleen lokale kwalificatieproef' }, x.fiets.token), 'aanbieder publiceert in eigen bestaande administratie');
    const dienst = publicatie.services.find(s => s.name === 'Lokale ontmoeting en leren');
    assert.ok(dienst);
    const start = titel => x.api('/api/reisbureau/keten/start', { titel, bestemming: 'Proefbestemming', idem: 'start-' + titel }, x.reiziger.token);
    let reis;
    browser = await pw.chromium.launch(browserOpties(pw)); t.diagnostic('Chromium ' + browser.version());
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block' });
    await ctx.addInitScript(({ lid, kantoor }) => {
      localStorage.setItem('rtg_member_token', lid); localStorage.setItem('rtg_office_token', kantoor);
      localStorage.setItem('rtg_cookieinfo_v1', '1'); localStorage.setItem('rtg_lang', 'nl');
    }, { lid: x.reiziger.token, kantoor: x.office });
    const page = await ctx.newPage(), fouten = letOpFouten(page, []); page.setDefaultTimeout(20000);
    await page.goto(srv.base + '/apps/reisbureau.html', { waitUntil: 'domcontentloaded' });
    const mijnContracten = page.getByRole('region', { name: 'Mijn reiscontracten', exact: true });
    await mijnContracten.getByLabel('Wat wilt u voor uw reis laten samenstellen?').fill('Zonder gedeelde briefing');
    await mijnContracten.getByLabel('Bestemming of gebied', { exact: true }).fill('Proefbestemming');
    await mijnContracten.getByText('Maak uw reiswens persoonlijk (optioneel)', { exact: true }).click();
    await mijnContracten.getByLabel('Gewenst totaalbudget (eurocenten, optioneel)', { exact: true }).fill('65000');
    let ontvangst = page.waitForResponse(r => r.url().endsWith('/api/reisbureau/keten/start') && r.request().method() === 'POST');
    await mijnContracten.getByRole('button', { name: 'Stuur mijn reiswens', exact: true }).click();
    assert.equal(Object.hasOwn((await (await ontvangst).json()).reis, 'briefing'), false, 'zonder delen wordt ingevulde briefing niet verstuurd');
    await mijnContracten.getByRole('heading', { name: 'Zonder gedeelde briefing', exact: true }).waitFor();
    await mijnContracten.getByLabel('Wat wilt u voor uw reis laten samenstellen?').fill('Jubileumproef');
    await mijnContracten.getByLabel('Bestemming of gebied', { exact: true }).fill('Proefbestemming');
    await mijnContracten.getByLabel('Aantal reizigers', { exact: true }).fill('2');
    await mijnContracten.getByLabel('Aantal reisdagen', { exact: true }).fill('3');
    await mijnContracten.getByLabel('Gewenst totaalbudget (eurocenten, optioneel)', { exact: true }).fill('65000');
    await mijnContracten.getByLabel('leren', { exact: true }).check();
    await mijnContracten.getByLabel('local', { exact: true }).check();
    await mijnContracten.getByLabel('wijnhuis', { exact: true }).check();
    await mijnContracten.getByLabel('Deel deze keuzes en dit budget met mijn gekozen reisverkoper.', { exact: true }).check();
    ontvangst = page.waitForResponse(r => r.url().endsWith('/api/reisbureau/keten/start') && r.request().method() === 'POST');
    await mijnContracten.getByRole('button', { name: 'Stuur mijn reiswens', exact: true }).click();
    reis = (await (await ontvangst).json()).reis;
    assert.equal(reis.briefing.budgetCenten, 65000);
    await mijnContracten.getByRole('heading', { name: 'Jubileumproef', exact: true }).waitFor();
    await page.goto(srv.base + '/apps/kantoren.html?kamer=reisbureau', { waitUntil: 'domcontentloaded' });
    const tafel = page.locator('#kReisContracten');
    const vak = tafel.locator('section[data-reisref="' + reis.ref + '"]');
    await vak.getByText('Persoonlijke reisbriefing', { exact: true }).waitFor();
    await vak.getByRole('button', { name: 'Offerte opstellen', exact: true }).click();
    let form = vak.locator('form');
    await form.getByLabel('Programma met persoonlijke planning en kostenraming').check();
    await form.getByRole('button', { name: 'Structuur gebruiken', exact: true }).click();
    assert.equal(await form.locator('[data-onderdeel]').count(), 1, 'geen stilzwijgende vervanging');
    await form.getByLabel('Vervang mijn huidige onderdelen').check();
    await form.getByRole('button', { name: 'Structuur gebruiken', exact: true }).click();
    assert.equal(await form.locator('[data-onderdeel]').count(), 7);
    await form.locator('[name="voorbereidingMinuten"]').fill('90');
    await form.locator('[name="uurkostenCenten"]').fill('4000');
    await form.locator('[name="overigeCenten"]').fill('500');
    await form.locator('[name="contractpartij"]').fill('Fictieve verkoper');
    await form.locator('[name="factureert"]').fill('Fictieve verkoper');
    await form.locator('[name="aansprakelijk"]').fill('Alleen lokale kwalificatieproef.');
    await form.locator('[name="voorwaarden"]').fill('Persoonlijke jubileumproef; tijden lokaal, reisdata en voorwaarden uitsluitend testdata, geen echte reservering.');
    await form.locator('[name="geldigTot"]').fill(new Date(Date.now() + 86400000).toISOString().slice(0, 16));
    const aanbieders = [x.hotel, x.fiets, x.fiets, x.fiets, x.transfer, x.fiets, x.fiets];
    const aanbod = goed(await x.api('/api/office/reisbureau/keten', {}, x.office), 'bronaanbod').aanbod;
    assert.equal(aanbod.beschikbaar, true, JSON.stringify(aanbod));
    const bronIndex = aanbod.aanbiedingen.findIndex(b => b.supplierCode === x.hotel.code);
    assert.ok(bronIndex >= 0, 'bestaand hotel uit echte Commerce-projectie');
    for (let i = 0; i < 7; i++) {
      const rij = form.locator('[data-onderdeel]').nth(i);
      await rij.locator('[name="supplierCode"]').fill(aanbieders[i].code);
      await rij.locator('[name="productRef"]').fill('TEST-PROGRAMMA-' + i);
      await rij.locator('[name="centen"]').fill('10000');
      await rij.locator('[name="verschuldigdCenten"]').fill('8000');
    }
    const bronrij = form.locator('[data-onderdeel]').first();
    await bronrij.getByLabel('Zoek in aanbod, aanbieder of broncode', { exact: true }).fill('bestaat-niet-als-bron');
    assert.equal(await bronrij.getByLabel('Bestaand aanbod bij RTG').locator('option').count(), 1);
    await bronrij.getByLabel('Zoek in aanbod, aanbieder of broncode', { exact: true }).fill(x.hotel.code);
    assert.ok(await bronrij.getByLabel('Bestaand aanbod bij RTG').locator('option[value="' + bronIndex + '"]').count());
    await bronrij.getByLabel('Filter op brontype').selectOption(aanbod.aanbiedingen[bronIndex].type);
    await bronrij.getByLabel('Bestaand aanbod bij RTG').selectOption(String(bronIndex));
    await bronrij.getByRole('button', { name: 'Bron koppelen aan dit onderdeel', exact: true }).click();
    assert.equal(await bronrij.locator('[name="productRef"]').inputValue(), aanbod.aanbiedingen[bronIndex].id);
    assert.equal(await bronrij.locator('[name="centen"]').inputValue(), '10000', 'geen indicatie als verkoopprijs');
    const localIndex = aanbod.aanbiedingen.findIndex(b => b.id === 'dienst:' + x.fiets.code + ':' + dienst.id);
    assert.ok(localIndex >= 0, 'zelf gepubliceerd aanbod komt zonder herinvoer in de reisketen');
    const localrij = form.locator('[data-onderdeel]').nth(6);
    await localrij.getByLabel('Bestaand aanbod bij RTG').selectOption(String(localIndex));
    await localrij.getByRole('button', { name: 'Bron koppelen aan dit onderdeel', exact: true }).click();
    // Concept survives a real source refresh, including all moment fields.
    await tafel.getByRole('button', { name: 'Reiscontracten vernieuwen', exact: true }).click();
    await form.getByLabel('Ik heb de actuele bron vergeleken').check();
    assert.equal(await form.locator('[name="tijd"]').nth(6).inputValue(), '21:00');
    await form.getByRole('button', { name: 'Offerte ter beoordeling aanbieden', exact: true }).click();
    await vak.getByRole('heading', { name: 'Waarde voor uw bedrijf', exact: true }).waitFor();
    reis = goed(await x.api('/api/office/reisbureau/keten', { ref: reis.ref }, x.office), 'verkoper leest').reizen[0];
    assert.equal(reis.offerte.programma.momenten.length, 7);
    assert.equal(reis.offerte.onderdelen[0].catalogus.id, aanbod.aanbiedingen[bronIndex].id);
    const herkend = await page.evaluate(r => {
      const body = { ...r.offerte, geldigTot: r.offerte.geldigTot, pending: { idem: 'antwoordverlies-proef' } };
      body.onderdelen = r.offerte.onderdelen.map(p => ({ id: p.id, wat: p.wat, supplierCode: p.supplierCode,
        productRef: p.productRef, soort: p.soort, centen: String(p.centen), verschuldigdCenten: String(p.verschuldigdCenten),
        ...(p.catalogus ? { catalogus: p.catalogus } : {}) }));
      const gelijk = window.RTGReisketenOfferte.ontvangen(r, body);
      delete body.onderdelen[0].catalogus;
      return { gelijk, losgekoppeld: window.RTGReisketenOfferte.ontvangen(r, body) };
    }, reis);
    assert.deepEqual(herkend, { gelijk: true, losgekoppeld: false }, 'bronherkenning vergelijkt programma en koppeling, ook bij handmatig loskoppelen');
    assert.equal(reis.economie.geraamdeBijdrageCenten, 7500);
    await vak.getByText('Offerte boven budgetwens:', { exact: false }).waitFor();
    await vak.getByText('Nog niet opgenomen als programmarol: wijnhuis.', { exact: true }).waitFor();
    if (process.env.RTG_PROGRAMMA_SCREENSHOT) await vak.screenshot({ path: process.env.RTG_PROGRAMMA_SCREENSHOT });
    const klant = goed(await x.api('/api/reisbureau/keten', { ref: reis.ref }, x.reiziger.token), 'klant leest').reizen[0];
    assert.equal(klant.offerte.programma.kosten, undefined);
    reis = goed(await x.api('/api/reisbureau/keten/akkoord', { ref: reis.ref, versie: reis.versie, offerteHash: klant.offerte.hash, idem: 'jubileum-akkoord' }, x.reiziger.token), 'akkoord').reis;
    const delen = klant.offerte.onderdelen;
    for (const besluit of ['accepteer', 'lever']) {
      for (let i = 0; i < delen.length; i++) {
        reis = goed(await x.api('/api/supplier/reisbureau/opdracht/besluit', { ref: reis.ref, versie: reis.versie,
          onderdeel: delen[i].id, besluit, bewijsRef: 'UITSLUITEND-LOKALE-PROEF', idem: besluit + '-jubileum-' + i }, aanbieders[i].token), besluit).reis;
      }
      if (besluit === 'accepteer') reis = goed(await x.api('/api/reisbureau/keten/betaal', { ref: reis.ref, versie: reis.versie, idem: 'jubileum-betaling' }, x.reiziger.token), 'betaling').reis;
    }
    assert.equal((await x.api('/api/office/reisbureau/keten/programma/evaluatie', {}, x.gedeeld)).status, 403);
    const feedbackBody = { ref: reis.ref, versie: reis.versie, offerteHash: klant.offerte.hash, score: 4, les: 'meer-tijd', delenMetVerkoper: true, idem: 'feedback-proef' };
    assert.equal((await x.api('/api/reisbureau/keten/programma/feedback', feedbackBody, x.anderLid.token)).status, 404);
    const klantpagina = await ctx.newPage(); const klantfouten = letOpFouten(klantpagina, []);
    await klantpagina.goto(srv.base + '/apps/reisbureau.html', { waitUntil: 'domcontentloaded' });
    const klantvak = klantpagina.locator('[data-reiscontract="' + reis.ref + '"]');
    await klantvak.getByLabel('Uw ervaring (1 laag, 5 hoog)').selectOption('4');
    await klantvak.getByLabel('Wat neemt uw verkoper mee?').selectOption('meer-tijd');
    await klantvak.getByRole('button', { name: 'Feedback delen', exact: true }).click();
    await klantvak.getByText('Kies uw score, verbeterkeuze en toestemming.', { exact: true }).waitFor();
    await klantvak.getByLabel('Deel deze feedback met mijn verkoper.').check();
    await klantvak.getByRole('button', { name: 'Feedback delen', exact: true }).click();
    await klantvak.getByText('Uw gedeelde ervaring: 4/5', { exact: false }).waitFor();
    assert.deepEqual(klantfouten, []); await klantpagina.close();
    reis = goed(await x.api('/api/reisbureau/keten', { ref: reis.ref }, x.reiziger.token), 'feedback lezen').reizen[0];
    assert.equal((await x.api('/api/supplier/reisbureau/keten/programma/evaluatie', { ref: reis.ref, versie: reis.versie, idem: 'vreemde-evaluatie', minuten: 60, les: 'behouden' }, x.bureau.token)).status, 404);
    await tafel.getByRole('button', { name: 'Reiscontracten vernieuwen', exact: true }).click();
    await vak.getByLabel('Werkelijke voorbereidingsminuten').fill('60');
    await vak.getByLabel('Verbeterkeuze voor een volgend programma').selectOption('meer-tijd');
    await vak.getByRole('button', { name: 'Evaluatie vastleggen en structuur vrijgeven voor hergebruik', exact: true }).click();
    await vak.getByText('Verbeterkeuze: meer-tijd.', { exact: false }).waitFor();
    await vak.getByText('Reizigersfeedback: 4/5', { exact: false }).waitFor();
    const overzicht = goed(await x.api('/api/office/reisbureau/keten', {}, x.office), 'bedrijfsoverzicht').bedrijfsoverzicht;
    assert.equal(overzicht.voorbereiding.vergelekenProgrammas, 1);
    assert.equal(overzicht.voorbereiding.geraamdMinuten, 90);
    assert.equal(overzicht.voorbereiding.gemeldMinuten, 60);
    await tafel.getByText('Uw reisketen in cijfers en opvolging', { exact: true }).click();
    await tafel.getByText('Voorbereiding van 1 geëvalueerde programma(s)', { exact: false }).waitFor();
    if (process.env.RTG_BEDRIJFSBEELD_SCREENSHOT) await tafel.locator('[data-reis-bedrijfsbeeld]').screenshot({ path: process.env.RTG_BEDRIJFSBEELD_SCREENSHOT });
    await vak.getByRole('button', { name: 'Controleer afrekening in grootboek', exact: true }).click();
    await vak.getByText('Inning: bevestigd', { exact: false }).waitFor();
    reis = goed(await x.api('/api/reisbureau/keten', { ref: reis.ref }, x.reiziger.token), 'actuele nazorgbron').reizen[0];
    goed(await x.api('/api/reisbureau/keten/nazorg', { ref: reis.ref, versie: reis.versie,
      offerteHash: klant.offerte.hash, soort: 'annulering', onderdelen: [delen[0].id],
      toelichting: 'Graag de mogelijkheden beoordelen, geen echte annulering.', idem: 'jubileum-nazorg' }, x.reiziger.token), 'annuleringsvraag');
    await tafel.getByRole('button', { name: 'Reiscontracten vernieuwen', exact: true }).click();
    const antwoordform = vak.locator('form[data-nazorg-antwoord]');
    await antwoordform.getByLabel('Voeg een annuleringsscenario toe, zonder uitvoering.').check();
    await antwoordform.getByLabel('voorgesteld terug aan reiziger (centen)', { exact: false }).fill('6000');
    await antwoordform.getByLabel('voorgestelde vermindering leveranciersbedrag (centen)', { exact: false }).fill('5000');
    await antwoordform.getByLabel('Bronreferentie van uw verklaring').fill('UITSLUITEND-LOKALE-SCENARIOPROEF');
    await antwoordform.getByLabel('Antwoord aan de reiziger').fill('Dit voorstel voert niets uit en vereist afzonderlijke beoordeling.');
    await antwoordform.getByRole('button', { name: 'Verstuur antwoord, zonder reis of geld te wijzigen', exact: true }).click();
    await vak.getByText('Annuleringsscenario, niet uitgevoerd.', { exact: false }).waitFor();
    await vak.getByText('Negatief verschil vraagt dekking.', { exact: false }).waitFor();
    await vak.getByRole('button', { name: 'Controleer afrekening in grootboek', exact: true }).click();
    await vak.getByText('Inning: bevestigd', { exact: false }).waitFor();
    const nagezorgd = goed(await x.api('/api/reisbureau/keten', { ref: reis.ref }, x.reiziger.token), 'klantberekening').reizen[0];
    assert.equal(nagezorgd.nazorg[0].antwoord.berekening.terugAanReizigerCenten, 6000);
    assert.equal(JSON.stringify(nagezorgd.nazorg[0].antwoord.berekening).includes('verminderingLeverancier'), false);
    assert.equal(nagezorgd.offerte.hash, klant.offerte.hash);
    if (process.env.RTG_AFREKENING_SCREENSHOT) await vak.locator('[data-reis-afrekening]').screenshot({ path: process.env.RTG_AFREKENING_SCREENSHOT });
    const volgende = goed(await start('Vervolgproef'), 'volgende start').reis;
    await tafel.getByRole('button', { name: 'Reiscontracten vernieuwen', exact: true }).click();
    const nieuw = tafel.locator('section[data-reisref="' + volgende.ref + '"]');
    await nieuw.getByRole('button', { name: 'Offerte opstellen', exact: true }).click(); form = nieuw.locator('form');
    await form.getByLabel('Programma met persoonlijke planning en kostenraming').check();
    await form.getByLabel('Inspiratie of geëvalueerde structuur').selectOption('4');
    await form.getByLabel('Vervang mijn huidige onderdelen').check();
    await form.getByRole('button', { name: 'Structuur gebruiken', exact: true }).click();
    assert.equal(await form.locator('[data-onderdeel]').count(), 7);
    for (const naam of ['supplierCode', 'productRef', 'centen', 'verschuldigdCenten'])
      assert.deepEqual(await form.locator('[name="' + naam + '"]').evaluateAll(es => es.map(e => e.value)), Array(7).fill(''));
    assert.equal(await form.locator('[name="voorwaarden"]').inputValue(), '');
    assert.deepEqual(await form.evaluate(f => f._concept().programma.hergebruikVan), { ref: reis.ref, offerteHash: klant.offerte.hash });
    goed(await x.api('/api/supplier/service', { action: 'remove', id: dienst.id }, x.fiets.token), 'aanbieder trekt eigen aanbod in');
    const naIntrekken = goed(await x.api('/api/office/reisbureau/keten', {}, x.office), 'actueel aanbod na intrekken');
    assert.equal(naIntrekken.aanbod.aanbiedingen.some(b => b.id === aanbod.aanbiedingen[localIndex].id), false);
    assert.equal(naIntrekken.reizen.find(r => r.ref === reis.ref).offerte.hash, klant.offerte.hash, 'intrekken verandert geen historisch contract');
    await form.getByLabel('Programma met persoonlijke planning en kostenraming').uncheck();
    assert.equal(await form.locator('[name="dag"]').first().isDisabled(), true);
    assert.deepEqual(fouten, []);
  } finally { if (browser) await browser.close(); await stop(srv); fs.rmSync(map, { recursive: true, force: true }); }
});
