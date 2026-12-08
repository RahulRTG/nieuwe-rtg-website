/* DE COMMANDOBALK VAN HET WERK OS -- zoekt hij echt, en volgt hij de rechten?

   Hier stond een balk die op een woordmatch een tab opende en daarna zei:
   "Rechten en handelingen volgen uw rol." Het eerste klopte, het tweede was
   tekst zonder dekking -- er werd nergens een recht gelezen.

   Drie beweringen die deze toets vastlegt, en de tweede is de belangrijkste:

   1. De balk zoekt echt: hij vindt werk dat in de werkruimte staat.
   2. HET REGISTER VOLGT DE ROLLEN. Twee mensen in dezelfde werkruimte, met een
      andere rol, krijgen een ander antwoord op dezelfde vraag -- en dat komt
      niet doordat er iets wordt weggefilterd, maar doordat de soort waar je
      het recht voor mist niet in je register zit.
   3. Hij zegt WAAR hij heeft gezocht, in plaats van te doen alsof hij alles zag.
   4. EEN RECHTENWEIGERING LOGT NIEMAND UIT. Dat vond deze toets onderweg: wie
      het recht `cijfer` mist werd bij het laden uitgelogd, omdat de schermlaag
      elke 403 las als "uw sleutel deugt niet".

   Draait alleen waar een browser is.
   ========================================================================== */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, letOpFouten, laadPlaywright, browserOpties, geenBrowser,
  wachtTot, wachtOpZichtbaar, wachtOpVerandering, tekstVan, klikEnWacht } = require('./helper');

const pw = laadPlaywright();
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-cmdbalk-'));

/* De statusknop van de Edge-root. De universele V4-kop draagt een proxy met
   dezelfde klasse (rtg-v4-edge-state) die deze bron aanklikt. */
const STATUSBRON = '.rtg-edge-chrome .rtg-edge-state';

