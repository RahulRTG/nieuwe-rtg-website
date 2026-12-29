/* ============================================================================
   DE EDGE IS DE ENE BALK -- en wat hij overneemt, neemt hij ook MEE.

   Naast de Edge stonden op 135 van 291 schermen nog eigen vaste balken: de
   gedeelde app-kop `.ios-nav` op 108 schermen, de suitebalk en suitenavigatie
   van de sociale schermen op tien, de ops-navigatie van Travel op vier, de
   sociale commandobalk op drie, de statusstrook op een. Dat is dezelfde
   bediening twee keer, en op de smalle schermen kostte het de halve hoogte.

   Sinds `kern/../rtg-adaptive-edge-claim.js` claimt de Edge zo'n balk: hij
   krijgt `rtg-edge-owned-bar`, de CSS verbergt hem, en zijn knoppen worden
   geoogst naar het Edge-blad met hun eigen handlers. Deze toets bewaakt de drie
   dingen die daarbij fout kunnen gaan, en alle drie zijn ze een keer echt
   fout gegaan tijdens het bouwen:

   1. DE BALK IS WEG EN ZIJN KNOPPEN NIET. Verbergen zonder oogsten is een
      functie onbereikbaar maken; dat is geen opruiming maar een gebrek
      (ADAPTIEF.md: verbergen bestaat niet).
   2. DE RUIMTE GAAT MEE. `.comm` staat `position:fixed; inset:var(--suite-stack)`
      en werd door die 116px ook vrijgehouden van de casco-bovenbalk. De eerste
      versie zette die op nul, en toen liep de titel van Berichten onder de
      bovenbalk door. Nul was het verkeerde getal; de inzet van de Edge is het
      goede.
   3. DE GRENDEL: EEN NAAM IS GEEN BALK. `ios.js` plakte `ios-nav` ook op
      `header.ritkop` van rit.html, en rtg-aankomst-2026.css maakte daar een hero
      van 430px met een foto van (rit.html staat inmiddels op /ds/; de proef
      bouwt die hero nu zelf na). Wie op de klassenaam claimt, haalt daar de
      INHOUD weg. De claim meet daarom of het ding op dat moment ook werkelijk
      een balk is. Zonder deze derde proef zou de toets groen staan terwijl de
      regel te grof is -- en dat is precies het geval dat je niet ziet aankomen.

   Draait alleen waar een browser beschikbaar is. Draai: npm run e2e

   genootschap.html, salon.html en pulse.html stonden hier eerder ook in, met
   dezelfde `.rtg-suitebar`/`.rtg-social-commandbar`. Een latere ronde verving
   hun sociale-suite-inclusie door `data-rtg-edge-bar`, dat een ANDERE, al
   bestaande overname-weg volgt (`rtg-edge-appbar.js`, naar de casco-appslot
   in plaats van het Adaptive-blad) -- bewaakt door `test/rtg-edge-appbar.test.js`
   en niet door deze proef. Ze zijn hier weggehaald en niet vervangen: vonk.html
   en sociaal.html dekken dezelfde CLAIM-selectors al.
   ========================================================================== */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, elevateTier, wachtTot, kantoorAlsPersoon } = require('./helper');

const pw = laadPlaywright();

/* Per scherm de balk die de Edge hoort over te nemen, en een knop die daarna
   in het blad terug moet zijn. De knoptekst is met opzet een STUK van het
   label: die teksten zijn vertaalbaar, en een toets die op een volledige zin
   staat, zakt bij de eerste taalronde zonder dat er iets stuk is. */
const SCHERMEN = [
  { pad: '/apps/comm.html', balk: '.rtg-suitebar', ook: ['.rtg-suitenav', '.rtg-intel-strip'],
    knop: 'Salon', vrijVan: '.comm' },
  { pad: '/apps/vonk.html', balk: '.rtg-suitebar', ook: ['.rtg-suitenav'] },
  { pad: '/apps/sociaal.html', balk: '.rtg-social-commandbar' },
  /* luchthaven.html en ovcontrol.html stonden hier met `.tos-opsnav`. Ze
     staan sinds TRAVELOS-MIGRATIE.md par. 1b op het Design System: er is
     geen tweede balk meer om te claimen, en de operatienavigatie is een rij
     chips in het scherm zelf. Wat deze regel bewaakte (een balk naast de
     Edge, en geen bestemming kwijt) staat voor die schermen in DS_OPERATIE
     hieronder. */
  /* De twee kamers staan inmiddels volledig op het DS. Hun documenttabs zijn
     inhoudsnavigatie en blijven naast precies één DS-Edge bereikbaar; dat
     contract staat in DS_WERKDOCUMENTEN hieronder. */
];

