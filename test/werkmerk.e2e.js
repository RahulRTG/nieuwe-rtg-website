/* HET MERK VAN DE KLANT IN EEN ECHTE BROWSER -- en waar het ophoudt.

   Dit is de white-label-vraag op het scherm waar hij toe doet: de medewerker
   van een klant ziet zijn eigen organisatie boven zijn werkruimte staan. Drie
   dingen zijn van buiten niet te zien aan een groene API-toets, en juist zij
   zijn de reden dat dit bestand bestaat:

   1. DE KLEUR BLIJFT BINNEN HET EIGEN BLOK. De accentkleur van de klant komt op
      de merkbalk en NIET op de schil van RTG. Dezelfde grens die
      test/mediazaak.e2e.js voor de leden-app afrekent -- een tenant die de hele
      app kan omverven, kan iemand laten denken dat hij ergens anders is.
   2. DE HERKOMSTREGEL BLIJFT STAAN, OOK IN 'private'. Dat is de modus waarin
      het RTG-merk uit de schil verdwijnt. Wiens software je personeelsdossier
      bewaart, is geen merkvraag maar een AVG-vraag.
   3. EEN WERKRUIMTE ZONDER TENANT KRIJGT GEEN VERZONNEN MERK. Dan blijft de
      balk gewoon weg.

   Draait alleen waar een browser is.
   ========================================================================== */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, letOpFouten, laadPlaywright, browserOpties, geenBrowser,
  wachtTot, wachtOpVerandering } = require('./helper');

const pw = laadPlaywright();
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-werkmerk-'));
const ACCENT = '#1B7F5A';

