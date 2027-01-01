/* DE GRAMMATICA IN EEN ECHTE BROWSER. De regels staan in GRAMMATICA.md, de
   statische kant in test/grammatica.test.js.

   WAAROM DIT NAAST DIE TOETS BESTAAT. Dat `zwaar` in een tabel "vraagt: true"
   heet, is uit de bron te lezen. Of één tik hem dan ook echt niet afvuurt, of
   vasthouden hem wél afmaakt, of een verhinderde knop zijn reden geeft in plaats
   van stil niets te doen -- dat kan alleen een scherm zeggen.

   De handelingen hieronder worden hier ter plekke gedeclareerd en niet uit een
   bestaand scherm geplukt. Dat is met opzet: dit meet de TAAL en niet één
   afnemer, en `RTGAdaptief.declareer` is precies de weg die een afnemer ook
   gebruikt. De laatste toets kijkt wel naar een echt product, want "het voelt in
   het volgende product nog steeds bekend" is een belofte over echte schermen.

   Draait alleen waar Playwright met een passende browser staat; anders
   overgeslagen. Draai: npm run e2e */
const test = require('node:test');
const assert = require('node:assert/strict');
const { browserOpties, geenBrowser, laadScherm, letOpFouten, startServer, stop, wachtOpRust, wachtTot, pasAppAdres } = require('./helper');
const fs = require('fs');
const os = require('os');
const path = require('path');

/* Een browser die er ECHT is; zie laadScherm() in test/helper.js voor wat
   hier tweeendertig keer misging. */
const pw = laadScherm();

async function api(base, pad, body) {
  const r = await fetch(base + pad, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body) });
  return r.json();
}

/* Eén lid, één telefoon. De intake wordt op de STATUS gemockt en niet met
   `onbGate.hidden = true`: dat laatste is een wedloop met een serveraanroep die
   de poort even later gewoon weer opent (uitgezocht in test/appmenu.e2e.js). */
