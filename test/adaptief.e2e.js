/* DE ADAPTIEVE LAAG IN EEN ECHTE BROWSER. De regels staan in ADAPTIEF.md,
   de statische kant in test/adaptief.test.js.

   WAAROM DIT NAAST DIE TOETS BESTAAT. Dat een declaratie een telefoonvorm noemt,
   is te lezen uit de bron. Of die vorm ook op het scherm belandt, of een tik erop
   in het werkblad AANKOMT, en of de balk binnen de schermbreedte blijft, is dat
   niet -- dat zijn drie dingen die alleen een echt scherm kan zeggen, en alle
   drie zijn ze hier tijdens het bouwen fout geweest:

   1. de balk werd 1099px breed op een scherm van 390 (de min-width-keten brak),
      waardoor Rahul buiten beeld stond en de overloop nooit aansprong;
   2. het anker en de ⋯-knop stonden zichtbaar terwijl de code ze verborg (een
      klasse met display wint van [hidden]);
   3. een tik op "vet" in het BOVENdocument deed niets, want het werkblad-frame
      had de focus verloren en had daarmee geen selectie meer.

   Draait alleen waar Playwright met een passende browser staat; anders
   overgeslagen. Draai: npm run e2e */
const test = require('node:test');
const assert = require('node:assert/strict');
const { laadScherm, startServer, maakBetaaldRtgTestaccount, stop, letOpFouten, browserOpties, geenBrowser, wachtOpRust, pasAppAdres } = require('./helper');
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

/* Eén lid, één server, en een venster op de maat die je meten wil. De intake
   wordt op de STATUS gemockt en niet met `onbGate.hidden = true`: dat laatste is
   een wedloop met een serveraanroep die de poort even later gewoon weer opent
   (zie test/appmenu.e2e.js, waar dat is uitgezocht). */
