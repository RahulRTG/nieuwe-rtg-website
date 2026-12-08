'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, stopHard, laadPlaywright, browserOpties, letOpFouten } = require('./helper');

test('WorkOS opent tien snelle acties, bewaart een taak en verwerpt een oud werkruimteantwoord', { timeout: 60000 }, async () => {
  let srv, browser, vrij;
  try {
    srv = await startServer({ env: { SMTP_URL: '' } });
    const api = async (pad, body) => {
      const r = await fetch(srv.base + '/api/bedrijf' + pad, { method: 'POST',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const d = await r.json(); assert.equal(r.status, 200, JSON.stringify(d)); return d;
    };
    async function werkruimte(naam) {
      const w = await api('/werkruimte/maak', { naam, land: 'NL' });
      const l = await api('/lid/aanmeld', { werkruimte: w.werkruimte, naam: naam + ' beheerder' });
      const beheer = { werkruimte: w.werkruimte, beheerToken: w.beheerToken, lidId: l.lidId };
      await api('/lid/besluit', { ...beheer, akkoord: true });
      await api('/lid/rollen', { ...beheer, rollen: ['directie'] });
      return { werkruimte: w.werkruimte, lidToken: l.lidToken };
    }
    const a = await werkruimte('Alfa'), b = await werkruimte('Bravo');
    await api('/kennis/schrijf', { ...a, titel: 'Dagbriefing <script>niet uitvoeren</script>',
      tekst: 'Vandaag controleren we de aankomsten.', soort: 'nieuws' });
    await api('/uitgave/maak', { ...a, omschrijving: 'Werkdag materiaal', begunstigde: 'Leverancier', bedrag: 25 });
    const dagbeeld = await api('/start', a);
    const pw = laadPlaywright(); assert.ok(pw, 'werkende browser vereist');
    browser = await pw.chromium.launch(browserOpties(pw));
    const context = await browser.newContext();
    const page = await context.newPage(); const fouten = []; letOpFouten(page, fouten);
    await page.goto(srv.base + '/apps/werk.html', { waitUntil: 'domcontentloaded' });
    await page.evaluate(s => { RTGWerk.bewaar(s); RTGWerk.poort(); RTGWerkStart.laad(); }, a);
    await page.waitForFunction(() => document.getElementById('wRuimte').textContent.startsWith('Alfa'));
    const werktafel = await page.locator('#wBlokken').textContent();
    assert.ok(werktafel.includes(dagbeeld.blokken.uitgaven.wachtOpGoedkeuring + ' wachten op goedkeuring'));
    assert.ok(werktafel.includes(dagbeeld.blokken.mensen.inDienstNietAf + ' niet afgerond'));
    assert.ok(werktafel.includes(dagbeeld.blokken.nieuws.berichten[0].titel));
    assert.equal(await page.locator('#wBlokken script').count(), 0);
    const navigatie = [
      ['Nieuwe taak', 'projecten', 'a_h1_titel'], ['Kennisbank doorzoeken', 'kennis', 'mZoek'],
      ['Nieuwe verkoopkans', 'klanten', 'a_h2_klantId'], ['Ticket aanmaken', 'service', 'a_h0_onderwerp'],
      ['Issue melden', 'bouw', 'a_h0_titel'], ['Onboarding bekijken', 'people', null],
      ['Uitgave indienen', 'uitgaven', 'a_h0_omschrijving'], ['Contract opzoeken', 'recht', 'mKeuze'],
      ['Besluit voorstellen', 'besluit', 'a_h0_titel'], ['Apparaat uitgeven', 'it', 'a_h1_apparaatId']
    ];
    const mutaties = [];
    const schrijfpaden = ['/taak/maak', '/kans/maak', '/ticket/maak', '/issue/maak', '/uitgave/maak', '/besluit/maak', '/apparaat/uitgeven'];
    page.on('request', req => { if (schrijfpaden.some(p => req.url().endsWith('/api/bedrijf' + p))) mutaties.push(req.url()); });
    const overzichten = [
      ['Mijn taken', 'projecten'], ['Projecten', 'projecten'], ['Goedkeuringen', 'besluit'],
      ['Verkoop', 'klanten'], ['Servicedesk', 'service'], ['Bouw', 'bouw'], ['IT', 'it'],
      ['Contracten', 'recht'], ['Uitgaven', 'uitgaven'], ['Onboarding', 'people'], ['Nieuws', 'kennis']
    ];
    for (const [naam, module] of overzichten) {
      await page.evaluate(() => document.getElementById('tabStart').click());
      const knop = page.getByRole('button', { name: 'Bekijk ' + naam.toLowerCase(), exact: true });
      if (module === 'kennis') {
        await page.evaluate(() => { document.getElementById('mZoek').value = 'oude zoekterm'; });
        await knop.focus(); await page.keyboard.press('Enter');
      } else await knop.click();
      if (module === 'people') assert.equal(await page.locator('#vPeople').isVisible(), true);
      else {
        assert.equal(await page.inputValue('#mKeuze'), module);
        assert.equal(await page.locator('#vModules').isVisible(), true);
        assert.equal(await page.inputValue('#mZoek'), '', 'overzicht erft geen oude zoekfilter');
        assert.equal(await page.evaluate(() => document.activeElement.id), module === 'kennis' ? 'mZoek' : 'mKeuze');
      }
    }
    await page.waitForFunction(() => document.getElementById('mLijst').textContent.includes('Dagbriefing'));
    for (const [naam, module, focus] of navigatie) {
      await page.evaluate(() => document.getElementById('tabStart').click());
      await page.locator('#wActies button', { hasText: naam }).click();
      if (module === 'people') assert.equal(await page.locator('#vPeople').isVisible(), true);
      else {
        assert.equal(await page.inputValue('#mKeuze'), module);
        assert.equal(await page.locator('#vModules').isVisible(), true);
        assert.equal(await page.evaluate(() => document.activeElement.id), focus);
      }
    }
    assert.deepEqual(mutaties, [], 'navigeren voert geen mutatie uit');
    await page.evaluate(() => document.getElementById('tabStart').click());
    await page.locator('#wActies button', { hasText: 'Nieuwe taak' }).click();
    await page.fill('#a_h1_titel', 'Van briefing naar echte taak');
    const opgeslagen = page.waitForResponse('**/api/bedrijf/taak/maak');
    await page.locator('#mActie [data-doe="1"]').click();
    assert.equal((await opgeslagen).status(), 200);
    const taken = await api('/taken', a);
    assert.equal(taken.taken.filter(t => t.titel === 'Van briefing naar echte taak').length, 1);
    // Een echt takenantwoord mag een later contractenpaneel niet vervuilen.
    {
      let gezien, af;
      const onderweg = new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Geen vastgehouden takenantwoord')), 15000);
        gezien = () => { clearTimeout(timer); resolve(); };
      });
      const wacht = new Promise(resolve => { vrij = resolve; });
      const klaar = new Promise(resolve => { af = resolve; });
      await page.route('**/api/bedrijf/taken', async route => {
        const response = await route.fetch(); gezien(); await wacht;
        try { await route.fulfill({ response }); } finally { af(); }
      }, { times: 1 });
      await page.evaluate(() => { document.getElementById('mKeuze').value = 'projecten'; RTGWerkModules.laad(); });
      await onderweg;
      await page.evaluate(() => { document.getElementById('mKeuze').value = 'recht'; RTGWerkModules.laad(); });
      await page.waitForFunction(() => /Geen contract/.test(document.getElementById('mExtra').textContent));
      vrij(); await klaar;
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.doesNotMatch(await page.locator('#mExtra').textContent(), /Van briefing naar echte taak/);
      assert.equal(await page.inputValue('#mKeuze'), 'recht');
      await page.fill('#a_h0_titel', 'Niet meenemen naar Bravo');
    }
    await page.evaluate(() => document.getElementById('tabStart').click());
    await page.waitForFunction(() => document.getElementById('wRuimte').textContent.startsWith('Alfa'));
    let gezien, afgehandeld;
    const onderweg = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Geen vastgehouden startantwoord')), 15000);
      gezien = () => { clearTimeout(timer); resolve(); };
    });
    const wacht = new Promise(resolve => { vrij = resolve; });
    const klaar = new Promise(resolve => { afgehandeld = resolve; });
    await page.route('**/api/bedrijf/start', async route => {
      const response = await route.fetch(); gezien(); await wacht;
      try { await route.fulfill({ response }); } finally { afgehandeld(); }
    }, { times: 1 });
    await page.evaluate(() => RTGWerkStart.laad()); await onderweg;
    await page.evaluate(s => { RTGWerk.wis(); RTGWerk.bewaar(s); RTGWerk.poort(); RTGWerkStart.laad(); }, b);
    assert.equal(await page.locator('#mActie').textContent(), '', 'formulierdata worden niet meegenomen naar Bravo');
    await page.waitForFunction(() => document.getElementById('wRuimte').textContent.startsWith('Bravo'));
    vrij(); await klaar;
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.match(await page.locator('#wRuimte').textContent(), /^Bravo/);
    assert.match(await page.locator('#wWie').textContent(), /^Bravo beheerder/);
    // Een echte tweede tab wijzigt de sessie terwijl Bravo nog onderweg is.
    {
      let ontvangen, afgehandeld;
      const onderweg = new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Geen vastgehouden antwoord voor tabwissel')), 15000);
        ontvangen = () => { clearTimeout(timer); resolve(); };
      });
      const wacht = new Promise(resolve => { vrij = resolve; });
      const klaar = new Promise(resolve => { afgehandeld = resolve; });
      await page.route('**/api/bedrijf/start', async route => {
        const response = await route.fetch(); ontvangen(); await wacht;
        try { await route.fulfill({ response }); } finally { afgehandeld(); }
      }, { times: 1 });
      await page.evaluate(() => RTGWerkStart.laad()); await onderweg;
      const ander = await page.context().newPage();
      await ander.goto(srv.base + '/site/404.html', { waitUntil: 'domcontentloaded' });
      await ander.evaluate(s => localStorage.setItem('rtg_werk_sessie', JSON.stringify(s)), a);
      await page.waitForFunction(() => RTGWerk.sessie() === null && document.getElementById('inhoud').hidden);
      assert.deepEqual(await ander.evaluate(() => JSON.parse(localStorage.getItem('rtg_werk_sessie'))), a,
        'de oude tab verwijdert de nieuw opgeslagen sessie niet');
      vrij(); await klaar;
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.equal(await page.locator('#wRuimte').textContent(), '');
      assert.equal(await page.locator('#wBlokken').textContent(), '');
      assert.equal(await page.locator('#inhoud').isVisible(), false);
      await ander.close();
    }
    await page.evaluate(() => { RTGWerk.wis(); RTGWerk.poort(); });
    for (const id of ['wWie', 'wRuimte', 'wBlokken', 'wWaarschuwingen', 'wNiet', 'wActies', 'wBeeld', 'wBeeldLet'])
      assert.equal(await page.locator('#' + id).textContent(), '', id + ' gewist na uitloggen');
    assert.deepEqual(fouten, []);
  } finally {
    if (vrij) vrij();
    if (browser) await browser.close();
    if (srv) await stopHard(srv.child);
  }
});