let teller = 0;
async function metLid(fn) {
  const merk = ++teller;
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-grammatica-'));
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  let browser;
  try {
    const reg = await api(base, '/api/auth/register', { name: 'Grammatica Lid',
      email: 'gram' + process.pid + merk + '@x.nl', phone: '0612345799',
      password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
    assert.ok(reg.token, 'lid-registratie geeft een token');
    browser = await pw.chromium.launch(browserOpties(pw));
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.route('**/api/onboarding/status', (r) => r.fulfill({
      status: 200, contentType: 'application/json', body: JSON.stringify({ klaar: true }) }));
    await ctx.addInitScript((t) => {
      try {
        localStorage.setItem('rtg_member_token', t);
        localStorage.setItem('rtg_lang', 'nl');
        localStorage.setItem('rtg_cookieinfo_v1', '1');
        localStorage.setItem('rtg_office_token', t);
      } catch (e) {}
    }, reg.token);
    const page = await ctx.newPage();
    letOpFouten(page, []);
    await page.goto(await pasAppAdres(base, reg.token), { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('body[data-rtg-adaptive-ready="true"] .ds-edge--gast .ds-edge__mond', { timeout: 20000 });
    await page.waitForFunction(() => window.RTGCommand && window.RTGCommand.actief && window.RTGCommand.actief(),
      null, { timeout: 20000 });
    await page.waitForFunction(() => !!(window.RTGGrammatica && window.RTGGewicht && window.RTGRail),
      null, { timeout: 20000 });
    await fn(page, base);
  } finally {
    if (browser) await browser.close();
    await stop(child);
  }
}

/* De proefhandelingen, aangemeld zoals een afnemer dat doet. `zwaar` schrijft
   naar window.__gedaan, zodat de toets kan zien of hij is gedraaid EN met welke
   reden. */
async function zetProef(page, wat) {
  await page.evaluate((soort) => {
    window.__gedaan = null;
    window.__ongedaan = 0;
    const A = window.RTGAdaptief;
    const basis = { telefoon: ['balk', 'lade'], tablet: ['werkbalk'], bureau: ['werkbalk'] };
    if (soort === 'zwaar') {
      A.declareer(Object.assign({ id: 'proef.zwaar', naam: 'Salarissen exporteren', label: 'S',
        gewicht: 'zwaar', doe: (x) => { window.__gedaan = x; } }, basis));
      A.context({ bron: 'proef', titel: 'Proef', acties: ['proef.zwaar'],
        staat: { 'proef.zwaar': { bevestiging: { watGebeurt: '10.000 salarissen.', omvang: '10.000 regels' } } },
        rail: [{ sleutel: 'p', tekst: 'Opgeslagen', teken: '✓', staat: 'rustig',
          uitleg: ['Bewaard om 02:47.', 'Herstel beschikbaar.'] }] });
      return;
    }
    if (soort === 'terug') {
      A.declareer(Object.assign({ id: 'proef.terug', naam: 'Archiveren', label: 'A',
        gewicht: 'terug', doe: () => { window.__gedaan = 'weg'; } }, basis));
      A.context({ bron: 'proef', titel: 'Proef', acties: ['proef.terug'],
        staat: { 'proef.terug': { ongedaan: () => { window.__ongedaan++; } } }, rail: [] });
      return;
    }
    if (soort === 'dicht') {
      A.declareer(Object.assign({ id: 'proef.licht', naam: 'Vet', label: 'B', gewicht: 'licht',
        doe: () => { window.__gedaan = 'vet'; } }, basis));
      A.declareer(Object.assign({ id: 'proef.dicht', naam: 'Extern delen', label: 'E', gewicht: 'bewust',
        verhinderd: { reden: 'Extern delen is uitgeschakeld omdat dit stuk als Vertrouwelijk is geclassificeerd.',
          bron: 'classificatie' },
        doe: () => { window.__gedaan = 'extern'; } }, basis));
      A.context({ bron: 'proef', titel: 'Memo', acties: ['proef.licht', 'proef.dicht'], rail: [] });
    }
  }, wat);
  await page.waitForSelector('#rtgCommand .cmd-balk[data-zone="acties"]', { state: 'attached', timeout: 10000 });
  await require('./helper').edgeActies(page);
}

/* Omhoog trekken, met echte aanwijzerinvoer. Elke trap krijgt zijn eigen pagina:
   Playwright's virtuele muis doet na één sleep-met-vangst niet meer mee, en een
   toets die daardoor zakt zegt iets over de toetsdriver en niets over het
   product. */
async function trek(page, hoogte) {
  // De geopende actielaag vervangt de compacte Edge. Sluit die via de echte
  // bediening voordat het gebaar op de compacte balk begint.
  await page.keyboard.press('Escape');
  await wachtOpStilVak(page, '.ds-edge--gast .ds-edge__mond');
  /* Omhoog trekken OPENT een laag -- een lade bij een kleine trek, de taakmodus
     bij een grote. Wachten tot die laag er staat is de toestand waar elke
     aanroeper daarna over beweert; wachtOpRust keert terug voordat er iets is
     opengegaan, want tot dat moment verandert er niets. Wacht op de JUISTE
     laag en herhaal de echte aanwijzerinvoer een keer wanneer een zwaar
     belaste browserrunner de eerste sleep niet aan de pagina bezorgt. */
  const selector = hoogte >= 150 ? '.rtg-laag-taak.open' : '.rtg-laag-lade.open';
  for (let poging = 0; poging < 2; poging++) {
    const b = await page.locator('.ds-edge--gast .ds-edge__mond').boundingBox();
    await page.mouse.move(b.x + b.width * 0.62, b.y + b.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width * 0.62, b.y - hoogte, { steps: 12 });
    await page.mouse.up();
    try {
      await page.waitForSelector(selector, { timeout: 10000 });
      return;
    } catch (e) {
      if (poging === 1) throw e;
    }
  }
}

/* Wacht tot een doel echt stil ligt voordat een tijdgebaar begint. De balk kan
   bij het openen of na bladactiviteit nog in- of uitschuiven; een aanwijzer die
   op het oude vak blijft staan veroorzaakt dan pointerleave en annuleert juist
   de lange druk die de toets wil meten. */
async function wachtOpStilVak(page, selector) {
  await wachtTot(page, (sel) => {
    const el = document.querySelector(sel);
    if (!el) return false;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    const vak = [r.x, r.y, r.width, r.height].map((n) => Math.round(n * 10) / 10).join(':');
    const vorig = window.__rtgStilVak;
    if (!vorig || vorig.selector !== sel || vorig.vak !== vak) {
      window.__rtgStilVak = { selector: sel, vak: vak, gelijk: 0 };
      return false;
    }
    vorig.gelijk++;
    return vorig.gelijk >= 2;
  }, selector, { ms: 10000, polling: 120, wat: 'een stil doelvlak voor de lange druk' });
}

test('de grammatica', { skip: geenBrowser(pw), concurrency: false }, async (t) => {

  await t.test('de Trust Rail staat boven het dock en is een ingang, geen mededeling', async () => {
    /* DE MUTATIE: laat rail.js het onderdeel als <span> tekenen in plaats van als
       <button> wanneer er uitleg is. Dan staat de toestand er wel en is de
       verklaring erachter onbereikbaar -- precies de statusbalk die dit niet moest
       worden. */
    await metLid(async (page) => {
      await zetProef(page, 'zwaar');
      await page.keyboard.press('Escape');
      /* EERST STILSTAND, DAN PAS METEN. De rail schuift in beeld; wie tijdens
         die beweging meet, vangt hem halverwege -- onder runnerbelasting stond
         hij op het meetmoment op 824 terwijl het dock op 796 begint, en zakte
         deze bewering over een rail die een tel later gewoon goed stond. De
         wacht is op STILSTAND (twee gelijke metingen na elkaar), niet op de
         bewering zelf: een rail die blijvend onder het dock hangt, zakt nog
         steeds. */
      await page.waitForFunction(() => {
        const el = document.querySelector('#rtgCommand .cmd-rail');
        if (!el) return false;
        const y = el.getBoundingClientRect().y;
        if (window.__railVorig === y) return true;
        window.__railVorig = y; return false;
      }, null, { timeout: 8000, polling: 250 });
      const rail = await page.locator('#rtgCommand .cmd-rail').boundingBox();
      const dock = await page.locator('.ds-edge--gast .ds-edge__mond').boundingBox();
      assert.ok(rail && dock, 'rail en dock horen allebei te staan');
      assert.ok(Math.round(rail.y + rail.height) <= Math.round(dock.y) + 1,
        'de rail hoort boven het dock te staan (' + Math.round(rail.y) + ' vs ' + Math.round(dock.y) + ')');
      assert.ok(Math.round(dock.y + dock.height) <= 845, 'en het dock onderaan het scherm');

      await page.locator('#rtgCommand .cmd-rail .rail-deel').first().click();
      await page.waitForSelector('.rtg-laag-lade.open', { timeout: 8000 });
      const uitleg = await page.locator('.rail-uitleg').allTextContents();
      assert.ok(uitleg.join(' ').includes('02:47'), 'de uitleg hoort de gemeten stand te tonen: ' + uitleg);
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('.rtg-laag'), null, { timeout: 8000 });
    });
  });

  await t.test('een zware handeling gaat niet met één tik, en vasthouden geeft de reden mee', async () => {
    /* DE HELE TRAP IN EEN TOETS: tikken opent een lade in plaats van te draaien,
       de knop blijft uit tot er een reden staat, vasthouden maakt hem af, en wat
       de handeling ontvangt is die reden.

       DE MUTATIE: zet `vraagt: false` op `zwaar` in grammatica.js -- dan draait
       hij op de eerste tik en zakt deze toets op __gedaan. */
    await metLid(async (page) => {
      await zetProef(page, 'zwaar');
      await page.locator('.rtg-adaptive-controls .cmd-actie[data-cap="proef.zwaar"]').click();
      await page.waitForSelector('.rtg-laag-lade.open', { timeout: 8000 });
      assert.equal(await page.evaluate(() => window.__gedaan), null,
        'een tik hoort een zware handeling nog niet te draaien');

      assert.equal(await page.locator('.gw-reden').count(), 1, 'er hoort om een reden gevraagd te worden');
      assert.ok(await page.locator('.vh-knop').isDisabled(), 'zonder reden hoort de knop uit te staan');
      await page.locator('.gw-reden').fill('Jaarafsluiting, gevraagd door Finance.');
      assert.ok(!(await page.locator('.vh-knop').isDisabled()), 'met een reden hoort hij aan te gaan');

      /* Eerst een korte druk: die hoort NIET af te gaan, maar ook geen
         mislukking te zijn -- de knop biedt de tweede weg aan. */
      await page.locator('.vh-knop').hover();
      await page.mouse.down();
      await wachtOpRust(page);
      await page.mouse.up();
      await wachtOpRust(page);
      assert.equal(await page.evaluate(() => window.__gedaan), null, 'een korte druk mag niet afgaan');
      assert.ok(await page.locator('.vh-knop.tweede').count() > 0,
        'een korte druk hoort de tweede weg aan te bieden');

      /* HIER IS DE TIJD HET GEBAAR ZELF: vasthouden duurt nu eenmaal. Maar de
         toets hoeft niet te gokken HOE lang -- shared/adaptief/vasthoud.js zet
         de knop op `.af` zodra de druk vol is, en dat is het moment om los te
         laten. Zo blijft het een echte lange druk en toch een wacht op een
         toestand: gaat de drempel ooit omhoog, dan wacht deze toets gewoon
         langer in plaats van te zakken. */
      await page.locator('.vh-knop').hover();
      await page.mouse.down();
      await wachtTot(page, () => !!document.querySelector('.vh-knop.af'), null, { ms: 15000 });
      await page.mouse.up();
      /* Bevestigd, en dan gaat de lade dicht -- met een animatie. wachtOpRust
         telt stilte en die is er al voordat hij weg is; dan telt de bewering
         onderaan nog een lade. Wachten tot hij ECHT weg is. */
      await page.waitForFunction(() => !!(window.__gedaan && window.__gedaan.bevestigd)
        && document.querySelectorAll('.rtg-laag').length === 0, null, { timeout: 15000 });
      const gedaan = await page.evaluate(() => window.__gedaan);
      assert.ok(gedaan && gedaan.bevestigd === true, 'vasthouden hoort hem af te maken: ' + JSON.stringify(gedaan));
      assert.match(gedaan.reden, /Finance/, 'en de reden hoort mee te gaan');
      assert.equal(await page.locator('.rtg-laag').count(), 0, 'de lade hoort daarna dicht te zijn');
    });
  });

  await t.test('ongedaan maken staat in de rail en werkt', async () => {
    /* ONGEDAAN VOOR BEVESTIGEN. Een `terug`-handeling gebeurt meteen; de weg
       terug staat in de rail, op de plek waar je de toestand van je werk toch al
       leest.

       DE MUTATIE: laat naMelding() in gewicht.js niets doen. De handeling gebeurt
       dan nog steeds, maar er is geen weg terug -- en dat is precies het soort
       verlies dat je op een scherm niet ziet. */
    await metLid(async (page) => {
      await zetProef(page, 'terug');
      await page.locator('.rtg-adaptive-controls .cmd-actie[data-cap="proef.terug"]').click();
      await wachtOpRust(page);
      assert.equal(await page.evaluate(() => window.__gedaan), 'weg', 'terug hoort meteen te gebeuren');
      await page.waitForSelector('#rtgCommand .rail-ongedaan', { timeout: 8000 });
      await page.locator('#rtgCommand .rail-ongedaan').click();
      await wachtOpRust(page);
      assert.equal(await page.evaluate(() => window.__ongedaan), 1, 'de weg terug hoort te werken');
      assert.equal(await page.locator('#rtgCommand .rail-ongedaan').count(), 0,
        'en daarna hoort de melding weg te zijn');
    });
  });

  await t.test('een verhinderde handeling geeft zijn reden en draait niet', async () => {
    /* DE SIGNATUUR VAN DIT HUIS: geen grijze knop zonder uitleg.

       DE MUTATIE: haal `if (!mag(id)) return false;` uit doe() in register.js, of
       laat balkknop.js een verhinderde handeling gewoon uitvoeren. */
    await metLid(async (page) => {
      await zetProef(page, 'dicht');
      const knop = page.locator('.rtg-adaptive-controls .cmd-actie[data-cap="proef.dicht"]');
      assert.match(await knop.getAttribute('class'), /verhinderd/);
      assert.match(await knop.getAttribute('aria-label'), /niet beschikbaar/,
        'de stand hoort in de toegankelijke naam te staan');
      assert.equal(await knop.getAttribute('aria-disabled'), null,
        'hij hoort bedienbaar te blijven, anders is de uitleg onbereikbaar');

      await knop.click();
      await page.waitForSelector('.rtg-laag-lade.open', { timeout: 8000 });
      assert.match(await page.locator('.wm-reden').textContent(), /Vertrouwelijk/,
        'de reden hoort er in gewone taal te staan');
      assert.match(await page.locator('.wm-bron').textContent(), /Classificatie/,
        'en de bron erbij');
      assert.equal(await page.evaluate(() => window.__gedaan), null,
        'een verhinderde handeling hoort niet te draaien');
    });
  });

  await t.test('lang drukken legt uit, ook op een handeling die het wél doet', async () => {
    /* EEN GEBAAR, EEN BETEKENIS. Dit was tijdens het bouwen een keer stuk: lang
       drukken opende de uitgebreide lade, en dat is de betekenis van omhoog
       trekken.

       DE MUTATIE: zet in balkknop.js de lange druk terug op openLade(). */
    await metLid(async (page) => {
      await zetProef(page, 'dicht');
      const selector = '.rtg-adaptive-controls .cmd-actie[data-cap="proef.licht"]';
      await wachtOpStilVak(page, selector);
      const doos = await page.locator(selector).boundingBox();
      await page.mouse.move(doos.x + doos.width / 2, doos.y + doos.height / 2);
      await page.mouse.down();
      /* VASTHOUDEN TOT DE UITLEG KOMT, en niet tot het scherm stil is. De drempel
         in shared/adaptief/balkknop.js staat op 480 ms; wachtOpRust keert al na
         een fractie daarvan terug, want er verandert nog niets -- en dan is de
         lange druk een tik geworden en gaat uitleg() nooit af. De lade die
         verschijnt IS het bewijs dat de druk lang genoeg was; verzet iemand de
         drempel, dan wacht deze toets langer in plaats van te zakken. */
      await page.waitForSelector('.rtg-laag-lade.open', { timeout: 8000 });
      await page.mouse.up();
      assert.equal((await page.locator('.lg-titel').textContent()).trim(), 'Vet');
      assert.match(await page.locator('.wm-belofte').textContent(), /meteen/,
        'de uitleg hoort te zeggen wat de handeling weegt');
      assert.equal(await page.evaluate(() => window.__gedaan), null,
        'lang drukken mag niets veranderen');
    });
  });

  await t.test('de orb stelt voor wat hier kan, inclusief wat hier niet kan', async () => {
    /* De orb mag voorstellen; wat er gebeurt loopt langs dezelfde weg. Een
       verhinderde handeling staat er juist WEL bij -- "kan ik dit hier?" met als
       antwoord stilte is de vraag die deze laag moest oplossen.

       DE MUTATIE: filter in orb.js de verhinderde handelingen weg. */
    await metLid(async (page) => {
      await zetProef(page, 'dicht');
      await page.keyboard.press('Escape');
      const selector = '.ds-edge--gast .ds-edge__mond';
      /* De orb staat in dezelfde inschuivende balk als de actieknoppen. Onder
         runnerbelasting kon hij tussen boundingBox() en pointerdown nog een
         paar pixels opschuiven, waardoor de lange druk naast de knop begon en
         de lade vanzelfsprekend niet openging. Meet pas nadat het raakvlak net
         als bij de handeling hierboven echt stil ligt. */
      await wachtOpStilVak(page, selector);
      const orb = await page.locator(selector).boundingBox();
      await page.mouse.move(orb.x + orb.width / 2, orb.y + orb.height / 2);
      await page.mouse.down();
      // ook hier is de tijd het gebaar: vasthouden tot de orb zijn voorstel opent
      /* GAAT DE LADE NIET OPEN, DAN ZEGT DE MELDING WAAROM NIET. Deze bewering
         zakte in CI zonder een spoor: "Timeout 8000ms" zegt niet of de orb er
         niet was, de laag niet was aangehaakt (m._orb), of de lade wel bestond
         maar niet open ging. Lokaal is hij niet betrouwbaar te reproduceren --
         dezelfde ronde geeft hier per keer een andere uitkomst onder belasting --
         dus hoort de diagnose in de toets zelf, net als bij samen.test.js. */
      try { await page.waitForSelector('.rtg-laag-lade.open', { timeout: 8000 }); }
      catch (e) {
        console.error('[orb-diagnose] ' + JSON.stringify(await page.evaluate(() => {
          const m = document.querySelector('#rtgCommand .cmd-mondknop');
          const r = m ? m.getBoundingClientRect() : null;
          return { mond: !!m, orbHaak: m ? !!m._orb : null,
            zicht: r ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } : null,
            lade: !!document.querySelector('.rtg-laag-lade'),
            openKlasse: !!document.querySelector('.rtg-laag-lade.open'),
            venster: { w: innerWidth, h: innerHeight } };
        })));
        throw e;
      }
      await page.mouse.up();
      const kopjes = await page.locator('.lg-kopje').allTextContents();
      assert.deepEqual(kopjes, ['Dit kan hier', 'Dit kan hier niet']);
      const rijen = (await page.locator('.rtg-laag .lg-rij').allTextContents()).join(' ');
      assert.match(rijen, /Vet/);
      assert.match(rijen, /Extern delen/, 'wat niet kan hoort er ook te staan');
    });
  });

  await t.test('een kleine veeg omhoog geeft het uitgebreide gereedschap', async () => {
    /* DE MUTATIE: zet EERSTE in diepte.js op 400. De veeg haalt de drempel dan
       nooit en het gebaar bestaat niet meer. */
    await metLid(async (page) => {
      await zetProef(page, 'dicht');
      await trek(page, 60);
      assert.equal(await page.locator('.rtg-laag-lade.open').count(), 1,
        'een kleine veeg hoort de lade te openen');
    });
  });

  await t.test('een laag die in hetzelfde beeldje wordt vervangen, gaat niet alsnog open', async () => {
    /* DE MUTATIE: haal de toets op huidig uit de requestAnimationFrame in lagen.js.
       De vervangen lade krijgt dan alsnog 'open' en er staan er twee. */
    await metLid(async (page) => {
      const open = await page.evaluate(() => new Promise((klaar) => {
        window.RTGLagen.lade({ titel: 'Eerste', inhoud: 'een' });
        window.RTGLagen.lade({ titel: 'Tweede', inhoud: 'twee' });
        requestAnimationFrame(() => requestAnimationFrame(() => klaar(
          [...document.querySelectorAll('.rtg-laag-lade.open .lg-titel')].map(x => x.textContent))));
      }));
      assert.deepEqual(open, ['Tweede']);
    });
  });

  await t.test('een trage veeg telt niet ook als lang drukken', async () => {
    /* DE MUTATIE: haal de pointermove uit orb.js. De klok loopt dan door en opent
       een lade terwijl de vinger nog sleept. */
    await metLid(async (page) => {
      await zetProef(page, 'dicht');
      await page.keyboard.press('Escape');
      await wachtOpStilVak(page, '.ds-edge--gast .ds-edge__mond');
      const b = await page.locator('.ds-edge--gast .ds-edge__mond').boundingBox();
      const x = b.x + b.width * 0.62, y = b.y + b.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x, y - 20, { steps: 4 });
      const voor = await page.evaluate(() => new Promise((klaar) => setTimeout(() => klaar(
        { haak: !!document.querySelector('.ds-edge--gast .ds-edge__mond')._orb, laden: document.querySelectorAll('.rtg-laag').length }),
        window.RTGGrammatica.DREMPELS.lang + 300)));
      await page.mouse.up();
      assert.deepEqual(voor, { haak: true, laden: 0 });
    });
  });

  await t.test('verder omhoog geeft de volledige werkmodus', async () => {
    /* DE TWEEDE TRAP TOONT DEZELFDE HANDELINGEN, met hun groepen en ruimte. Zou
       hij iets anders tonen, dan is het geen diepte maar een tweede menu.

       DE MUTATIE: haal setPointerCapture uit diepte.js. De meting stopt dan op de
       rand van de balk en de tweede trap is niet te halen -- de fout die hier
       tijdens het bouwen zat. */
    await metLid(async (page) => {
      await zetProef(page, 'dicht');
      await trek(page, 220);
      assert.equal(await page.locator('.rtg-laag-taak.open').count(), 1,
        'verder omhoog hoort de werkmodus te openen');
      const rijen = (await page.locator('.rtg-laag .lg-rij').allTextContents()).join(' ');
      assert.match(rijen, /Vet/, 'met dezelfde handelingen erin');
    });
  });

  await t.test('tijdens het werk wijkt de chrome, maar het dock blijft staan', async () => {
    /* De eerste zin van deze grammatica is dat je duim zijn werk onderaan vindt.
       Een dock dat verdwijnt zodra je leest, breekt precies die zin.

       DE MUTATIE: zet in grammatica.css .cmd-balk[data-bezig="1"] op
       transform:translateY(100%). */
    await metLid(async (page) => {
      await zetProef(page, 'zwaar');
      /* DE HELE METING IN DE PAGINA, EN IN EEN FRAME. `bezig` is namelijk geen
         stand maar een VENSTER: diepte.js zet data-bezig en ruimt hem 1400ms na
         de laatste beweging zelf weer op (RUST). Hier stonden vier tot vijf
         Playwright-heenreizen binnen dat venster -- boundingBox, waitForFunction,
         boundingBox, isVisible, boundingBox -- en niemand bepaalt hoe lang die
         duren. Op een belaste runner viel de laatste meting NA de 1400ms, stond
         de rail alweer open, en zakte de toets: in CI aan de dock-kant (854 tegen
         796), lokaal onder belasting aan de rail-kant. Twee gezichten van
         hetzelfde gat, en allebei een verzonnen storing over een dock dat
         gewoon blijft staan.

         Dus: voor, de aanzet en na worden binnen de pagina gelezen, en de twee
         eindmetingen komen uit hetzelfde frame. Geen enkele heenreis valt nog
         binnen het venster, en de toets meet weer wat hij beweert te meten. */
      const meting = await page.evaluate(async () => {
        const balk = () => document.querySelector('.ds-edge--gast .ds-edge__mond');
        const rail = () => document.querySelector('#rtgCommand .cmd-rail');
        const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
        const ingezakt = (r) => !r || r.height < 6 || r.width === 0 ||
          getComputedStyle(rail()).visibility === 'hidden';

        const voor = balk().getBoundingClientRect().y;
        /* BEZIG IS EEN VENSTER VAN 1400ms, EN DAT WERD EEN KEER AANGEZET TERWIJL
           ER TOT TIEN SECONDEN OP GEWACHT WERD. diepte.js r.178 ruimt data-bezig
           zelf op RUST ms na de LAATSTE beweging; duurt het inzakken op een
           belaste runner langer dan dat, dan valt het venster dicht, komt de rail
           terug en verschuift het dock -- terwijl er niets mis is.

           Dat is niet theoretisch: 445c9c93 haalde de heenreizen al uit het
           venster en het bleef zakken (CI 2 september 2026, 854 tegen 796). Met
           een kunstmatig trage runner van 1800ms is het hier gereproduceerd, en
           dan zakt de RAIL-kant -- de twee gezichten die hierboven al benoemd
           stonden.

           De reparatie is niet meer tijd maar het venster LEVEND HOUDEN zolang
           je meet, en dat is ook wat het meet: wie blijft bewegen, blijft bezig.
           Een echte gebruiker die leest of scrollt houdt hem net zo open. De
           bewering verandert dus niet -- alleen de aanname dat inzakken binnen
           1400ms lukt, en die was nergens op gebaseerd. */
        window.RTGDiepte.bezig();
        const grens = performance.now() + 10000;
        let r = rail() && rail().getBoundingClientRect();
        while (!ingezakt(r) && performance.now() < grens) {
          await frame();
          window.RTGDiepte.bezig();
          r = rail() && rail().getBoundingClientRect();
        }
        /* Hetzelfde frame: het dock en de rail worden naast elkaar gelezen. */
        return { voor: voor, na: balk().getBoundingClientRect().y, railIn: ingezakt(r) };
      });
      assert.equal(Math.round(meting.voor), Math.round(meting.na), 'het dock hoort te blijven staan');
      assert.ok(meting.railIn, 'de rail hoort in te zakken');
    });
  });

  await t.test('een tweede product spreekt dezelfde taal', async () => {
    /* "Ik wissel van RTG-product en de bediening voelt nog steeds bekend" is de
       zevende zin, en die is pas iets waard als er een tweede product is. RTG
       Bestanden draagt dezelfde lagen als RTG Office, zonder dat die twee iets
       van elkaar weten.

       DE MUTATIE: haal de adaptief-scripts uit apps/bestanden.html. */
    await metLid(async (page, base) => {
      await page.evaluate(() => window.RTGCommand.open('/apps/bestanden.html', 'Bestanden'));
      await page.waitForSelector('#rtgCommand .ds-command-pane.actief iframe', { timeout: 20000 });
      const frame = page.frameLocator('#rtgCommand .ds-command-pane.actief iframe');
      await frame.locator('body').waitFor({ timeout: 20000 });
      await frame.locator('body').evaluate(() => new Promise((resolve, reject) => {
        const einde = Date.now() + 20000;
        const kijk = () => {
          if (window.RTGAdaptiefLeer && window.RTGGrammatica && window.RTGAdaptief && window.RTGLagen) return resolve();
          if (Date.now() >= einde) return reject(new Error('adaptieve taal is niet geladen'));
          setTimeout(kijk, 25);
        };
        kijk();
      }));
      const heeft = await page.evaluate(() => {
        const f = document.querySelector('#rtgCommand .ds-command-pane.actief iframe');
        const w = f && f.contentWindow;
        return w ? { leer: !!w.RTGAdaptiefLeer, gram: !!w.RTGGrammatica,
          register: !!w.RTGAdaptief, lagen: !!w.RTGLagen } : null;
      });
      assert.deepEqual(heeft, { leer: true, gram: true, register: true, lagen: true },
        'RTG Bestanden hoort dezelfde taal te dragen als RTG Office');
    });
  });
});