async function metLid(breedte, hoogte, fn) {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-adaptief-'));
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  let browser;
  try {
    const reg = await api(base, '/api/auth/register', { name: 'Adaptief Lid',
      email: 'adaptief' + process.pid + breedte + '@x.nl', phone: '0612345799',
      password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
    assert.ok(reg.token, 'lid-registratie geeft een token');
    maakBetaaldRtgTestaccount(TMP, 'adaptief' + process.pid + breedte + '@x.nl');

    browser = await pw.chromium.launch(browserOpties(pw));
    const ctx = await browser.newContext({ viewport: { width: breedte, height: hoogte } });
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
    const fouten = letOpFouten(page, []);
    await page.goto(await pasAppAdres(base, reg.token), { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#rtgCommand', { timeout: 20000 });
    await page.waitForFunction(() => window.RTGCommand && window.RTGCommand.actief && window.RTGCommand.actief(),
      null, { timeout: 20000 });
    await fn(page, base, fouten);
  } finally {
    if (browser) await browser.close();
    await stop(child);
  }
}

/* Office openen als werkblad en er een tekstdocument in maken. Dit is de enige
   afnemer die vandaag aangesloten is (ADAPTIEF.md), en daarmee het bewijs dat de
   keten werkt: declaratie -> brug -> balk -> terug het frame in. */
async function metDocument(page, fn) {
  await page.evaluate(() => window.RTGCommand.open('/apps/office.html', 'Documenten'));
  await page.waitForSelector('#rtgCommand .ds-command-pane.actief iframe', { timeout: 20000 });
  const fr = page.frameLocator('#rtgCommand .ds-command-pane.actief iframe');
  const drive = fr.locator('#rtdVoorzijde [data-rtd-diep="lijst"]').first();
  await fr.locator('#rtdVoorzijde [data-rtd-diep="lijst"]:visible,.office-sjablonen summary:visible').first().waitFor();
  if (await drive.isVisible()) await drive.click();
  await fr.locator('.office-sjablonen summary').click();
  await fr.locator('text=Zakelijke brief').first().waitFor({ timeout: 25000 });
  await fr.locator('text=Zakelijke brief').first().click();
  await page.waitForSelector('#rtgCommand .cmd-balk[data-zone="acties"]', { state: 'attached', timeout: 20000 });
  await require('./helper').edgeActies(page);
  await fn(fr);
}

/* De hele selectie van één blok, in het frame. Playwright's eigen selectiehulp
   werkt niet op contenteditable in een frame, dus wordt het bereik hier gezet --
   met de gebeurtenis erbij, want daar hangt de melding aan. */
async function selecteerAlles(fr) {
  await fr.locator('#tekst').click();
  await fr.locator('#tekst').evaluate((vel) => {
    const r = document.createRange();
    r.selectNodeContents(vel.querySelector('p,h1,h2,div') || vel);
    const s = document.getSelection();
    s.removeAllRanges(); s.addRange(r);
    document.dispatchEvent(new Event('selectionchange'));
  });
}

test('de contextuele schilbalk', { skip: geenBrowser(pw), concurrency: false }, async (t) => {

  await t.test('het Edge-paneel biedt alle werelden van de bestaande bank', async () => {
    /* WAT DIT MEET. De balk zei "Kies een wereld" -- een zin, geen bediening --
       en de enige weg naar een wereld liep via de lade: twee handelingen voor het
       enige wat dat scherm te doen heeft.

       DE MUTATIE: laat werelditems() in shared/adaptief/balk.js een lege lijst
       teruggeven. De zone valt dan terug op de bladenrij en deze toets zakt op
       nul handelingen. */
    await metLid(390, 844, async (page) => {
      await page.waitForSelector('#rtgCommand .cmd-balk[data-zone="acties"]', { state: 'attached', timeout: 20000 });
  await require('./helper').edgeActies(page);
      const acties = page.locator('.rtg-adaptive-controls .cmd-actie');
      assert.ok(await acties.count() >= 1, 'de werelden horen als knop in de balk te staan');
      /* HIER STOND /RTG/i, EN DAT WAS EEN PROXY DIE VERLIEP. De werelden heetten
         ROS, RTG Kantoor en RTFoundation, dus "er zit RTG in" leek een goede
         manier om te zeggen dat de knoppen hun eigen naam dragen. Sinds
         WERELDEN.md heten ze LivingOS, WorkOS, TravelOS en FoundationOS en zakte
         deze toets op een hernoeming in plaats van op een gebrek.

         Nu vergelijkt hij met de bank op DEZELFDE pagina: welke werelden er zijn
         weet het scherm zelf, en de balk hoort er niets anders van te maken. Dat
         overleeft de volgende hernoeming en meet meer dan eerst. */
      const namen = await acties.evaluateAll((els) => els.map((e) => (e.getAttribute('aria-label') || '').trim()));
      const inBank = await page.evaluate(() => {
        const nav = document.querySelector('#rtgCommand .cmd-nav');
        const uit = []; let sectie = '';
        for (const el of nav ? nav.children : []) {
          if (el.tagName !== 'BUTTON' && el.tagName !== 'A') { sectie = el.textContent.trim(); continue; }
          if (/wereld/i.test(sectie)) uit.push(el.textContent.trim());
        }
        return uit;
      });
      assert.ok(inBank.length >= 1, 'voorwaarde: de bank draagt werelden');
      assert.deepEqual(namen.filter((n) => inBank.includes(n)).sort(), [...inBank].sort(),
        'de balk draagt andere namen dan de bank: balk=' + namen.join(', ') + ' bank=' + inBank.join(', '));

      // en een tik erop opent het werkblad meteen -- geen tussenstap
      await acties.first().click();
      await page.waitForSelector('#rtgCommand .ds-command-pane', { timeout: 20000 });
    });
  });

  await t.test('elk raakvlak in de balk haalt de aanraakmaat', async () => {
    /* TOEGANKELIJK.md houdt 24x24 aan als harde poort; ADAPTIEF.md ontwerpt op
       44. Dit meet de echte doos op het scherm en niet de CSS-regel: een knop kan
       een min-height dragen en toch platgedrukt worden door zijn ouder.

       DE MUTATIE: zet .cmd-actie{min-width:24px;min-height:24px}. */
    await metLid(390, 844, async (page) => {
      await page.waitForSelector('#rtgCommand .cmd-balk[data-zone="acties"]', { state: 'attached', timeout: 20000 });
  await require('./helper').edgeActies(page);
      const dozen = await page.locator('.rtg-adaptive-controls .cmd-actie, .rtg-adaptive-bar button:visible')
        .evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.width, r.height]; }));
      assert.ok(dozen.length, 'er horen raakvlakken te staan');
      /* EEN HALVE PIXEL SPELING, EN WAAROM DAT DE POORT NIET BOT MAAKT.
         getBoundingClientRect geeft een KOMMAGETAL, en de opmaak van een andere
         Chromium-bouw kan op 43,99 uitkomen waar deze machine 44,00 meet -- dat
         gebeurde: lokaal haalden alle raakvlakken exact 44, in CI viel er een
         net onder en de melding las "44x47 is te klein". De ondergrens van
         TOEGANKELIJK.md is 24 en het ontwerp van ADAPTIEF.md mikt op 44; een
         honderdste pixel is geen verschil dat een duim voelt.

         De tanden blijven zitten: de mutatie hierboven (min-width op 24) zakt
         er met twintig pixels doorheen, niet met een halve. */
      const SPELING = 0.5;
      for (const [b, h] of dozen) {
        assert.ok(b >= 44 - SPELING && h >= 44 - SPELING,
          'een raakvlak van ' + Math.round(b * 100) / 100 + 'x' + Math.round(h * 100) / 100 + ' is te klein');
      }
    });
  });

  await t.test('de balk blijft binnen de schermbreedte, hoeveel handelingen er ook zijn', async () => {
    /* GEMETEN EN ECHT MISGEGAAN: met eenentwintig handelingen werd de balk 1099px
       breed op een scherm van 390. Geen foutmelding, geen schuifbalk (de body
       staat op overflow:hidden) -- alleen Rahul buiten beeld en een overloop die
       nooit aansprong, want in een balk van 1099px past alles.

       DE MUTATIE: haal `.cmd-balk{min-width:0}` uit adaptief.css. */
    await metLid(390, 844, async (page) => {
      await metDocument(page, async () => {
        const maat = await page.evaluate(() => {
          const b = document.querySelector('.rtg-adaptive-sheet');
          const r = document.querySelector('.rtg-adaptive-controls');
          const box = b.getBoundingClientRect();
          return { balk: box.width, links: box.left, rechts: box.right, venster: window.innerWidth,
            rijClient: r.clientWidth, rijScroll: r.scrollWidth,
            overflow: getComputedStyle(r).overflowX, pagina: document.documentElement.scrollWidth };
        });
        assert.ok(maat.balk > 0 && maat.links >= 0 && maat.rechts <= maat.venster + 1,
          'de balk is ' + maat.balk + 'px op een venster van ' + maat.venster);
        assert.ok(maat.pagina <= maat.venster + 1, 'de pagina zelf loopt niet horizontaal over');
        // De goedgekeurde Edge laat meer acties binnen dezelfde rij swipen.
        // Bewijs ook dat de laatste actie werkelijk bereikbaar blijft.
        if (maat.rijScroll > maat.rijClient + 1) assert.match(maat.overflow, /auto|scroll/);
        const laatste = page.locator('.rtg-adaptive-controls button:visible').last();
        await laatste.scrollIntoViewIfNeeded();
        const raakvlak = await laatste.evaluate(e => {
          const r = e.getBoundingClientRect(), p = e.closest('.rtg-adaptive-controls').getBoundingClientRect();
          return { binnen: r.left >= p.left - 1 && r.right <= p.right + 1,
            raakbaar: e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) };
        });
        assert.ok(raakvlak.binnen && raakvlak.raakbaar, 'de laatste actie is na swipen zichtbaar en raakbaar');
      });
    });
  });

  await t.test('een selectie verandert de balk, en de handeling komt aan in het werkblad', async () => {
    /* DE KETEN IN EEN TOETS: office declareert, de brug brengt het omhoog, de balk
       tekent het, een tik gaat terug omlaag, en het document verandert.

       Dat laatste was stuk: een tik in het bovendocument haalt de focus uit het
       frame, en dan heeft document.execCommand geen selectie meer om vet te
       maken. De knop reageerde zichtbaar niet.

       DE MUTATIE: haal herstel() weg uit de doe() in apps/office/adaptief.js. */
    await metLid(390, 844, async (page) => {
      await metDocument(page, async (fr) => {
        const inRust = await page.locator('.rtg-adaptive-controls .cmd-actie')
          .evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
        assert.ok((await page.locator('.rtg-adaptive-sheet h2').textContent()).trim(),
          'het Edge-paneel benoemt de context');
        await page.keyboard.press('Escape');

        await page.keyboard.press('Escape');
        await selecteerAlles(fr);
        await require('./helper').edgeActies(page);
        try {
          await page.waitForFunction(() => {
            const b = document.querySelector('.rtg-adaptive-controls .cmd-actie');
            return b && /vet/i.test(b.getAttribute('aria-label') || '');
          }, null, { timeout: 10000 });
        } catch (error) {
          const boven = await page.evaluate(() => ({ context: window.RTGAdaptief && RTGAdaptief.context(),
            labels: [...document.querySelectorAll('.rtg-adaptive-controls .cmd-actie')].map((b) => b.getAttribute('aria-label')) }));
          const blad = await fr.locator('body').evaluate(() => ({ context: window.RTGAdaptief && RTGAdaptief.context(),
            selectie: String(document.getSelection()), collapsed: document.getSelection().isCollapsed,
            bereik: document.getSelection().rangeCount }));
          throw new Error(error.message + '\nboven=' + JSON.stringify(boven) + '\nblad=' + JSON.stringify(blad), { cause: error });
        }

        const bijSelectie = await page.locator('.rtg-adaptive-controls .cmd-actie')
          .evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
        assert.notDeepEqual(bijSelectie, inRust, 'een selectie hoort de balk te veranderen');
        assert.ok(/vet/i.test(bijSelectie[0] || ''), 'vet hoort vooraan te staan: ' + bijSelectie.join(', '));

        const voor = await fr.locator('#tekst').innerHTML();
        await page.locator('.rtg-adaptive-controls .cmd-actie').first().click();
        await wachtOpRust(page);
        const na = await fr.locator('#tekst').innerHTML();
        assert.notEqual(na, voor, 'een tik in de balk hoort het document te veranderen: ' + JSON.stringify(await page.evaluate(() => ({ rail: window.RTGRail && RTGRail.staat(), context: RTGAdaptief.context().bron }))));
        assert.ok(/<b>|<strong>/i.test(na), 'er hoort vette tekst te staan');
      });
    });
  });

  await t.test('wat niet in de balk past staat volledig in de lade, en die gaat met Escape dicht', async () => {
    /* PROGRESSIVE DISCLOSURE, EN DE VOORWAARDE ERBIJ: de lade draagt de VOLLEDIGE
       lijst en niet alleen de rest. Moeten onthouden of iets nou in de balk stond
       of erachter, is precies wat dit niet mag kosten.

       DE MUTATIE: laat openLade() alleen de weggevallen handelingen tonen. */
    await metLid(390, 844, async (page) => {
      await metDocument(page, async (fr) => {
        await page.keyboard.press('Escape');
        await selecteerAlles(fr);
        await require('./helper').edgeActies(page);
        const verwacht = await page.evaluate(() => RTGAdaptief.voorNu().map(x => x.id));
        const getoond = await page.locator('.rtg-adaptive-controls [data-cap]')
          .evaluateAll(els => els.map(x => x.dataset.cap));
        assert.ok(verwacht.length > 5, 'voorwaarde: meer handelingen dan in de vaste balk passen');
        assert.deepEqual(getoond, verwacht, 'het Edge-paneel draagt het volledige actuele aanbod');
        await page.keyboard.press('Escape');
        await page.waitForSelector('.rtg-adaptive-sheet', { state: 'hidden' });
      });
    });
  });

  await t.test('er ligt nooit meer dan EEN dominante laag tegelijk', async () => {
    /* Twee laden over elkaar is de vorm waarin een mens niet meer weet waar
       "terug" heen gaat, en dan verlaat hij het scherm in plaats van de laag.

       DE MUTATIE: haal `sluit(true)` uit bouw() in shared/adaptief/lagen.js. */
    await metLid(390, 844, async (page) => {
      await page.evaluate(() => {
        window.RTGLagen.lade({ titel: 'Een' });
        window.RTGLagen.paneel({ titel: 'Twee' });
        window.RTGLagen.taak({ titel: 'Drie' });
      });
      /* Drie lagen openen, en er hoort er ÉÉN over te blijven: de vorige worden
         weggeanimeerd. wachtOpRust telt stilte en die is er al vóórdat die
         animatie klaar is -- dan staan er nog drie. Wachten tot er nog één is,
         is de toestand die deze toets bedoelt. */
      await page.waitForFunction(() => document.querySelectorAll('.rtg-laag').length === 1,
        null, { timeout: 15000 });
      assert.equal(await page.locator('.rtg-laag').count(), 1, 'er hoort er precies één te staan');
      assert.equal(await page.locator('.rtg-laag[data-soort="taak"]').count(), 1, 'en dat is de laatste');
    });
  });

  await t.test('op een breed scherm staan de handelingen ook uitsluitend in Edge', async () => {
    /* Dezelfde capability, een andere presentatie: op bureau doen de werkbalk en
       het contextvlak van het scherm zelf dit werk, en een tweede rij knoppen
       onderin zou een tweede bediening naast een bestaande zijn.

       DE MUTATIE: haal het @media (min-width:1000px)-blok onderaan adaptief.css
       weg. */
    await metLid(1440, 900, async (page) => {
      await page.waitForSelector('#rtgCommand .cmd-bank', { state: 'visible', timeout: 20000 });
      assert.equal(await page.locator('#rtgCommand .cmd-acties:visible').count(), 0,
        'de contextzone hoort op een breed scherm niet zichtbaar te zijn');
    });
  });
});