/* De operatieschermen op het Design System: de Edge is daar de enige balk,
   de oude ops-navigatie bestaat niet meer, en haar vier bestemmingen staan
   bereikbaar in het scherm (de chips met data-ds-opsnav). */
const DS_OPERATIE = ['/apps/luchthaven.html', '/apps/ovcontrol.html'];
const OPS_BESTEMMINGEN = ['/apps/ov.html', '/apps/chauffeur.html', '/apps/luchthaven.html', '/apps/ovcontrol.html'];
const DS_WERKDOCUMENTEN = [
  { pad: '/apps/decision-room.html', nav: '.dr-nav', knop: 'Afweging' },
  { pad: '/apps/project-room.html', nav: '.pr-nav', knop: 'Dossier' }
];

/* Wat de Edge NIET overneemt, hoort ook niet onder hem te liggen. In de
   compacte stand legt de Edge een onzichtbare herstelstrook over de bovenrand;
   de werkbalk van browser.html (met adresveld, dus niet over te nemen) lag er
   volledig onder. Hij schuift nu uit met --edge-randboven. */
const VRIJ = [
  { pad: '/apps/browser.html', knop: 'header.ds-browser-balk button.ga' },
  /* De kaartlagen zijn bediening OP de kaart, geen balk: die blijven bij het
     scherm. Het oude navigatie-premium.css zette ze op 1280 breed rechtsonder,
     en de eerste laag (bank) lag volledig onder de onderbalk van de Edge. Op
     het Design System staan ze in het zoekvel bovenaan de kaart. */
  { pad: '/apps/navigatie.html', knop: 'nav.lagen button' }
];

/* Deze functies reizen naar de BROWSER, dus ze mogen niets uit deze module
   aanroepen: een helper die hier bestaat, bestaat daar niet. Dat kostte een
   ronde -- `KLAAR is not defined`, en de wacht liep gewoon vijftien seconden
   door voordat hij het zei. */
function geclaimd(gegeven) {
  if (!document.body || document.body.getAttribute('data-rtg-adaptive-ready') !== 'true') return false;
  return gegeven.balken.every(sel => {
    const el = document.querySelector(sel);
    return el && el.classList.contains('rtg-edge-owned-bar');
  });
}

function meet(gegeven) {
  const zichtbaar = (el) => {
    if (!el) return false;
    const s = getComputedStyle(el), r = el.getBoundingClientRect();
    return s.display !== 'none' && s.visibility !== 'hidden' && Number(s.opacity) !== 0 &&
      r.width > 0 && r.height > 0;
  };
  const nogZichtbaar = gegeven.balken.filter(sel => zichtbaar(document.querySelector(sel)));
  const top = document.querySelector('.rtg-edge-top');
  const topOnder = top && zichtbaar(top) ? top.getBoundingClientRect().bottom : 0;
  const vrij = gegeven.vrijVan ? document.querySelector(gegeven.vrijVan) : null;
  return {
    nogZichtbaar,
    bladActies: Array.from(document.querySelectorAll('.rtg-adaptive-controls .rtg-adaptive-sheet-action'))
      .map(b => (b.textContent || '').trim()),
    topOnder: Math.round(topOnder),
    vrijTop: vrij ? Math.round(vrij.getBoundingClientRect().top) : null
  };
}

/* Het blad opent via de knop die er zelf in zit; geen gesimuleerde toestand. */
function openBlad() {
  const b = document.querySelector('[data-rtg-adaptive-action="context"]');
  if (b) b.click();
}
const bladOpen = () => {
  const s = document.querySelector('.rtg-adaptive-sheet');
  return !!(s && !s.hidden && document.querySelector('.rtg-adaptive-controls'));
};

