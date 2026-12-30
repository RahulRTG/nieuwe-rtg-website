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

   Sociale schermen toetsen nu de DS-Edge en echte domeinbediening. De legacy
   claimgrendel blijft op leverancier.html beproefd, waar die eigenaar nog draait.
   ========================================================================== */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, elevateTier, wachtTot, kantoorAlsPersoon } = require('./helper');

const pw = laadPlaywright();

/* Sociale schermen gebruiken nu één DS-Edge en hun eigen domeinbediening. */
const SCHERMEN = ['/apps/comm.html', '/apps/vonk.html', '/apps/sociaal.html'];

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

    for (const pad of SCHERMEN) {
      await t.test(pad, async () => {
        await page.goto(base + pad, { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('.ds-edge__balk', { state: 'attached' });
        assert.equal(await page.locator('.ds-edge__balk').count(), 1);
        assert.equal(await page.locator('.rtg-adaptive-bar,.rtg-edge-chrome,.rtg-suitebar,.rtg-suitenav,.rtg-social-commandbar').count(), 0);
        if (pad.includes('comm.html')) {
          await require('./lib/persoonlijk-ds').openActie(page, 'Nieuw gesprek');
          await page.locator('#blad').getByRole('heading', { name: 'Nieuw gesprek' }).waitFor();
          assert.match(await page.locator('#blad').innerText(), /verbindingen|Met wie/);
        } else if (pad.includes('sociaal.html')) {
          const nav = page.locator('.sociaal-ruimtes');
          for (const bestemming of ['comm', 'salon', 'genootschap', 'sociaal-prive']) {
            assert.equal(await nav.locator('a[href="/apps/' + bestemming + '.html"]').isVisible(), true);
          }
          await require('./lib/persoonlijk-ds').openActie(page, 'Overzicht filteren');
          await page.locator('#sociaalFilterMenu').waitFor();
          await page.getByRole('menuitemradio', { name: /^Gesprekken/ }).click();
          assert.equal(await page.locator('#sociaalFilterLabel').textContent(), 'Gesprekken');
        } else {
          await page.locator('.dating-gate').waitFor();
          assert.equal(await page.locator('.dating-gate a[href="/apps/app.html"]').isVisible(), true, 'de identiteitsdeur blijft bereikbaar zonder tweede balk');
          assert.match(await page.locator('.dating-gate').innerText(), /identiteit|verifi/i);
          assert.equal(await page.locator('#tabs').isVisible(), false, 'geen tweede navigatiebalk');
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
      await page.goto(base + '/apps/leverancier.html', { waitUntil: 'domcontentloaded' });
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
        const balk = document.createElement('nav');
        balk.className = 'rtg-suitebar';
        balk.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:48px';
        balk.innerHTML = '<button type="button">Proefhandeling</button>';
        document.body.appendChild(balk);
        window.RTGAdaptiveEdgeClaim.claim(document, window);
        const s = getComputedStyle(el), r = el.getBoundingClientRect();
        return { balkGeclaimd: balk.classList.contains('rtg-edge-owned-bar'), geclaimd: el.classList.contains('rtg-edge-owned-bar'), hoogte: Math.round(r.height),
          zichtbaar: s.display !== 'none' && r.height > 0 };
      });
      assert.equal(hero.balkGeclaimd, true, 'een echte draagbare balk wordt wel geclaimd');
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