test('een appblad heeft één scrollbaan en één Edge', { skip: geenBrowser(pw) }, async () => {
  /* Geld droeg in Command zijn eigen vaste standenbalk mee, terwijl de schil
     daaronder al de universele Edge tekende. De lokale balk blijft in de DOM
     als bron voor zijn echte handlers, maar is in het blad weg en wordt door
     de ene Edge bediend. Standalone verandert hierdoor niet. */
  await metLid(390, 844, async (page) => {
    await page.evaluate(() => window.RTGCommand.open('/apps/geld.html', 'Geld'));
    await page.waitForFunction(() => {
      const f = document.querySelector('#rtgCommand .ds-command-pane.actief iframe');
      const doc = f && f.contentDocument;
      return doc && doc.documentElement &&
        doc.documentElement.classList.contains('rtg-command-blad') && doc.querySelector('#standen');
    }, null, { timeout: 20000 });

    const voor = await page.evaluate(() => {
      const f = document.querySelector('#rtgCommand .ds-command-pane.actief iframe');
      const doc = f.contentDocument, balk = doc.querySelector('#standen');
      return {
        lokaleBalk: f.contentWindow.getComputedStyle(balk).display,
        inhoudRuimte: f.contentWindow.getComputedStyle(doc.querySelector('#inhoud')).paddingBottom
      };
    });
    assert.equal(voor.lokaleBalk, 'none', 'de ingebedde app tekent nog een tweede Edge');
    assert.ok(parseFloat(voor.inhoudRuimte) <= 84,
      'het werkblad reserveert meer dan de ene veilige Edge-inzet: ' + voor.inhoudRuimte);

    await page.evaluate(() => {
      window.scrollTo(0, 0);
      document.querySelector('#rtgCommand .ds-command-pane.actief iframe').contentWindow.scrollTo(0, 0);
    });
    await page.mouse.move(195, 420);
    await page.mouse.wheel(0, 500);
    await page.waitForFunction(() => {
      const f = document.querySelector('#rtgCommand .ds-command-pane.actief iframe');
      return f && f.contentWindow.scrollY > 0;
    }, null, { timeout: 5000 });
    const banen = await page.evaluate(() => ({
      ouder: window.scrollY,
      blad: document.querySelector('#rtgCommand .ds-command-pane.actief iframe').contentWindow.scrollY
    }));
    assert.equal(banen.ouder, 0, 'de appschil scrolt naast het actieve werkblad');
    assert.ok(banen.blad > 0, 'de inhoud van het actieve werkblad scrolt niet');

    await require('./helper').edgeActies(page);
    const acties = await page.locator('.rtg-adaptive-controls .rtg-adaptive-sheet-action')
      .evaluateAll((els) => els.map((el) => el.textContent.trim()));
    for (const naam of ['Overzicht', 'Betalen', 'Vooruit', 'Meer'])
      assert.ok(acties.includes(naam), naam + ' ontbreekt in de ene Edge: ' + acties.join(' | '));

    await page.locator('.rtg-adaptive-controls .rtg-adaptive-sheet-action', { hasText: 'Betalen' }).click();
    await page.waitForFunction(() => {
      const f = document.querySelector('#rtgCommand .ds-command-pane.actief iframe');
      return f && f.contentWindow.location.hash === '#betalen';
    }, null, { timeout: 5000 });
  });
});