test('de commandobalk zoekt in het register van de rol, en zegt waar hij keek',
  { skip: geenBrowser(pw) }, async () => {
  const srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  const base = srv.base;
  let browser;
  try {
    const api = (pad, body) => fetch(base + '/api/bedrijf' + pad, { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json());

    const w = await api('/werkruimte/maak', { naam: 'Zoekbedrijf' });
    const S = { werkruimte: w.werkruimte, beheerToken: w.beheerToken };

    /* Twee mensen, twee rollen. De projectleider mag projecten en kennis; HR
       mag mensen en kennis, en dus GEEN projecten. Dat verschil is de toets. */
    const pl = await api('/lid/aanmeld', { werkruimte: w.werkruimte, naam: 'Pia' });
    await api('/lid/besluit', { ...S, lidId: pl.lidId, akkoord: true });
    await api('/lid/rollen', { ...S, lidId: pl.lidId, rollen: ['projectleider'] });

    const hr = await api('/lid/aanmeld', { werkruimte: w.werkruimte, naam: 'Hakim' });
    assert.ok(hr.lidToken, 'Hakim heeft een sleutel: ' + JSON.stringify(hr).slice(0, 120));
    const toe = await api('/lid/besluit', { ...S, lidId: hr.lidId, akkoord: true });
    assert.equal(toe.ok, true, 'Hakim is toegelaten: ' + JSON.stringify(toe).slice(0, 160));
    const rol = await api('/lid/rollen', { ...S, lidId: hr.lidId, rollen: ['hr'] });
    assert.equal(rol.ok, true, 'Hakim heeft de rol hr: ' + JSON.stringify(rol).slice(0, 160));

    await api('/project/maak', { werkruimte: w.werkruimte, lidToken: pl.lidToken,
      naam: 'Zonnepanelen Zaandam', werkvorm: 'stadsuitrol' });

    browser = await pw.chromium.launch(browserOpties(pw));
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    const page = await ctx.newPage();
    const fouten = [];
    letOpFouten(page, fouten);
    let lagenGetoetst = false;
    const openRahul = async () => {
      const lokaal = page.locator('.wk-rahul.page:not([hidden])');
      if (await lokaal.isVisible()) return page.locator('#wkRahulExpand').click();
      const mouth = page.locator('.rtg-adaptive-bar [data-rtg-adaptive-action="ai"]');
      if (await mouth.isVisible()) {
        return require('./helper').edgeRahul(page);
      }
      // De open sheet vervangt de balk. Haar zichtbare mond gebruikt dezelfde
      // uitvoering en moet de oude laag opruimen zonder een tweede navigator.
      await require('./helper').edgeRahul(page);
    };

    const vraag = async (token, tekst) => {
      await page.goto(base + '/apps/werk.html', { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => { localStorage.setItem('rtg_cookieinfo_v1', '1'); localStorage.removeItem('rtg_werk_sessie'); });
      await page.goto(base + '/apps/werk.html', { waitUntil: 'domcontentloaded' });
      /* De inlogkaart STAAT in de HTML, dus dat hij er is zegt niets. Wie te
         vroeg klikt, klikt op een knop waar app.js zijn handler nog niet aan
         heeft gehangen, en dan gebeurt er simpelweg niets. ai-toggle.js draait
         NA app.js en zet de Rahul-balk op hidden -- die dichte balk is dus het
         teken dat de pagescripts geweest zijn en de inlogknop echt werkt. */
      await wachtTot(page, () => {
        const balk = document.querySelector('.wk-rahul');
        const ga = document.getElementById('inlogGa');
        return !!balk && balk.hidden && !!ga && ga.offsetParent !== null;
      }, null, { wat: 'een opgestarte pagina met een bruikbare inlogkaart (Rahul-balk dicht)' });
      await page.fill('#iWerkruimte', w.werkruimte);
      await page.fill('#iToken', token);
      await page.click('#inlogGa');
      /* Inloggen is pas gelukt als de poort #inhoud opent, en dat doet kern.js
         PAS in het antwoord op /mijn-rechten. Deze ene wacht dekt dus zowel de
         server als het scherm; blijft de kaart staan, dan is de inlog geweigerd
         en zegt de wacht dat met de tekst die er wel stond. */
      await wachtOpZichtbaar(page, '#inhoud');
      /* De oude Rahul-tab woont in de gesloten contextlade. De ene zichtbare
         systeemingang is nu de mond in de Edge-onderrand; die opent dezelfde
         echte werkruimte en dus dezelfde command.js-handlers. */
      await page.waitForSelector('body[data-rtg-edge-2-rendered="true"]', { timeout: 15000 });
      /* De adaptieve balk wordt NA die vlag gevuld (rtg-adaptive-edge.js), dus
         eerst op de knop wachten en dan pas tellen: direct tellen was een race
         van een paar milliseconden, die op de ene boom won en op de andere niet. */
      await page.waitForSelector('.rtg-adaptive-bar [data-rtg-adaptive-action="ai"]', { timeout: 15000 });
      assert.equal(await page.locator('.rtg-adaptive-bar [data-rtg-adaptive-action="ai"]').count(), 1,
        'er is exact één zichtbare Rahul-ingang');
      if (!lagenGetoetst) {
        await page.waitForSelector('#wCommandos [data-werkcommando="taak.maak"]');
        await page.click('#wCommandos [data-werkcommando="taak.maak"]');
        await page.waitForSelector('.wk-rahul.page:not([hidden])');
        assert.equal(await page.locator('#wkRahulInput').inputValue(), 'maak taak ');
        assert.match(await tekstVan(page, '#wkRahulContext'), /nog niets uitgevoerd/);
        await openRahul();
        /* De Werk-Rahul vervangt alleen het generieke AI-vlak; hij moet de
           andere Edge-lagen wel via hun bestaande bediening sluiten. Anders
           staan index/status/context tegelijk open met één aria-expanded. */
        await page.click('.rtg-adaptive-bar [data-rtg-adaptive-action="menu"]');
        await page.waitForSelector('.rtg-edge-index[aria-hidden="false"]');
        await openRahul();
        await page.waitForSelector('.wk-rahul.page:not([hidden])');
        assert.equal(await page.locator('.rtg-edge-index[aria-hidden="false"]').count(), 0,
          'Rahul sluit eerst de functie-index');
        assert.equal(await page.locator('.rtg-edge-menu[aria-expanded="true"]').count(), 0,
          'de menuknop blijft niet ten onrechte open');
        await openRahul();
        await page.waitForFunction(() => {
          const x = document.querySelector('.wk-rahul');
          return x && (x.hidden || !x.classList.contains('page'));
        });

        /* De bronknop is in V4 bewust onzichtbaar; de Adaptive Edge projecteert
           hem als status-capability. Open hier de bronhandler rechtstreeks om
           uitsluitend de wederzijdse laagsluiting te toetsen. */
        await page.locator(STATUSBRON).evaluate((button) => button.click());
        await page.waitForSelector('.rtg-edge-status-panel[aria-hidden="false"]');
        await openRahul();
        await page.waitForSelector('.wk-rahul.page:not([hidden])');
        assert.equal(await page.locator('.rtg-edge-status-panel[aria-hidden="false"]').count(), 0,
          'Rahul sluit eerst de systeemstatus');
        assert.equal(await page.locator('.rtg-edge-state[aria-expanded="true"]').count(), 0,
          'de statusknop blijft niet ten onrechte open');
        await openRahul();
        await page.waitForFunction(() => {
          const x = document.querySelector('.wk-rahul');
          return x && (x.hidden || !x.classList.contains('page'));
        });

        await page.click('.rtg-adaptive-bar [data-rtg-adaptive-action="context"]');
        await page.waitForSelector('.rtg-edge-2-context:not([hidden])');
        await openRahul();
        await page.waitForSelector('.wk-rahul.page:not([hidden])');
        assert.equal(await page.locator('.rtg-edge-2-context:not([hidden])').count(), 0,
          'Rahul sluit eerst de schermcontext');
        assert.equal(await page.locator('body[data-rtg-edge-2-context-open]').count(), 0,
          'de contextstatus wordt bij de overgang opgeruimd');
        /* En andersom: een Edge-laag sluit de echte Werk-Rahul vóór zij zelf
           opent. Eén richting testen liet eerder twee aangekondigde lagen toe. */
        for (const [knop, openLaag] of [
          ['.rtg-adaptive-bar [data-rtg-adaptive-action="menu"]', '.rtg-edge-index[aria-hidden="false"]'],
          [STATUSBRON, '.rtg-edge-status-panel[aria-hidden="false"]'],
          ['.rtg-adaptive-bar [data-rtg-adaptive-action="context"]', '.rtg-adaptive-sheet:not([hidden])']
        ]) {
          if (knop === STATUSBRON) await page.locator(knop).evaluate((button) => button.click());
          else await page.click(knop);
          await page.waitForSelector(openLaag);
          assert.equal(await page.locator('.wk-rahul.page:not([hidden])').count(), 0,
            knop + ' sluit eerst de Werk-Rahul');
          assert.equal(await page.locator('.rtg-edge-ai[aria-expanded="true"]').count(), 0,
            knop + ' laat Rahul niet als open aangekondigd staan');
          if (await page.locator('.rtg-adaptive-sheet').isVisible()) await page.click('[data-rtg-adaptive-close]');
          else if (knop === STATUSBRON) await page.locator(knop).evaluate((button) => button.click());
          else await page.click(knop);
          assert.equal(await page.locator(openLaag).isVisible(), false, 'de zichtbare sluitbediening sluit de actieve laag');
          await openRahul();
          await page.waitForSelector('.wk-rahul.page:not([hidden])');
        }
        lagenGetoetst = true;
      } else {
        await openRahul();
      }
      await page.waitForSelector('.wk-rahul.page:not([hidden])', { timeout: 5000 });
      // open is niet hetzelfde als bruikbaar: de balk krijgt de klasse `page`
      // en pas daarmee is het invoerveld zichtbaar (.wk-main>.wk-rahul staat
      // op display:none). Vullen voor dat moment vult een onzichtbaar veld.
      await wachtOpZichtbaar(page, '#wkRahulInput');
      await page.fill('#wkRahulInput', tekst);
      /* Wat er VOOR de vraag stond, want daar wachten we straks vanaf. Op "de
         tekst is veranderd" alleen wachten zou te vroeg zijn: command.js zet
         binnen een tel 'Even kijken...' neer en bij een zoekopdracht daarna nog
         'Zoeken...'. Het antwoord is pas binnen als geen van die twee
         tussenstanden er meer staat. */
      const voorVraag = await tekstVan(page, '#wkRahulContext');
      await page.click('#wkRahulSend');
      await wachtTot(page, ([s, o]) => {
        const el = document.querySelector(s);
        if (!el) return false;
        const t = String(el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
        return !!t && t !== o && !/^(Even kijken|Zoeken)/.test(t);
      }, ['#wkRahulContext', voorVraag],
      { wat: 'een afgerond antwoord van Rahul in #wkRahulContext' });
      return page.evaluate(() => ({
        tekst: document.getElementById('wkRahulContext').innerText.replace(/\s+/g, ' '),
        ingelogd: document.getElementById('inhoud').hidden === false,
        sessie: localStorage.getItem('rtg_werk_sessie')
      }));
    };

    /* 1 + 3: de projectleider vindt zijn project, en hoort waar er is gezocht. */
    const plUit = await vraag(pl.lidToken, 'zonnepanelen');
    const alsPl = plUit.tekst;
    assert.match(alsPl, /Zonnepanelen Zaandam/, 'de balk vindt echt werk: ' + alsPl);
    assert.match(alsPl, /soort\(en\) waar u recht op heeft/, 'en zegt waar hij keek: ' + alsPl);
    assert.ok(!/Rechten en handelingen volgen uw rol/.test(alsPl),
      'de oude tekst zonder dekking is weg');

    /* 2: dezelfde vraag, andere rol, ander antwoord. HR heeft geen recht op
       projecten, dus dat project zit niet in zijn register -- het wordt niet
       verborgen, het is er niet. */
    const hrUit = await vraag(hr.lidToken, 'zonnepanelen');
    const alsHr = hrUit.tekst;
    /* DEZE ASSERTIE VOND EEN ECHTE FOUT, en daarom staat hij er.

       Wie het recht `cijfer` mist, werd bij het LADEN uitgelogd: het
       startscherm haalt het directiebeeld op, dat vraagt `cijfer`, en de
       schermlaag behandelde ELKE 403 als "uw sleutel deugt niet". Hakim heeft
       de rol hr en dus geen `cijfer` -- zijn sleutel was prima, het scherm zei
       alleen iets anders. Nu blijft hij ingelogd en krijgt hij per module te
       horen wat hij mist. */
    assert.equal(hrUit.ingelogd, true,
      'een rechtenweigering logt niemand uit; sessie=' + hrUit.sessie);
    assert.ok(hrUit.sessie, 'en de sleutel blijft staan');
    assert.ok(!/Zonnepanelen Zaandam/.test(alsHr),
      'HR heeft geen recht op projecten en vindt het dus niet: ' + alsHr);
    assert.match(alsHr, /soort\(en\)/, 'maar krijgt wel te horen waar er is gezocht: ' + alsHr);

    /* ---- de handelkant: klaarzetten, en pas op de knop uitvoeren ---- */
    const alsPlan = (await vraag(pl.lidToken, 'maak een taak Dakgoot vervangen')).tekst;
    assert.match(alsPlan, /Dakgoot vervangen/, 'de balk stelt een handeling voor: ' + alsPlan);
    assert.match(alsPlan, /Er is nog niets gebeurd/, 'en zegt dat er nog niets is gebeurd');

    /* De taak bestaat pas NA de knop. Dat is het hele verschil tussen
       klaarzetten en doen, en het is van buiten niet te zien aan de tekst. */
    const voorKnop = await api('/taken', { werkruimte: w.werkruimte, lidToken: pl.lidToken });
    assert.ok(!JSON.stringify(voorKnop).includes('Dakgoot'), 'nog geen taak');

    /* Uitvoeren is een verzoek en daarna een hertekening, en dat zijn twee
       momenten. Eerst het antwoord van /handeling/doe, dan het moment waarop
       command.js het VOORSTEL (met de knop erin) door het resultaat vervangt --
       op alleen het antwoord wachten leest nog de oude tekst. */
    const voorDoe = await tekstVan(page, '#wkRahulContext');
    await klikEnWacht(page, '#wkDoe', '/handeling/doe');
    await wachtOpVerandering(page, '#wkRahulContext', voorDoe);
    const naKnop = await page.evaluate(() => document.getElementById('wkRahulContext').innerText.replace(/\s+/g, ' '));
    assert.match(naKnop, /Uitgevoerd/, 'na de knop wel: ' + naKnop);
    assert.match(naKnop, /actiebon/, 'met een actiebon erbij');

    const naLijst = await api('/taken', { werkruimte: w.werkruimte, lidToken: pl.lidToken });
    assert.ok(JSON.stringify(naLijst).includes('Dakgoot vervangen'), 'en de taak staat er echt');

    // Een echt serverplan kan onderweg zijn terwijl de gebruiker al een
    // andere opdracht geeft. Het late plan mag de nieuwe knop niet vervangen.
    let vrij, ontvangen, afgehandeld;
    const poort = new Promise(resolve => { vrij = resolve; });
    const gezien = new Promise(resolve => { ontvangen = resolve; });
    const klaar = new Promise(resolve => { afgehandeld = resolve; });
    await page.route('**/api/bedrijf/handeling/plan', async route => {
      if (route.request().postDataJSON().bedoeling !== 'taak: Vertraagd oud voorstel') return route.continue();
      const antwoord = await route.fetch(); ontvangen();
      await poort;
      try { await route.fulfill({ response: antwoord }); } finally { afgehandeld(); }
    });
    try {
      await page.evaluate(() => {
        document.getElementById('wkRahulInput').value = 'taak: Vertraagd oud voorstel';
        document.getElementById('wkRahulSend').click();
      });
      await gezien;
      await page.evaluate(() => {
        document.getElementById('wkRahulInput').value = 'taak: Nieuwe actuele opdracht';
        document.getElementById('wkRahulSend').click();
      });
      await page.waitForFunction(() => document.getElementById('wkRahulContext').textContent.includes('Nieuwe actuele opdracht'));
      vrij(); await klaar;
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const actueel = await tekstVan(page, '#wkRahulContext');
      assert.match(actueel, /Nieuwe actuele opdracht/);
      assert.doesNotMatch(actueel, /Vertraagd oud voorstel/);
    } finally { vrij(); }

    // De server commit werkelijk; alleen zijn succesvolle antwoord gaat hier
    // verloren. Herstel mag uitsluitend de bon lezen, nooit opnieuw muteren.
    let uitvoeringen = 0;
    await page.route('**/api/bedrijf/handeling/doe', async route => {
      ++uitvoeringen;
      const antwoord = await route.fetch();
      assert.equal(antwoord.status(), 200);
      await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Antwoord verloren' }) });
    });
    await page.locator('#wkDoe').click();
    const controle = page.getByRole('button', { name: 'Controleer uitvoering', exact: true });
    await controle.waitFor({ state: 'visible' });
    assert.match(await tekstVan(page, '#wkRahulContext'), /uitkomst is niet bevestigd/);
    await controle.click();
    await page.waitForFunction(() => document.getElementById('wkRahulContext').textContent.includes('Er is niets opnieuw uitgevoerd'));
    assert.match(await tekstVan(page, '#wkRahulContext'), /Uitgevoerd:.*Nieuwe actuele opdracht/);
    assert.equal(uitvoeringen, 1);
    const herstelLijst = await api('/taken', { werkruimte: w.werkruimte, lidToken: pl.lidToken });
    assert.equal(JSON.stringify(herstelLijst).split('Nieuwe actuele opdracht').length - 1, 1);

    assert.deepEqual(fouten, [], 'geen fouten in de console: ' + fouten.join(' | '));
  } finally {
    if (browser) await browser.close();
    stop(srv && srv.child);
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
  }
});