test('de Edge neemt de eigen balk van een scherm over, met knoppen en ruimte',
  { skip: geenBrowser(pw) }, async (t) => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-enigebalk-'));
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  let browser;
  try {
    const api = async (pad, body, token) => (await fetch(base + pad, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: JSON.stringify(body || {})
    })).json();
    const stempel = Date.now();
    const lid = await api('/api/auth/register', { name: 'Balkproef', email: 'balk' + stempel + '@v.test',
      phone: '06' + String(stempel).slice(-8), password: 'geheim123', geboortedatum: '1990-02-02', tier: 'rtg' });
    const kantoor = (await api('/api/office/login', { code: 'RTG-OFFICE' })).token;
    await elevateTier(base, lid.token, 'business', kantoor);

    browser = await pw.chromium.launch(browserOpties(pw));
    const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    /* De twee kamers zijn van WorkOS en openen alleen voor een medewerker op
       naam; het lid en die medewerker delen hier een browser. */
    const medewerker = await kantoorAlsPersoon(base);
    await context.addInitScript((s) => {
      try { localStorage.setItem('rtg_member_token', s.lid); } catch (e) {}
      try { if (s.kantoor) localStorage.setItem('rtg_office_token', s.kantoor); } catch (e) {}
      try { localStorage.setItem('rtg_cookieinfo_v1', '1'); } catch (e) {}
    }, { lid: lid.token, kantoor: medewerker });
    const page = await context.newPage();
    page.on('dialog', d => d.dismiss().catch(() => {}));

    for (const scherm of SCHERMEN) {
      const gegeven = { balken: [scherm.balk].concat(scherm.ook || []), vrijVan: scherm.vrijVan || '' };
      await t.test(scherm.pad, async () => {
        await page.goto(base + scherm.pad, { waitUntil: 'domcontentloaded' });
        await wachtTot(page, geclaimd, gegeven,
          { wat: scherm.pad + ': de Edge claimt ' + gegeven.balken.join(' + ') });
        await page.evaluate(openBlad);
        await wachtTot(page, bladOpen, null, { wat: scherm.pad + ': het Edge-blad opent' });
        const m = await page.evaluate(meet, gegeven);

        assert.deepEqual(m.nogZichtbaar, [],
          scherm.pad + ': de Edge heeft deze balk geclaimd en hij staat er nog: ' + m.nogZichtbaar.join(', '));
        /* Oogsten is de andere helft: een geclaimde balk zonder enige knop in
           het blad zou een functie hebben laten verdwijnen. */
        assert.ok(m.bladActies.length > 0, scherm.pad + ': het Edge-blad kreeg geen enkele handeling');
        if (scherm.knop) {
          assert.ok(m.bladActies.some(x => x.includes(scherm.knop)),
            scherm.pad + ': "' + scherm.knop + '" is niet geoogst. Blad: ' + m.bladActies.join(' | '));
        }
        if (scherm.vrijVan) {
          assert.ok(m.vrijTop >= m.topOnder,
            scherm.pad + ': ' + scherm.vrijVan + ' begint op ' + m.vrijTop +
            ' en loopt daarmee onder de Edge-bovenbalk door (die eindigt op ' + m.topOnder + ')');
        }
      });
    }

    for (const pad of DS_OPERATIE) {
      await t.test(pad + ': de Edge is de enige balk, en de operatienavigatie blijft bereikbaar', async () => {
        await page.goto(base + pad, { waitUntil: 'domcontentloaded' });
        await wachtTot(page, () => !!document.querySelector('.ds-edge__balk [data-ds-edge="rahul"]') &&
          document.querySelectorAll('[data-ds-opsnav] a').length > 0, null,
          { wat: pad + ': de ds-Edge en de operatienavigatie staan' });
        const m = await page.evaluate(() => ({
          balken: document.querySelectorAll('.ds-edge__balk').length,
          oud: document.querySelectorAll('.tos-opsnav, .rtg-adaptive-bar, .rtg-edge-chrome').length,
          ops: [...document.querySelectorAll('[data-ds-opsnav] a')].filter(a => a.getClientRects().length).map(a => a.getAttribute('href'))
        }));
        assert.equal(m.balken, 1, pad + ': er hoort precies een Edge te staan');
        assert.equal(m.oud, 0, pad + ': een oude balk of Edge staat er nog naast');
        assert.deepEqual(m.ops, OPS_BESTEMMINGEN, pad + ': een bestemming van de operatienavigatie is kwijt');
      });
    }

    for (const scherm of DS_WERKDOCUMENTEN) {
      await t.test(scherm.pad + ': één DS-Edge en bereikbare documentnavigatie', async () => {
        await page.goto(base + scherm.pad, { waitUntil: 'domcontentloaded' });
        await wachtTot(page, (g) => !!document.querySelector('.ds-edge__balk') &&
          [...document.querySelectorAll(g.nav + ' button')].some(b => b.textContent.includes(g.knop)), scherm,
        { wat: scherm.pad + ': DS-Edge en documenttab ' + scherm.knop });
        assert.equal(await page.locator('.ds-edge__balk').count(), 1);
        assert.equal(await page.locator('.rtg-adaptive-bar,.rtg-edge-chrome').count(), 0);
        await page.locator(scherm.nav).getByRole('button', { name: scherm.knop, exact: true }).click();
      });
    }

    for (const scherm of VRIJ) {
      await t.test(scherm.pad + ': de eigen bediening ligt niet onder de Edge', async () => {
        await page.goto(base + scherm.pad, { waitUntil: 'domcontentloaded' });
        /* Op een scherm op het Design System (navigatie.html sinds batch 4 van
           TRAVELOS-MIGRATIE.md) staat de ds-Edge en geen adaptieve schil die
           'ready' meldt; daar is de Edge-balk het teken. */
        await wachtTot(page, (g) => document.body &&
          (document.body.getAttribute('data-rtg-adaptive-ready') === 'true' ||
            (document.documentElement.hasAttribute('data-ds') && !!document.querySelector('.ds-edge__balk'))) &&
          (!g.compact || document.body.getAttribute('data-rtg-edge-2-state') === 'compact') &&
          !!document.querySelector(g.knop), { knop: scherm.knop, compact: !!scherm.compact },
          { wat: scherm.pad + ': de Edge staat en ' + scherm.knop + ' is er' });
        /* Een gewone klik: die struikelt als er iets anders over de knop ligt
           ("intercepts pointer events"). En de stand van de Edge is daarna
           dezelfde: de klik haalde niet in plaats daarvan de Edge terug. */
        const voor = await page.evaluate(() => document.body.getAttribute('data-rtg-edge-2-state'));
        await page.locator(scherm.knop).first().click({ timeout: 5000 });
        const na = await page.evaluate(() => document.body.getAttribute('data-rtg-edge-2-state'));
        assert.equal(na, voor, scherm.pad + ': de klik op de eigen knop veranderde de Edge');
      });
    }

    /* DE TWEEDE GRENDEL, en die kwam uit een echt gebrek. browser.html heeft
       zijn ADRESBALK in de kop staan: een form met `rtg://` en een invoerveld.
       Het Edge-blad oogst `button` en `a[href]` en kan een invoerveld niet
       dragen, dus die kop claimen betekende de adresbalk kwijt. De toets
       ledenschermen vond het ("browser: zegt niet waar het voor is"); deze
       proef houdt het vast op de plek waar de regel woont. */
    await t.test('een balk met een invoerveld blijft bij het scherm', async () => {
      await page.goto(base + '/apps/browser.html', { waitUntil: 'domcontentloaded' });
      await wachtTot(page, () => document.body &&
        document.body.getAttribute('data-rtg-desktop-state') === 'ready' &&
        !!document.querySelector('header.ds-browser-balk #adres'), null,
        { wat: 'de adresbalk van browser.html' });
      const balk = await page.evaluate(() => {
        const kop = document.querySelector('header.ds-browser-balk');
        const veld = document.querySelector('header.ds-browser-balk #adres');
        const s = getComputedStyle(kop), r = veld.getBoundingClientRect();
        return { geclaimd: kop.classList.contains('rtg-edge-owned-bar'),
          kopZichtbaar: s.display !== 'none',
          veldZichtbaar: r.width > 0 && r.height > 0 };
      });
      assert.equal(balk.geclaimd, false, 'de Edge claimde een balk met een invoerveld erin');
      assert.equal(balk.kopZichtbaar, true, 'de adresbalk van de browser is van het scherm verdwenen');
      assert.equal(balk.veldZichtbaar, true, 'het adresveld zelf is niet meer te zien');
    });

    /* DE GRENDEL. De hero van rit.html was een inhoudelijke sectie van ruim
       200px en geen systeembalk. rit.html staat sinds batch 4 van
       TRAVELOS-MIGRATIE.md op het Design System en draagt die oude laag niet
       meer; de regel die hij bewaakte geldt nog wel. Daarom staat de hero hier
       zelf, met een naam uit de claimlijst, op een scherm dat de claim nog
       draait. Zonder deze proef zou een grovere claimregel onopgemerkt inhoud
       wegnemen. */
    await t.test('een hero die alleen de naam draagt, blijft staan', async () => {
      await page.goto(base + '/apps/comm.html', { waitUntil: 'domcontentloaded' });
      await wachtTot(page, () => document.body &&
        document.body.getAttribute('data-rtg-adaptive-ready') === 'true' && !!window.RTGAdaptiveEdgeClaim, null,
        { wat: 'een scherm waarop de claim draait' });
      const hero = await page.evaluate(() => {
        const el = document.createElement('section');
        el.className = 'rtg-deep-nav';
        el.setAttribute('data-proefhero', '');
        el.textContent = 'Van aankomst naar bestemming.';
        el.style.cssText = 'position:relative;display:block;height:430px';
        document.body.prepend(el);
        window.RTGAdaptiveEdgeClaim.claim(document, window);
        const s = getComputedStyle(el), r = el.getBoundingClientRect();
        return { geclaimd: el.classList.contains('rtg-edge-owned-bar'), hoogte: Math.round(r.height),
          zichtbaar: s.display !== 'none' && r.height > 0 };
      });
      assert.equal(hero.geclaimd, false, 'de Edge claimde een hero alsof het een balk was');
      assert.equal(hero.zichtbaar, true, 'de hero is van het scherm verdwenen');
      assert.ok(hero.hoogte > 200, 'de hero is geen hero meer (' + hero.hoogte + 'px); de grendel toetst niets meer');
    });
  } finally {
    if (browser) await browser.close();
    await stop(child);
  }
});