test('een zelfstandige app gebruikt dezelfde normale Edge', { skip: geenBrowser(pw) }, async () => {
  await metLid(390, 844, async (page, base) => {
    await page.goto(base + '/apps/geld.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.ds-edge__balk', { state: 'attached', timeout: 20000 });
    await require('./lib/edge-uit').edgeUit(page);
    assert.ok(!['fixed', 'sticky'].includes(await page.locator('#standen').evaluate(el => getComputedStyle(el).position)),
      'de lokale standen vormen een tweede vaste balk');
    assert.equal(await page.locator('.rtg-edge-appslot:visible,.rtg-adaptive-bar:visible').count(), 0);
    assert.equal(await page.locator('.ds-edge__balk:visible').count(), 1);
    for (const actie of ['home', 'rahul', 'acties', 'menu']) {
      assert.equal(await page.locator('[data-ds-edge="' + actie + '"]:visible').count(), 1,
        actie + ' ontbreekt in de normale Edge');
    }
    const werelden = page.locator('.ds-edge__balk').getByRole('link', { name: 'Werelden', exact: true });
    assert.equal(await werelden.isVisible(), true);
    assert.equal(await werelden.getAttribute('href'), '/apps/wereld.html');
    await require('./helper').edgeActies(page);
    const acties = await page.locator('#dsEdgeBlad button').allTextContents();
    for (const naam of ['Overzicht', 'Betalen', 'Vooruit', 'Meer'])
      assert.ok(acties.some(t => t.trim() === naam), naam + ' ontbreekt achter Acties: ' + acties.join(' | '));
    await page.locator('#dsEdgeBlad').getByRole('button', { name: 'Betalen', exact: true }).click();
    await page.waitForFunction(() => location.hash === '#betalen', null, { timeout: 5000 });
  });
});
