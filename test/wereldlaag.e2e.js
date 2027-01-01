/* Scherm-test voor RTG Wereld. test/wereldlaag.test.js bewijst de server-kant; deze
   bewijst dat de APP het doet, en vooral dat de NAAD werkt.

   Waarom dit een eigen scherm-toets verdient: het hele ontwerp staat of valt bij
   twee dingen die je alleen in een browser ziet. Ten eerste dat de gesloten
   wereld ook op het scherm gesloten IS -- een knop die er klikbaar uitziet en
   pas bij de server een 403 oplevert, is precies de fout die je krijgt zodra het
   scherm zijn eigen rechtenlijstje bijhoudt. Ten tweede dat "Bericht" je echt in
   de APARTE berichten-app zet, in het juiste gesprek. Dat is de belofte "twee
   apps, één beweging", en een belofte in tekst is een belofte in code.

   Draait alleen waar een browser beschikbaar is; anders overgeslagen.
   Draai: npm run e2e */
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, stopHard, maakBetaaldRtgTestaccount, letOpFouten, elevateTier, laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const fs = require('fs');
const os = require('os');
const path = require('path');

const pw = laadPlaywright();
const api = async (base, pad, body, token) => (await fetch(base + pad, {
  method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
  body: JSON.stringify(body || {})
})).json();