test('leverancier houdt één schil met echte tab-, meldings- en actorbediening',
  { skip: geenBrowser(pw), timeout: 90000 }, async () => {
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_AI_UIT: '1' } });
  let browser;
  try {
    const post = async (pad, body) => {
      const r = await fetch(base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const data = await r.json(); assert.equal(r.status, 200, pad + ': ' + JSON.stringify(data)); return data;
    };
    const rooster = await post('/api/supplier/roster', { code: 'KIKUNOI' });
    const manager = rooster.staff.find(p => p.role === 'manager'); assert.ok(manager);
    browser = await pw.chromium.launch(browserOpties(pw));
    for (const width of [390, 1440]) {
      /* Per breedte een eigen inlog: de gebruikerswissel onderaan trekt de
         werksessie ook op de server in, dus de sleutel is daarna op. */
      const sessie = await post('/api/supplier/login', { code: 'KIKUNOI', staffId: manager.id, pin: '1234' });
      assert.ok(sessie.token);
      const ctx = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce', locale: 'nl-NL' });
      try {
        await ctx.addInitScript(token => {
          localStorage.setItem('rtg_sup_token', token);
          localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1');
        }, sessie.token);
        const page = await ctx.newPage();
        await page.goto(base + '/apps/leverancier.html?sector=restaurant', { waitUntil: 'domcontentloaded' });
        await page.locator('#app.active').waitFor({ state: 'visible' });
        await page.waitForFunction(() => document.body.dataset.rtgAdaptiveReady === 'true' && document.body.dataset.rtgEditorialV4 === 'true');
        assert.equal(await page.locator('.rtg-v4-header:visible').count(), 1, width + ': één globale kop');
        assert.equal(await page.locator('.rtg-adaptive-bar:visible').count(), 1, width + ': één Edge');
        assert.equal(await page.locator('#app > .topbar').isVisible(), false, width + ': geen oude merkbalk');
        assert.equal(await page.locator('#tabbar').isVisible(), false, width + ': het tabmodel is geen tweede onderbalk');
        assert.equal(await page.locator('#actorName').textContent(), sessie.state.actor.name, 'de echte actor blijft herkenbaar');
        assert.equal(await page.locator('#actorName').isVisible(), true);
        assert.equal(await page.locator('#supName').textContent(), sessie.state.supplier.name, 'de volledige zaaknaam blijft zichtbaar, niet alleen het eerste woord uit de begroeting');
        assert.equal(await page.locator('#supName').isVisible(), true);
        assert.equal(await page.locator('#supType').isVisible(), true);
        assert.ok((await page.locator('#supType').textContent()).includes(sessie.state.supplier.city));
        assert.equal(await page.locator('#supIcon').isVisible(), false, 'de ruwe decoratieve sectorsleutel vervangt geen leesbaar label');
        const identiteit = await page.evaluate(() => {
          const naam = document.getElementById('supName').getBoundingClientRect();
          const soort = document.getElementById('supType').getBoundingClientRect();
          return { gescheiden: soort.top >= naam.bottom, binnenScherm: naam.left > 0 && naam.right <= innerWidth && soort.right <= innerWidth,
            naam: naam.toJSON(), soort: soort.toJSON(), breedte: innerWidth };
        });
        assert.ok(identiteit.gescheiden, 'zaaknaam en type/plaats staan op eigen regels');
        assert.ok(identiteit.binnenScherm, 'de identiteit heeft zijruimte en blijft binnen het scherm: ' + JSON.stringify(identiteit));
        assert.equal(await page.locator('#actorChip').count(), 1); assert.equal(await page.locator('#bell').count(), 1);
        await page.locator('#bellBadge[hidden]').waitFor({ state: 'attached' });
        assert.equal(await page.locator('#bellBadge').isVisible(), false, 'nul meldingen geeft geen zichtbaar meldingssignaal');
        await page.evaluate(() => { window.__partnerActor = document.getElementById('actorChip'); window.__partnerBell = document.getElementById('bell'); });

        /* Meer is het bestaande WerkOS-register, geen tweede onderbalk. De
           echte menukaart daaruit blijft naast de vier directe tabs werken. */
        for (const tab of ['kassa', 'ai', 'gchat', 'menu', 'home']) {
          await page.locator('[data-rtg-adaptive-action="context"]').click();
          const knop = page.locator('.rtg-adaptive-controls [data-rtg-adaptive-tab="' + tab + '"]').first();
          await knop.waitFor({ state: 'visible' }); await knop.click();
          await page.locator('.view.active[data-view="' + tab + '"]').waitFor({ state: 'visible' });
          assert.equal(await page.locator('#tabbar button.active').getAttribute('data-tab'), tab === 'menu' ? 'meer' : tab);
        }
        assert.equal(await page.evaluate(() => document.getElementById('actorChip') === window.__partnerActor && document.getElementById('bell') === window.__partnerBell), true, 'geen gekloonde actor- of meldingsknoppen');
        await page.locator('#bell').click();
        await page.locator('#notifPanel.open').waitFor({ state: 'visible' });
        await page.locator('#notifClose').click();
        await page.locator('#notifPanel.open').waitFor({ state: 'detached' });
        await page.locator('#notifScrim').waitFor({ state: 'hidden' });
        await page.locator('#actorChip').click();
        await page.locator('#gate').waitFor({ state: 'visible' });
        assert.equal(await page.evaluate(() => localStorage.getItem('rtg_sup_token')), null, 'de oorspronkelijke gebruikerswissel wist de sessie');
        const oud = await fetch(base + '/api/supplier/state', { method: 'POST', headers: { Authorization: 'Bearer ' + sessie.token } });
        assert.equal(oud.status, 401, 'en trekt haar ook op de server in');
        assert.equal(await page.locator('#app').isVisible(), false);
        assert.equal(await page.locator('#actorChip').isVisible(), false, 'actorbediening blijft binnen de gesloten sessiepoort');
        assert.equal(await page.locator('#bell').isVisible(), false);
        assert.equal(await page.locator('#supName').isVisible(), false, 'de zaakidentiteit blijft eveneens binnen de gesloten sessiepoort');
        assert.equal(await page.locator('#supType').isVisible(), false);
      } finally { await ctx.close(); }
    }
  } finally { if (browser) await browser.close(); await stop(child); }
});