test('het Werk OS draagt de naam van de klant, en de RTG-schil verft niet mee',
  { skip: geenBrowser(pw) }, async () => {
  const srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  const base = srv.base;
  let browser;
  try {
    const post = (pad, body, token) => fetch(base + pad, { method: 'POST',
      headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}),
      body: JSON.stringify(body) }).then(r => r.json());
    const bedrijf = (pad, body) => post('/api/bedrijf' + pad, body);

    /* Twee werkruimtes: een met een tenant erachter en een zonder. De tweede is
       er niet voor de volledigheid maar voor bewering 3. */
    const met = await bedrijf('/werkruimte/maak', { naam: 'Haarlem BV', land: 'NL' });
    const zonder = await bedrijf('/werkruimte/maak', { naam: 'Losse werkruimte', land: 'NL' });
    const lidA = await bedrijf('/lid/aanmeld', { werkruimte: met.werkruimte, naam: 'Pia' });
    await bedrijf('/lid/besluit', { werkruimte: met.werkruimte, beheerToken: met.beheerToken, lidId: lidA.lidId, akkoord: true });
    const lidB = await bedrijf('/lid/aanmeld', { werkruimte: zonder.werkruimte, naam: 'Sam' });
    await bedrijf('/lid/besluit', { werkruimte: zonder.werkruimte, beheerToken: zonder.beheerToken, lidId: lidB.lidId, akkoord: true });

    const tech = (await post('/api/techniek/inloggen', { login: 'roellie.i@gmail.com', wachtwoord: 'Imran' })).token;
    assert.ok(tech, 'de eigenaar beheert de tenants');
    await post('/api/techniek/tenant', { org: 'O-HAARLEM', naam: 'Imran Group', modus: 'private' }, tech);
    await post('/api/techniek/tenant/bind', { org: 'O-HAARLEM', soort: 'werkruimte', code: met.werkruimte }, tech);
    await post('/api/techniek/tenant/merk',
      { org: 'O-HAARLEM', merk: { naam: 'Imran Group One', payoff: 'Werk zoals het hoort', accent: ACCENT } }, tech);

    browser = await pw.chromium.launch(browserOpties(pw));
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    const page = await ctx.newPage();
    const fouten = [];
    letOpFouten(page, fouten);

    const inloggen = async (code, token) => {
      await page.goto(base + '/apps/werk.html', { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => { localStorage.setItem('rtg_cookieinfo_v1', '1'); localStorage.removeItem('rtg_werk_sessie'); });
      await page.goto(base + '/apps/werk.html', { waitUntil: 'domcontentloaded' });
      /* WACHTEN TOT DE INLOGKAART ECHT WERKT, en niet tot hij te ZIEN is. Het
         veld en de knop staan boven in de HTML en zijn er dus meteen; de
         klikbinding van #inlogGa staat in /apps/werk/app.js, het laatste gewone
         script onderin de pagina. Klikken voordat dat script heeft gedraaid
         gaat nergens heen -- dan is de knop een knop zonder luisteraar. Zodra
         readyState niet meer 'loading' is, zijn alle gewone en uitgestelde
         scripts uitgevoerd; kern.js heeft dan ook zijn poort gezet, en die zet
         de inlogkaart open omdat we de sessie net gewist hebben. */
      await wachtTot(page, () => {
        const kaart = document.getElementById('inlog');
        return document.readyState !== 'loading' && !!kaart && !kaart.hidden;
      }, null, { wat: 'de inlogkaart van het Werk OS, met de scripts van de pagina geladen' });
      await page.fill('#iWerkruimte', code);
      await page.fill('#iToken', token);
      await page.click('#inlogGa');
      /* NA DE KLIK KOMEN ER TWEE ANTWOORDEN ACHTER ELKAAR, en wat deze toets
         leest hangt aan het tweede. Eerst antwoordt /api/bedrijf/mijn-rechten:
         pas dan gaat de inlogkaart dicht, verschijnt #inhoud en begint het
         startscherm te laden. Dat startscherm haalt vervolgens
         /api/tenant/bootstrap op, en in de afhandeling DAARVAN worden de
         merkbalk, het contract, de vertrouwensregel en "niet gebouwd" getekend
         -- in die volgorde, met wkNietGebouwd als laatste.

         Daarom wachten we op deze twee vakken en niet op "het scherm is stil":
         vlak na de klik is het scherm stil omdat er nog niets begonnen is, en
         dan valt zo'n wacht meteen door.

         Beide vakken zijn leeg tot hun antwoord binnen is -- de pagina is net
         opnieuw geladen -- en beide worden altijd gevuld: wActies desnoods met
         "Geen acties", wkNietGebouwd met de lijst die de server altijd
         meestuurt. Samen zeggen ze: het startscherm is af EN het merk van de
         klant is verwerkt. Dat tweede geldt ook voor de werkruimte ZONDER
         tenant: daar verbergt diezelfde afhandeling de balk juist. Zonder de
         eerste wacht zou de kleurcontrole hieronder een half getekend scherm
         aflopen en een lek buiten de merkbalk kunnen missen. */
      await wachtOpVerandering(page, '#wActies', '');
      await wachtOpVerandering(page, '#wkNietGebouwd', '');
    };

    /* ---- de werkruimte MET een tenant ---- */
    await inloggen(met.werkruimte, lidA.lidToken);
    const m = await page.evaluate(() => {
      const balk = document.getElementById('wkMerk');
      const shell = document.querySelector('.wk-shell');
      const top = document.querySelector('.wk-top');
      const kleur = (el) => el ? getComputedStyle(el).borderInlineStartColor : null;
      return {
        zichtbaar: balk ? !balk.hidden : false,
        tekst: balk ? balk.innerText.replace(/\s+/g, ' ') : '',
        merkRand: kleur(balk),
        randBreedte: balk ? getComputedStyle(balk).borderInlineStartWidth : null,
        randStijl: balk ? getComputedStyle(balk).borderInlineStartStyle : null,
        eigenschap: shell ? getComputedStyle(shell).getPropertyValue('--wk-merk-accent').trim() : '',
        nietGebouwd: (document.getElementById('wkNietGebouwd') || {}).innerText || '',
        contract: (document.getElementById('wkContract') || {}).innerText || '',
        vertrouwen: (document.getElementById('wkVertrouwen') || {}).innerText || '',
        /* De grenscontrole loopt ALLES na wat buiten de merkbalk staat. Twee
           eigenschappen van twee elementen prikken zou een lek missen dat
           precies ergens anders zit -- en dan zakt deze toets niet terwijl de
           grens wel weg is. */
        buiten: (function () {
          const raak = [];
          for (const el of document.querySelectorAll('*')) {
            if (!balk || balk === el || balk.contains(el)) continue;
            const c = getComputedStyle(el);
            for (const eig of ['backgroundColor', 'color', 'borderTopColor', 'borderRightColor',
              'borderBottomColor', 'borderLeftColor', 'outlineColor', 'backgroundImage', 'boxShadow']) {
              if (/27,\s*127,\s*90/.test(String(c[eig]))) {
                raak.push(el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + '.' + eig);
                break;
              }
            }
          }
          return raak;
        })()
      };
    });

    assert.equal(m.zichtbaar, true, 'de merkbalk staat er');
    assert.match(m.tekst, /Imran Group One/, 'met de naam van de klant');
    assert.match(m.tekst, /Werk zoals het hoort/, 'en zijn payoff');

    /* Bewering 1. De kleur zit op de merkbalk, en NERGENS anders: niet in de
       kopbalk en niet in de achtergrond van de schil. */
    assert.equal(m.eigenschap, ACCENT, 'de accentkleur staat als eigenschap op de schil');
    assert.equal(m.merkRand, 'rgb(27, 127, 90)', 'en wordt op de merkbalk gebruikt');
    assert.equal(m.randBreedte, '3px', 'het merk heeft een zichtbare rand');
    assert.equal(m.randStijl, 'solid');
    assert.deepEqual(m.buiten, [],
      'buiten de merkbalk draagt geen enkel element de kleur van de klant: ' + m.buiten.join(', '));

    await page.evaluate(() => { document.documentElement.dir = 'rtl'; });
    const rtl = await page.locator('#wkMerk').evaluate(el => {
      const c = getComputedStyle(el);
      return { begin: c.borderRightColor, einde: c.borderLeftColor, breedte: c.borderRightWidth };
    });
    assert.equal(rtl.begin, 'rgb(27, 127, 90)', 'het klantaccent volgt de leesrichting');
    assert.notEqual(rtl.einde, rtl.begin, 'de overstaande rand krijgt geen tweede accent');
    assert.equal(rtl.breedte, '3px');
    await page.evaluate(() => { document.documentElement.dir = 'ltr'; });

    /* Bewering 2. De herkomstregel staat er, en dit is de modus 'private'. */
    assert.match(m.tekst, /Rahul Travel Group/, 'de herkomstregel staat in de voet, ook in private');
    assert.match(m.tekst, /eigen domein bestaat hier niet/, 'en de grens staat erbij');

    assert.match(m.nietGebouwd, /policies|trust/,
      'wat er per organisatie niet is, staat op het scherm en niet alleen in de JSON');

    /* Het pakket en het verbruik staan er OOK, en dat is de andere helft van
       dezelfde eerlijkheid: een grens waar je tegenaan loopt zonder hem te
       hebben zien naderen, voelt als een storing. */
    assert.match(m.contract, /Proef/, 'het pakket staat op het scherm');
    assert.match(m.contract, /Verzoeken dit uur/, 'met de teller erbij');
    assert.match(m.contract, /worden nergens gemeten, dus ze gelden ook niet/,
      'en met wat er NIET onder valt');

    /* DE VERTROUWENSREGEL IN DE KOPBALK KOMT UIT DE BEWIJSPOORT. Hier stond
       "Organisatie beschermd" vast in de HTML, zonder bron -- dezelfde soort
       tekst als op de weggehaalde enterprise-schil. Wat er nu staat, staat er
       omdat er een bron voor is; en wat er niet is, staat er niet. */
    assert.match(m.vertrouwen, /Commercieel contract/, 'wat waar is staat er: ' + m.vertrouwen);
    assert.ok(!/SLA|Eigen domein|Versleutelde opslag/.test(m.vertrouwen),
      'en wat geen bron heeft staat er niet: ' + m.vertrouwen);
    assert.ok(!/Organisatie beschermd/.test(m.vertrouwen), 'de oude tekst zonder bron is weg');

    /* ---- de werkruimte ZONDER tenant: bewering 3 ---- */
    await inloggen(zonder.werkruimte, lidB.lidToken);
    const z = await page.evaluate(() => {
      const balk = document.getElementById('wkMerk');
      const shell = document.querySelector('.wk-shell');
      return { verborgen: balk ? balk.hidden : null, tekst: balk ? balk.innerText : '',
        eigenschap: shell ? getComputedStyle(shell).getPropertyValue('--wk-merk-accent').trim() : 'x' };
    });
    assert.equal(z.verborgen, true, 'geen tenant, geen merkbalk');
    assert.equal(z.tekst.trim(), '', 'en er staat geen verzonnen naam');
    assert.equal(z.eigenschap, '', 'en geen achtergebleven kleur van de vorige klant');

    assert.deepEqual(fouten, [], 'geen fouten in de console: ' + fouten.join(' | '));
  } finally {
    if (browser) await browser.close();
    stop(srv && srv.child);
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
  }
});