test('LivingOS editorial home: responsive example, real destinations, language and source failure',
  { skip: geenBrowser(pw) }, async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-wereld-editorial-'));
  const srv = await startServer({ env: { SMTP_URL: '', RTG_AI_UIT: '1', RTG_DEMO: '0', RTG_DATA_DIR: tmp } });
  let browser;
  try {
    browser = await pw.chromium.launch(browserOpties(pw));
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
    await ctx.addInitScript(() => { localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); });
    const page = await ctx.newPage(), errors = [], writes = [];
    letOpFouten(page, errors);
    page.on('request', r => { if (/\/api\/(like|salon\/(bewaar|reageer|plaats))$/.test(new URL(r.url()).pathname)) writes.push(r.url()); });
    await page.goto(srv.base + '/apps/wereld.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.ds-edge__balk', { state: 'attached' });
    await page.waitForSelector('.living-example-head');
    assert.match(await page.locator('.living-example-head').innerText(), /Voorbeeldmoment/);
    assert.equal(await page.locator('.living-welcome .tel,.living-welcome .auteur').count(), 0, 'example is never a fabricated post');
    assert.equal(await page.locator('.moment').count(), 4);
    assert.deepEqual(await page.locator('.moment').evaluateAll(els => els.map(e => e.getAttribute('href'))),
      ['/apps/camera.html', '/apps/foodcourt.html', '/apps/table.html', '/apps/reizen.html']);
    assert.equal(await page.locator('#livingNearby').getAttribute('href'), '/apps/foodcourt.html');
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'no horizontal overflow at ' + width);
      assert.equal(await page.locator('.ds-edge__balk').count(), 1);
      assert.equal(await page.locator('.social-nav').isVisible(), false);
      assert.equal(await page.locator('#feedHeading h2').evaluate(e => e.getBoundingClientRect().height > 20), true, 'the editorial heading is visible');
    }
    await page.setViewportSize({ width: 390, height: 844 });
    for (const key of ['appreciate', 'reply', 'save']) {
      await page.locator('[data-living-example="' + key + '"]').click();
      assert.equal(await page.locator('#livingExampleNote').isVisible(), true);
      assert.match(await page.locator('#livingExampleNote [role="status"]').innerText(), /Dit voorbeeld/);
    }
    await page.evaluate(() => RTGi18n.set('en'));
    await page.waitForFunction(() => document.getElementById('livingWelcomeTitle').textContent === 'Everything tastes better together.');
    assert.match(await page.locator('#livingExampleNote [role="status"]').innerText(), /This example is not saved/);
    assert.equal(await page.locator('#livingExampleNote').isVisible(), true, 'language changes preserve the expanded explanation');
    assert.equal(await page.locator('#livingAccess').innerText(), 'Open your LivingOS');
    await page.evaluate(() => RTGi18n.set('ar'));
    assert.equal(await page.locator('html').getAttribute('dir'), 'rtl');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
    await page.evaluate(() => RTGi18n.set('nl'));
    assert.deepEqual(writes, [], 'the example must not call real post mutations');

    // An unavailable feed cannot masquerade as a welcoming empty account.
    const n = Date.now();
    const member = await api(srv.base, '/api/auth/register', { name: 'Living reader', email: 'living' + n + '@e.test',
      phone: '06' + String(n).slice(-8), password: 'geheim123', geboortedatum: '1990-02-02', tier: 'rtg' });
    assert.ok(member.token);
    maakBetaaldRtgTestaccount(tmp, 'living' + n + '@e.test');
    await page.evaluate(t => localStorage.setItem('rtg_member_token', t), member.token);
    await page.route('**/api/wereld/feed', route => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Bron tijdelijk niet bereikbaar.' }) }));
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.living-load-error');
    assert.equal(await page.locator('.living-welcome').count(), 0);
    assert.equal(await page.locator('#livingAccess').isVisible(), false);
    await page.unroute('**/api/wereld/feed');
    await page.locator('[data-living-retry]').click();
    await page.waitForFunction(() => document.getElementById('saloonStatus').textContent.includes('resultaten'));
    assert.equal(await page.locator('.living-load-error').count(), 0);
    assert.equal(await page.locator('#fout').isVisible(), false);
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally {
    if (browser) await browser.close();
    await stopHard(srv.child);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('RTG Wereld: de schakelaar, de ene feed, en de sprong naar de berichten-app',
  { skip: geenBrowser(pw) }, async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-wereld-e2e-'));
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  let browser;
  try {
    const maak = async (n, tier) => {
      const t = Date.now() + '' + n;
      const d = await api(base, '/api/auth/register', { name: 'Lid ' + t, email: 'e' + t + '@v.test',
        phone: '06' + String(t).slice(-8), password: 'geheim123', geboortedatum: '1990-02-02', tier: 'rtg' });
      if (tier && tier !== 'rtg') {
        const office = (await api(base, '/api/office/login', { code: 'RTG-OFFICE' })).token;
        await elevateTier(base, d.token, tier, office);
      } else maakBetaaldRtgTestaccount(TMP, 'e' + t + '@v.test');
      assert.equal((await api(base, '/api/state', {}, d.token)).state.user.tier, tier || 'rtg');
      return d.token;
    };
    // A heeft de expliciete RTG-testpas, B menselijke Lifestyle-toelating; ze zijn verbonden.
    const a = await maak(1, 'rtg'), b = await maak(2, 'lifestyle');
    const mijA = await api(base, '/api/member/connections', {}, a);
    const mijB = await api(base, '/api/member/connections', {}, b);
    await api(base, '/api/member/connect', { key: mijB.me }, a);
    await api(base, '/api/member/connect/respond', { key: mijA.me, action: 'accept' }, b);
    // B plaatst iets in De Salon; dat hoort in de wereldfeed van A te komen
    const foto = fs.readFileSync(path.join(__dirname, '../public/images/start/dagdelen/hero-avond.jpg'));
    const geplaatst = await api(base, '/api/salon/plaats', { tekst: 'De boot vertrekt om negen uur',
      media: [{ beeld: 'data:image/jpeg;base64,' + foto.toString('base64'), alt: 'Een terras aan zee in het avondlicht.' }] }, b);
    assert.ok(!geplaatst.error, 'de foto is via de bestaande Salon opgeslagen');

    browser = await pw.chromium.launch(browserOpties(pw));
    let page = await browser.newPage();
    const fouten = [];
    letOpFouten(page, fouten);
    await page.addInitScript((tok) => {
      localStorage.setItem('rtg_member_token', tok);
      localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1');
    }, a);
    await page.goto(base + '/apps/wereld.html', { waitUntil: 'domcontentloaded' });

    // 1. de vijf werelden staan er, en Business is voor de RTG-pas DICHT --
    //    zichtbaar, want wegstoppen wat je niet hebt is oneerlijk naar beide kanten
    await page.waitForSelector('#werelden button', { timeout: 15000 });
    await page.waitForSelector('.ds-edge__balk', { state: 'attached' });
    assert.equal(await page.locator('#saloon').isVisible(), true,
      'het verhaal en de fotografische ingangen blijven inhoud, ook nadat de Edge de bediening overneemt');
    assert.equal(await page.locator('.moment img').count(), 3, 'de snelle ingangen dragen echte fotografie');
    await page.waitForSelector('#passport:not([hidden])', { timeout: 15000 });
    assert.match(await page.locator('#passport').innerText(), /Member passport/i);
    assert.match(await page.locator('#passport').innerText(), /Verified/i,
      'RTG Pass hoort als Verified in het member passport te staan');
    assert.match(await page.locator('#identiteit').innerText(), /loopt/,
      'een net account mag geen vals afgerond identiteitsvinkje krijgen');
    const lenzen = await page.evaluate(() => [...document.querySelectorAll('#lenzen > *')]
      .map(x => ({ naam: x.childNodes[0] && x.childNodes[0].textContent, dicht: x.getAttribute('aria-disabled') === 'true' })));
    assert.deepEqual(lenzen.map(x => x.naam), ['Alles', 'Dating', 'Friends', 'Business', 'Travel', 'Events']);
    assert.equal(lenzen.find(x => x.naam === 'Dating').dicht, true, 'Dating is Signature');
    assert.equal(lenzen.find(x => x.naam === 'Business').dicht, true, 'Business is Signature');
    const werelden = await page.evaluate(() => [...document.querySelectorAll('#werelden button')]
      .map(b => ({ naam: b.textContent, dicht: b.disabled })));
    assert.equal(werelden.length, 5, 'er horen vijf werelden te staan: ' + JSON.stringify(werelden));
    const bus = werelden.find(w => w.naam === 'Business');
    assert.ok(bus, 'Business staat niet in de rij');
    assert.equal(bus.dicht, true, 'Business hoort dicht te zijn voor een RTG-pas');
    assert.equal(werelden.find(w => w.naam === 'Lifestyle').dicht, false, 'Lifestyle hoort open te staan');

    // 2. de ene feed toont de Salon-post van B, met zijn bron erbij
    await page.waitForSelector('.kaart', { timeout: 15000 });
    const feed = await page.evaluate(() => document.getElementById('feed').textContent);
    assert.ok(/boot vertrekt/.test(feed), 'de Salon-post staat niet in de wereldfeed: ' + feed.slice(0, 160));
    assert.ok(/DE SALON|De Salon/.test(feed), 'de bron staat niet op de kaart');
    await page.waitForFunction(() => document.querySelector('#feed .living-post-media img')?.naturalWidth > 0);
    assert.equal(await page.locator('#feed .living-welcome').count(), 0, 'echte berichten vervangen het welkom');
    assert.match(await page.locator('#feed .living-photo').first().innerText(), /De boot vertrekt om negen uur/,
      'de opgeslagen foto en oorspronkelijke tekst vormen samen de fotokaart');

    // 3. schakelen verandert de wereld zonder de app te verlaten
    await page.click('#werelden button:nth-child(2)');           // Lifestyle
    await page.waitForFunction(() =>
      document.querySelector('#werelden button:nth-child(2)').getAttribute('aria-current') === 'true',
      null, { timeout: 10000 });
    assert.equal(await page.evaluate(() => location.pathname), '/apps/wereld.html',
      'schakelen hoort je niet naar een andere app te sturen');

    // 4. DE NAAD: "Bericht" brengt je in de APARTE berichten-app, in het gesprek
    //    met de auteur -- en de URL draagt een codenaam, nooit een sleutel
    await page.click('.kaart [data-chat]');
    await page.waitForURL(/\/apps\/comm\.html\?met=/, { timeout: 15000 });
    const url = await page.evaluate(() => location.href);
    assert.ok(!url.includes(mijB.me), 'er staat een sleutel in de URL naar de berichten-app');
    await page.waitForSelector('.bubbels', { timeout: 15000 });
    assert.equal(await page.evaluate(() => location.pathname), '/apps/comm.html',
      'we zijn niet in de berichten-app beland');
    // het onderwerp staat als verwijzing klaar in het veld
    assert.match(await page.evaluate(() => document.getElementById('veld').value), /^rtg:\/\/salon\//,
      'de verwijzing naar de post staat niet klaar in het invoerveld');

    // 5. het profiel: de lagen staan er, en de zichtbaarheid die je in het
    //    scherm kiest komt ECHT op de server terecht (niet alleen in de select)
    // A fresh visit measures the full mobile dock. The preceding photo/chat
    // journey can legitimately leave the shared Edge in its scroll state.
    await page.close();
    page = await browser.newPage();
    letOpFouten(page, fouten);
    await page.addInitScript((tok) => {
      localStorage.setItem('rtg_member_token', tok);
      localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1');
    }, a);
    await page.setViewportSize({ width: 320, height: 720 });
    await page.goto(base + '/apps/wereld.html', { waitUntil: 'domcontentloaded' });
    // The phone opens the native feed directly; no hidden desktop wrapper.
    await page.waitForSelector('#werelden button', { timeout: 15000 });
    await page.waitForSelector('.ds-edge__balk', { state: 'attached', timeout: 15000 });
    assert.equal(await page.locator('.ds-edge').count(), 1,
      'de wereld heeft exact één Edge-schil');
    // De standaard Edge Bar vervangt de app-eigen navigatie. Wacht tot die
    // overdracht af is; de oude balk kan tijdens het opstarten nog kort bestaan.
    await require('./lib/edge-uit').edgeUit(page);
    await page.waitForSelector('.ds-edge__balk', { state: 'visible' });
    const navmaat = await page.evaluate(() => {
      const nav = document.querySelector('.ds-edge__balk');
      const oud = document.querySelector('.social-nav');
      const r = nav.getBoundingClientRect();
      const links = [...nav.querySelectorAll(':scope > button,:scope > a')].map(a => {
        const x = a.getBoundingClientRect();
        return { naam: a.dataset.dsEdge || (a.getAttribute("href") === "/apps/wereld.html" ? "werelden" : null), left: x.left, right: x.right,
          top: x.top, bottom: x.bottom, width: x.width, height: x.height };
      });
      return { nav: { left: r.left, right: r.right, top: r.top, bottom: r.bottom,
        width: r.width, height: r.height, scrollWidth: nav.scrollWidth },
      oudeBalkVerborgen: getComputedStyle(oud).display === 'none', links };
    });
    assert.equal(navmaat.oudeBalkVerborgen, true, 'er hoort geen tweede app-eigen bedieningsbalk te blijven staan');
    assert.deepEqual(navmaat.links.map(x => x.naam), ['home', 'werelden', 'rahul', 'acties', 'menu']);
    assert.ok(navmaat.nav.left >= 0 && navmaat.nav.right <= 321,
      'de vijf gedeelde knoppen passen binnen het scherm: ' + JSON.stringify(navmaat));
    assert.ok(navmaat.nav.top >= 0 && navmaat.nav.bottom <= 721,
      'de gedeelde bediening ligt binnen de viewport: ' + JSON.stringify(navmaat));
    assert.ok(navmaat.nav.scrollWidth <= navmaat.nav.width + 1,
      'de Edge Bar mag op 320 px niet horizontaal afknippen: ' + JSON.stringify(navmaat));
    navmaat.links.forEach((x, i) => {
      assert.ok(x.width >= 44 && x.height >= 44,
        x.naam + ' heeft op 320 px geen bruikbaar raakvlak: ' + JSON.stringify(x));
      if (i) assert.ok(navmaat.links[i - 1].right <= x.left + 0.5,
        'gedeelde knoppen overlappen op 320 px: ' + JSON.stringify(navmaat.links));
    });
    await require('./helper').edgeActies(page);
    await page.locator('#dsEdgeBlad').getByRole('button', {name:'Bekijk uw profiel',exact:true}).click();
    await page.waitForSelector('.laag .veld select', { timeout: 15000 });

    const bron = await page.evaluate(() => document.querySelector('.laag .bron').textContent);
    assert.match(bron, /De Salon/, 'de laag zegt niet waar je hem invult');

    await page.evaluate(() => {
      const rijen = [...document.querySelectorAll('.laag .veld')];
      const rij = rijen.find(r => r.querySelector('.nm').textContent === 'Over mij');
      const sel = rij.querySelector('select');
      sel.value = 'alleenik';
      sel.dispatchEvent(new Event('change'));
    });
    /* De server is de waarheid: opnieuw ophalen moet de nieuwe stand geven.

       HIER STOND EEN page.waitForFunction MET EEN ASYNC FUNCTIE, en die kon niet
       zakken. Playwright wacht op een truthy uitkomst, en een async functie
       geeft een PROMISE terug -- altijd truthy, dus hij was meteen "klaar" en
       controleerde niets. Gevonden doordat de mutatie (het scherm de keuze niet
       laten versturen) AFSLOEG waar hij had moeten bijten; dat is precies
       waarom LAT-regel 2 vier uitkomsten kent en niet twee.

       Nu haalt Node zelf de stand op, met een korte lus voor de schrijfronde. */
    const zichtNu = async () => {
      const d = await api(base, '/api/wereld/profiel', {}, a);
      const v = d.lagen.flatMap(l => l.velden).find(x => x.pad === 'persoonlijk.over');
      return v && v.zicht;
    };
    let zicht = null;
    for (let i = 0; i < 20 && zicht !== 'alleenik'; i++) {
      zicht = await zichtNu();
      if (zicht !== 'alleenik') await new Promise(r => setTimeout(r, 250));
    }
    assert.equal(zicht, 'alleenik',
      'de keuze uit het scherm is niet op de server geland (stond op ' + zicht + ')');

    /* 6. de Ontdek-tab. A is een GRATIS lid en heeft `zoeken.geavanceerd` niet;
       het scherm hoort hem dan naar het beginscherm te sturen in plaats van een
       leeg paneel te tonen. Die regel komt uit /api/wereld/state en staat niet
       in de HTML -- dat is precies wat hier wordt nagetrokken. */
    await require('./helper').edgeActies(page);
    await page.locator('#dsEdgeBlad').getByRole('button', {name:'Zoek in uw netwerk',exact:true}).click();
    await page.waitForURL(/\/apps\/app\.html/, { timeout: 10000 });

    /* 7. dezelfde tab met een pas die het WEL heeft: zoeken werkt, en de
       treffer toont alleen wat zichtbaar is. B is Lifestyle en heeft eerder een
       Salon-post geplaatst; we geven hem een zakelijke kop om op te zoeken. */
    await api(base, '/api/zakelijk/profiel/zet', { naam: 'B', kop: 'Zeilmaker' }, b);
    const page2 = await browser.newPage();
    letOpFouten(page2, fouten);
    await page2.addInitScript((tok) => {
      localStorage.setItem('rtg_member_token', tok);
      localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1');
    }, b);
    await page2.goto(base + '/apps/wereld.html', { waitUntil: 'domcontentloaded' });
    await page2.waitForSelector('#werelden button', { timeout: 15000 });
    await page2.waitForSelector('.ds-edge__balk', { state: 'attached', timeout: 15000 });
    assert.match(await page2.locator('#passport').innerText(), /Signature/i,
      'Lifestyle hoort als Signature in het member passport te staan');
    assert.equal(await page2.locator('#lenzen [aria-disabled="true"]').count(), 0,
      'Signature krijgt alle vijf de lenzen');
    await require('./helper').edgeActies(page2);
    await page2.locator('#dsEdgeBlad').getByRole('button', {name:'Zoek in uw netwerk',exact:true}).click();
    await page2.waitForSelector('#zoekform', { timeout: 10000 });
    assert.equal(await page2.evaluate(() => location.pathname), '/apps/wereld.html',
      'met het vermogen hoort Ontdek IN de app te blijven');

    // A heeft geen zakelijk profiel, dus B vindt hem niet op deze term
    await page2.fill('#zoekq', 'zeilmaker');
    await page2.click('#zoekform button');
    await page2.waitForSelector('#zoekuit .kaart, #zoekuit .leeg', { timeout: 10000 });
    const uitslag = await page2.evaluate(() => document.getElementById('zoekuit').textContent);
    assert.match(uitslag, /Niemand gevonden|zeilmaker/i,
      'de zoekuitslag zegt iets zinnigs: ' + uitslag.slice(0, 120));

    // 8. en "wie bekeek mijn profiel" staat op de Profiel-tab van B
    await require('./helper').edgeActies(page2);
    await page2.locator('#dsEdgeBlad').getByRole('button', {name:'Bekijk uw profiel',exact:true}).click();
    await page2.waitForSelector('#bezoekers', { timeout: 10000 });
    const bez = await page2.evaluate(() => document.getElementById('bezoekers').textContent);
    assert.match(bez, /geen onzichtbare stand/i,
      'het scherm zegt niet dat er geen sluipstand is: ' + bez.slice(0, 120));

    // Ook een lege wereld is inhoud. Taalwissel behoudt context en vertaalt
    // de projectie, nooit een eigen bericht of iemands identiteit.
    await api(base, '/api/wereld/modus', { modus: 'prive' }, b);
    await page2.goto(base + '/apps/wereld.html', { waitUntil: 'domcontentloaded' });
    await page2.waitForFunction(() => /Geen resultaten/.test(
      document.querySelector('#feed .leeg')?.textContent || ''), null, { timeout: 15000 });
    assert.match(await page2.locator('#feed .leeg').innerText(), /Geen resultaten/);
    assert.equal(await page2.locator('#feed .tel,#feed .auteur').count(), 0);
    await page2.waitForFunction(() => window.RTGi18n && typeof window.RTGi18n.set === 'function');
    await page2.evaluate(() => RTGi18n.set('en'));
    await page2.waitForFunction(() => document.querySelector('#feed .leeg').textContent === 'No results within your current choices.');
    assert.equal((await api(base, '/api/wereld/state', {}, b)).modus, 'prive');
    await page2.evaluate(() => RTGi18n.set('nl'));
    await page2.waitForFunction(() => /Geen resultaten/.test(document.querySelector('#feed .leeg').textContent));
    assert.match(await page2.locator('#feed .leeg').innerText(), /Geen resultaten/);

    // Dezelfde route in een werkvlak houdt de inhoud, maar geen tweede balk.
    // Voor deze regel verscheen hier aantoonbaar nog de oude social-nav.
    await page2.goto(base + '/apps/wereld.html?embed=1', { waitUntil: 'domcontentloaded' });
    await page2.waitForSelector('html.ds-ingebed');
    await page2.waitForSelector('#feed .leeg');
    assert.equal(await page2.locator('.social-nav').isVisible(), false);
    assert.equal(await page2.locator('main .living-intro').isVisible(), true);
    assert.equal(await page2.locator('.ds-edge__balk').count(), 0);
    assert.deepEqual(fouten, [], 'geen JS-fouten tijdens het scherm');
  } finally {
    if (browser) await browser.close();
    await stopHard(child);
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
  }
});
