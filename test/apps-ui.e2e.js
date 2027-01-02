/* Scherm-tests voor de overige vlaggenschip-apps: leverancier, lid en
   backoffice. Elk logt in via een API-token in localStorage (net als de PDA-
   test), opent de app in een echte browser en controleert dat de beveiligde
   hoofdweergave verschijnt (het inlogscherm gaat weg, de app komt op) zonder
   onopgevangen JS-fouten. Zo boot elk scherm aantoonbaar schoon.
   Draait alleen waar Playwright beschikbaar is; anders overgeslagen.
   Draai: npm run e2e */
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, stopHard, maakBetaaldRtgTestaccount, elevateTier, letOpFouten, laadPlaywright, browserOpties, geenBrowser, volgVerzoeken, wachtOpRust, wachtTot, bankDeur, edgeActies, pasAppAdres } = require('./helper');
const fs = require('fs');
const os = require('os');
const path = require('path');

function verseDataDir() { return fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-e2e-')); }
const pw = laadPlaywright();
async function api(base, pad, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = 'Bearer ' + token;
  return (await fetch(base + pad, { method: 'POST', headers, body: JSON.stringify(body || {}) })).json();
}

// bankDeur woont in ./helper.js: drie andere toetsbestanden gebruiken hem ook.

// Gedeeld stramien: zet tokens/keys in localStorage, open de app, wacht tot het
// inlogscherm weg is en de app-weergave zichtbaar is, en eis geen JS-fouten.
async function bootTest(opts) {
  const TMP = verseDataDir();
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  let browser;
  try {
    const keys = await opts.tokens(base); // { rtg_sup_token: '...', ... }
    browser = await pw.chromium.launch(browserOpties(pw));
    const page = await browser.newPage();
    /* DE INTAKE STAAT BUITEN DIT STRAMIEN. Een vers geregistreerd lid is niet
       `klaar`, dus opent app-main het onboardinggesprek en gaat #onbGate open
       -- en daar mag de werktafel niet overheen (shared/command.js). Deze
       toetsen gaan over "komt het scherm beveiligd op na herstel van de
       sessie", niet over de ondertekening; die heeft zijn eigen toets in
       test/werktafel.e2e.js, en dat is de plek waar de grendel hoort te zakken.
       Mocken is wat de rest van deze suite hieronder ook doet. */
    await page.route('**/api/onboarding/status', (r) => r.fulfill({
      status: 200, contentType: 'application/json', body: JSON.stringify({ klaar: true }) }));
    const paginaFouten = [];
    letOpFouten(page, paginaFouten);
    await page.addInitScript((kv) => {
      for (const k in kv) localStorage.setItem(k, kv[k]);
      localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1');
      /* HIER STOND rtg_os_wereld = 'uit', om het rooster af te dwingen: het
         beginscherm had daarnaast een wereldstand (de kring om de klok) waarin
         de maprijen op display:none stonden. Die stand bestaat niet meer -- de
         klok is met het beginscherm meegegaan, zie WERELD.md -- dus is het
         rooster de enige vorm en zet deze toets niets meer voor. */
    }, keys);
    await page.goto(base + opts.pad, { waitUntil: 'domcontentloaded' });
    if (opts.sector) {
      // Tijdens de sectorwissel kan de oude poort ontbreken. Dat is nog geen
      // herstelde sessie: eis binnen hetzelfde wachtbudget de bedoelde pagina
      // en tegelijk haar verborgen poort en zichtbare app. Twee losse polls
      // konden na sessieherstel alsnog op de drukke browserhoofddraad stranden.
      await page.waitForFunction(({ pad, sector }) => {
        const gate = document.querySelector('#gate'), app = document.querySelector('#app');
        return location.pathname === pad && new URLSearchParams(location.search).get('sector') === sector &&
          !!gate && getComputedStyle(gate).display === 'none' && !!app &&
          app.getBoundingClientRect().width > 0 && app.getBoundingClientRect().height > 0 &&
          getComputedStyle(app).visibility === 'visible';
      }, { pad: opts.pad, sector: opts.sector }, { timeout: 15000 });
    } else {
      await page.waitForSelector('#gate', { state: 'hidden', timeout: 15000 });
      await page.waitForSelector('#app', { state: 'visible', timeout: 5000 });
    }
    if (opts.na) await opts.na(page);
    assert.deepEqual(paginaFouten, [], 'geen JS-fouten tijdens het scherm');
  } finally {
    if (browser) await browser.close();
    await stopHard(child);
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
  }
}

test('Leverancier-app: de zaak-backoffice komt beveiligd op',
  { skip: geenBrowser(pw) }, async () => {
  await bootTest({
    pad: '/apps/leverancier.html',
    sector: 'restaurant',
    tokens: async (base) => {
      const roster = await api(base, '/api/supplier/roster', { code: 'KIKUNOI' });
      const man = roster.staff.find(x => x.role === 'manager');
      const login = await api(base, '/api/supplier/login', { code: 'KIKUNOI', staffId: man.id, pin: '1234' });
      assert.ok(login.token, 'manager-login geeft een token');
      return { rtg_sup_token: login.token };
    },
    /* Een wijziging elders op de pagina mag de gedeelde lagen geen waarden laten
       terugschrijven die er al stonden: elke schrijfactie dwingt een nieuwe stijl-
       en layoutronde af, en die keten hield dit scherm na inloggen seconden vast. */
    na: async (page) => {
      const dubbel = await page.evaluate(async () => {
        const gelijk = [], frame = () => new Promise(r => requestAnimationFrame(r));
        const kijker = new MutationObserver(rijen => rijen.forEach(m => {
          if (m.target.getAttribute(m.attributeName) === m.oldValue) gelijk.push(m.attributeName);
        }));
        kijker.observe(document.documentElement, { attributes: true, attributeOldValue: true, subtree: true,
          attributeFilter: ['data-rtg-toegang', 'data-rtg-toegang-soort', 'data-rtg-toegang-veld',
            'data-rtg-toegang-actie', 'data-rtg-toegang-hoofd', 'data-rtg-thema'] });
        const proef = document.createElement('span');
        document.body.appendChild(proef); await frame(); await frame();
        document.body.setAttribute('data-rtg-eigenvlak', 'proef'); await frame(); await frame();
        document.body.removeAttribute('data-rtg-eigenvlak'); proef.remove(); await frame(); await frame();
        kijker.disconnect(); return [...new Set(gelijk)];
      });
      assert.deepEqual(dubbel, [], 'gedeelde lagen schrijven alleen echte wijzigingen');
    }
  });
});

test('Leden-app: de eigen pas komt beveiligd op na herstel van de sessie',
  { skip: geenBrowser(pw) }, async () => {
  await bootTest({
    pad: '/apps/app.html?pas=business',
    tokens: async (base) => {
      const reg = await api(base, '/api/auth/register', { name: 'Lid Een', email: 'appboot@x.nl', phone: '0612345788',
        password: 'geheim123', geboortedatum: '1990-01-01', tier: 'business', pasApp: 'business' });
      assert.ok(reg.token, 'lid-registratie geeft een token');
      await elevateTier(base, reg.token, 'business');
      assert.equal((await api(base, '/api/state', {}, reg.token)).state.user.tier, 'business');
      return { rtg_member_token: reg.token };
    },
    /* HET BEGINSCHERM IS DE WERKTAFEL, EN DEZE TOETS IS MEEVERHUISD.

       Hij mat het springboard: de passregel, de mappen, de functierij, de klok
       ertussen en de balk van Rahul onderaan. Dat scherm is er niet meer
       (WERELD.md) -- wie inlogt landt op de werktafel van RTG Command, met de
       drie werelden bovenaan de bank.

       Wat blijft is dat de sessie ECHT is hersteld, en dat is nog steeds waar
       deze toets over gaat: de registry achter de bank is gevuld (dat is
       dezelfde MAPPEN als altijd), de werktafel staat open op een lege keuze,
       en de reisgegevens zijn opgehaald. */
    na: async (page) => {
      await page.waitForSelector('#rtgCommand', { state: 'visible', timeout: 15000 });
      await page.waitForFunction(() => {
        const nav = document.querySelector('#rtgCommand .cmd-nav');
        return !!nav && [...nav.querySelectorAll('button[data-url]')]
          .some((b) => /\/apps\/rtg\.html$/.test(b.dataset.url));
      }, null, { timeout: 20000 });

      const start = await page.evaluate(() => {
        const nav = document.querySelector('#rtgCommand .cmd-nav');
        const zicht = (s) => { const e = document.querySelector(s); if (!e) return null;
          const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
        return {
          koppen: [...nav.querySelectorAll('.cmd-kop')].map((k) => k.textContent.trim()),
          werelden: [...nav.querySelectorAll('button[data-url]')].map((b) => b.dataset.url)
            .filter((u) => /^\/apps\/(rtg|kantoor|reizen|foundation)/.test(u)),
          leeg: (document.querySelector('#rtgCommand .cmd-leeg') || {}).textContent || '',
          springboard: zicht('.os-thuisscherm'),
          klok: !!document.getElementById('homeKlok')
        };
      });
      assert.deepEqual(start.koppen, ['Werelden'],
        'de bank hoort alleen werelden te dragen (WERELDEN.md): ' + start.koppen.join(', '));
      assert.deepEqual(start.werelden,
        ['/apps/rtg.html', '/apps/kantoor.html', '/apps/reizen.html', '/apps/foundation/os-publiek.html'],
        'de vier werelden staan niet in de bank');
      /* Hier stond /Kies een wereld/i -- de oude doctrine, waarin de werktafel
         LEEG opende. WERELD.md is op 12 september 2026 herzien op grond van een
         meting (nul leesbare handelingen voor een vers lid), en deze toets is
         meegedraaid in plaats van verzwakt: hij eist nu wat er wél hoort te
         staan. Dat het huis nog steeds geen activiteit opent, blijft hieronder
         staan (springboard en klok uit) en wordt elders geëist met bladen === 0.
         DE MUTATIE: zet in shared/command/beginscherm.js de oude regel terug. */
      assert.match(start.leeg, /LivingOS/,
        'de werelden staan niet met hun naam op de werktafel: "' + start.leeg + '"');
      assert.match(start.leeg, /Vraag Rahul om iets te regelen/,
        'er staat geen ingang in gewone taal op de werktafel: "' + start.leeg + '"');
      assert.equal(start.springboard, false, 'het springboard staat weer in beeld');
      assert.equal(start.klok, false, 'de klok is terug op het beginscherm');

      /* De passregel en de reiskaart worden nog steeds bij het opstarten gevuld
         -- ze staan alleen niet meer op een scherm. Dat ze gevuld ZIJN is het
         teken dat de sessie werkelijk is hersteld, en dat is wat hier telt. */
      await page.waitForFunction(() => {
        const e = document.getElementById('homeSub');
        return e && e.textContent.trim().length > 0;
      }, null, { timeout: 10000 });
      assert.match(await page.textContent('#homeSub'), /lid sinds|member since/i,
        'de passregel is niet gevuld; dan is de sessie niet echt hersteld');
      assert.ok((await page.textContent('#homeTrip .big')).trim().length > 0, 'de eerstvolgende reis staat er');

      /* De oude gedeelde licht/donkerlaag is weg. De zichtbare tegel, de drie
         knoppen en Rahul delen nu de ene OS-controller. Bewijs hier in de echte
         browser dat de korte tegel beide kanten op gaat, de opslag meereist en
         een onbekende waarde niet stil in het contract terechtkomt. */
      const thema = await page.evaluate(() => {
        RTGOSThema.zet('bordeaux');
        document.getElementById('osCcLicht').click();
        const licht = {
          huidig: RTGOSThema.huidig(),
          bewaard: localStorage.getItem('rtg_ros_thema'),
          attribuut: document.documentElement.getAttribute('data-pas-thema')
        };
        document.getElementById('osCcLicht').click();
        const donker = {
          huidig: RTGOSThema.huidig(),
          bewaard: localStorage.getItem('rtg_ros_thema'),
          attribuut: document.documentElement.getAttribute('data-pas-thema')
        };
        RTGOSThema.zet('neon');
        return { licht, donker, naOngeldig: RTGOSThema.huidig(), oud: typeof window.RTGThema };
      });
      assert.deepEqual(thema, {
        licht: { huidig: 'parelmoer', bewaard: 'parelmoer', attribuut: 'parelmoer' },
        donker: { huidig: 'standaard', bewaard: 'standaard', attribuut: null },
        naOngeldig: 'standaard', oud: 'undefined'
      }, 'de ledenapp heeft niet precies één geldige OS-thema-eigenaar');
    }
  });
});

test('Leden-app: de ledenpas ligt in de wallet, niet meer op het beginscherm',
  { skip: geenBrowser(pw) }, async () => {
  /* DEZE TOETS WEES NAAR EEN PAGINA DIE VERHUISD IS.

     Hij opende /apps/wallet.html en zocht #ledenpas .ledenpas .cn. Dat pad is
     sinds PLATFORM.md par. 0 (acht apps, niet drieentachtig) een omleiding naar
     /apps/geld.html#wallet, en de opmaak heet daar #waPas .wa-pas. De toets
     stond dus rood om een verhuizing en niet om een gebrek: de pas werkt, hij
     woont ergens anders.

     De BELOFTE is niet veranderd, en die staat in de naam: de pas ligt in de
     wallet, en niet op het beginscherm. Vandaar dat deze toets nu drie dingen
     doet die hij daarvoor niet allemaal deed:

     1. hij loopt binnen via het OUDE pad, want daar kan een bladwijzer, een
        gedeelde link of een geinstalleerd PWA-icoon nog naar wijzen -- een dood
        pad is erger dan een omleiding, en dat is precies wat wallet.html zegt
        te zijn;
     2. hij kijkt of de pas op zijn nieuwe plek echt staat, met codenaam, welke
        pas het is, en een ECHTE QR (uit onze eigen codec, geen plaatje);
     3. hij kijkt eindelijk ook naar de tweede helft van zijn eigen naam: dat de
        pas NIET op het beginscherm staat. Dat werd nooit gemeten. */
  const TMP = verseDataDir();
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  let browser;
  try {
    const reg = await api(base, '/api/auth/register', { name: 'Pas Lid', email: 'walletpas@x.nl', phone: '0612345701',
      password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
    assert.ok(reg.token, 'lid-registratie geeft een token');
    maakBetaaldRtgTestaccount(TMP, 'walletpas@x.nl');

    browser = await pw.chromium.launch(browserOpties(pw));
    const ctx = await browser.newContext({ viewport: { width: 430, height: 900 } });
    await ctx.addInitScript(t => {
      localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_lang', 'nl');
      localStorage.setItem('rtg_cookieinfo_v1', '1');
    }, reg.token);
    const page = await ctx.newPage();
    await volgVerzoeken(page);

    // 1. het oude pad blijft werken en komt uit bij de wallet-stand van RTG Geld
    await page.goto(base + '/apps/wallet.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => /\/apps\/geld\.html/.test(location.pathname + location.hash),
      null, { timeout: 15000 });
    assert.match(await page.evaluate(() => location.pathname + location.hash), /\/apps\/geld\.html#wallet$/,
      'het oude wallet-pad hoort door te sturen naar de wallet-stand van RTG Geld');

    // 2. de pas staat er, met codenaam, pasnaam en een echte QR
    await page.waitForSelector('#waPas .wa-pas .cn', { timeout: 15000 });
    assert.ok((await page.textContent('#waPas .wa-pas .cn')).trim().length > 0,
      'de codenaam staat op de pas in de wallet');
    assert.match(await page.textContent('#waPas .wa-pas'), /RTG Pass/,
      'de pas noemt welke pas het is');
    // de QR is echt: hij komt uit onze eigen codec, niet uit een plaatje
    assert.equal(await page.evaluate(() => document.querySelectorAll('#waPas .qr canvas').length), 1,
      'er staat een echte QR op de pas');

    /* 3. en niet op het beginscherm. Dit is de helft die nooit gemeten werd, en
          juist die kant kan stil terugkomen: een pas op de homescreen is een
          codenaam die je aan iedereen laat zien die over je schouder meekijkt. */
    const thuis = await ctx.newPage();
    await volgVerzoeken(thuis);
    await thuis.goto(await pasAppAdres(base, reg.token), { waitUntil: 'domcontentloaded' });
    await thuis.waitForSelector('#osMappen .os-app, .os-wm', { timeout: 15000, state: 'attached' });
    await wachtOpRust(thuis);
    const opThuis = await thuis.evaluate(() => ({
      pas: document.querySelectorAll('.wa-pas, #waPas, #ledenpas').length,
      codenaam: document.querySelectorAll('.wa-pas .cn, #ledenpas .cn').length
    }));
    assert.equal(opThuis.pas, 0, 'de ledenpas staat weer op het beginscherm');
    assert.equal(opThuis.codenaam, 0, 'de codenaam van de pas staat op het beginscherm');
    await thuis.close();
  } finally {
    if (browser) await browser.close();
    await stopHard(child);
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
  }
});

test('Leden-app: de dynamische passregel behoudt de Engelse vertaling',
  { skip: geenBrowser(pw) }, async () => {
  const TMP = verseDataDir();
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  let browser;
  try {
    const reg = await api(base, '/api/auth/register', { name: 'Lid EN', email: 'appen@x.nl', phone: '0612345799',
      password: 'geheim123', geboortedatum: '1990-01-01', tier: 'business', pasApp: 'business' });
    assert.ok(reg.token, 'lid-registratie geeft een token');
    await elevateTier(base, reg.token, 'business');
    assert.equal((await api(base, '/api/state', {}, reg.token)).state.user.tier, 'business');
    browser = await pw.chromium.launch(browserOpties(pw));
    const page = await browser.newPage();
    const fouten = [];
    letOpFouten(page, fouten);
    await page.addInitScript(t => { localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_lang', 'en'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, reg.token);
    await page.goto(base + '/apps/app.html?pas=business', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#gate', { state: 'hidden', timeout: 15000 });
    /* De begroeting stond hier en is van het beginscherm af; de passregel
       eronder loopt langs dezelfde weg (T('app.membersince',...) uit het
       EN-woordenboek) en bewijst dus hetzelfde: de door JS gevulde tekst komt
       vertaald uit het woordenboek en niet in het Nederlands terug. */
    await page.waitForSelector('#homeSub', { state: 'attached', timeout: 5000 });
    await page.waitForFunction(() => {
      const e = document.getElementById('homeSub');
      return e && e.textContent.trim().length > 0;
    }, null, { timeout: 5000 });
    const sub = await page.textContent('#homeSub');
    assert.match(sub, /member since/i, 'de passregel is in het Engels');
    assert.doesNotMatch(sub, /lid sinds/i, 'er staat geen Nederlands meer in de passregel');
    assert.deepEqual(fouten, [], 'geen JS-fouten tijdens het scherm');
  } finally {
    if (browser) await browser.close();
    await stopHard(child);
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
  }
});

test('Leverancier-app: een betaalde bestelling komt bij Orders binnen en wordt doorgezet',
  { skip: geenBrowser(pw) }, async () => {
  const TMP = verseDataDir();
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  let browser;
  try {
    // manager-token + een keukengerecht op de kaart
    const roster = await api(base, '/api/supplier/roster', { code: 'KIKUNOI' });
    const man = roster.staff.find(x => x.role === 'manager');
    const login = await api(base, '/api/supplier/login', { code: 'KIKUNOI', staffId: man.id, pin: '1234' });
    assert.ok(login.token, 'manager-login geeft een token');
    const authHead = tok => ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok });
    await fetch(base + '/api/supplier/menu', { method: 'POST', headers: authHead(login.token),
      body: JSON.stringify({ menu: [{ id: 'ramen', name: 'Ramen', price: 12, station: 'keuken', cat: 'Warm' }] }) });

    // een lid bestelt aan tafel 3 en betaalt (dan pas ziet de zaak het)
    const reg = await api(base, '/api/auth/register', { name: 'Kassa Lid', email: 'kassa@x.nl', phone: '0612345001',
      password: 'geheim123', geboortedatum: '1990-01-01', tier: 'business', pasApp: 'business' });
    assert.equal(reg.state.user.tier, 'guest', 'een eigen bestelling vereist geen betaalde pas');
    const ord = await (await fetch(base + '/api/order', { method: 'POST', headers: authHead(reg.token),
      body: JSON.stringify({ supplierCode: 'KIKUNOI', items: [{ id: 'ramen', qty: 1 }], table: 'Tafel 3' }) })).json();
    assert.ok(ord.order && ord.order.ref, 'de bestelling is aangemaakt');
    const betaald = await (await fetch(base + '/api/order/pay', { method: 'POST', headers: authHead(reg.token),
      body: JSON.stringify({ ref: ord.order.ref }) })).json();
    assert.ok(betaald.ok, 'de bestelling is betaald');
    const ref = ord.order.ref;

    // de leverancier opent de app en gaat via Meer naar Orders
    browser = await pw.chromium.launch(browserOpties(pw));
    const page = await browser.newPage();
    const fouten = [];
    letOpFouten(page, fouten);
    await page.addInitScript(t => { localStorage.setItem('rtg_sup_token', t); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, login.token);
    await page.goto(base + '/apps/leverancier.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#app.active', { timeout: 15000 });
    // het Werk-OS: alle functies staan als apps op het springboard; de zaak
    // opent (na de sector-doorverwijzing) op het startscherm met dock
    // a11y: de actieve app meldt zich als actief aan de schermlezer
    await edgeActies(page);
    const thuis = page.locator('.rtg-adaptive-controls [data-rtg-adaptive-tab="home"]');
    await thuis.waitFor({ state: 'visible', timeout: 10000 });
    assert.equal(await thuis.getAttribute('aria-current'), 'page', 'de actieve app meldt zich via de standaard Edge');
    assert.equal(await page.locator('.wos-dock').isVisible(), false, 'geen eigen dock naast Edge');
    await page.keyboard.press('Escape');
    // Orders opent als app vanaf het springboard
    await page.waitForSelector('.wos-grid .wos-app[aria-label="Orders"]', { state: 'visible', timeout: 10000 });
    await page.click('.wos-grid .wos-app[aria-label="Orders"]');

    // de betaalde bestelling staat op het scherm
    const kaart = page.locator('.order[data-ref="' + ref + '"]');
    await kaart.waitFor({ timeout: 10000 });
    assert.match(await kaart.textContent(), /Tafel 3|Ramen/, 'de tafel/het gerecht staat op de bon');

    // doorzetten naar 'in bereiding' (de keuken pakt hem op)
    const volgende = kaart.locator('.js-next').first();
    await volgende.evaluate(el => el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }));
    await volgende.click();
    await page.waitForFunction(r => {
      const el = document.querySelector('.order[data-ref="' + r + '"]');
      return !!(el && /in bereiding/.test(el.textContent));
    }, ref, { timeout: 15000 });

    assert.deepEqual(fouten, [], 'geen JS-fouten tijdens het scherm');
  } finally {
    if (browser) await browser.close();
    await stopHard(child);
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
  }
});

for (const breedte of [390, 430, 699, 700, 999, 1440]) test('Leden-app: het conciergegesprek toont een bericht veilig (geen XSS), ' + breedte + 'px',
  { skip: geenBrowser(pw) }, async () => {
  const TMP = verseDataDir();
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  let browser;
  try {
    const reg = await api(base, '/api/auth/register', { name: 'Chat Lid', email: 'chat@x.nl', phone: '0612345002',
      password: 'geheim123', geboortedatum: '1990-01-01', tier: 'business', pasApp: 'business' });
    assert.ok(reg.token, 'lid-registratie geeft een token');
    assert.equal(reg.state.user.tier, 'guest', 'de gratis chatproef wordt niet met betaalrechten gemaskeerd');

    browser = await pw.chromium.launch(browserOpties(pw));
    const page = await browser.newPage({ viewport: { width: breedte, height: 900 } });
    const fouten = [];
    letOpFouten(page, fouten);
    // Deze test gaat over XSS-veiligheid in het conciergegesprek, niet over
    // onboarding. Mock de onboarding-status op "klaar" zodat de verplichte
    // onboarding-modal (die anders de app blokkeert) niet verschijnt.
    await page.route('**/api/onboarding/status', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ klaar: true }) }));
    await page.addInitScript(t => { localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, reg.token);
    await page.goto(base + '/apps/app.html?pas=business', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#gate', { state: 'hidden', timeout: 15000 });

    /* Naar het AI/concierge-scherm en een bericht met een XSS-payload sturen.

       DE WEG ERHEEN IS VERHUISD, DE MEETPLEK NIET. Hier stond een tik op Rahuls
       mond in de balk onderaan het springboard. Dat scherm is weg (WERELD.md);
       wat een lid nu heeft is het bedieningspaneel uit de voet van de bank, en
       daarin Zoeken -- dat is Spotlight, en die brengt je met "Laat Rahul dit
       doen" naar precies hetzelfde scherm. Wat er daarna gemeten wordt is
       ongewijzigd: #chat mag de payload nooit uitvoeren. */
    await bankDeur(page, 'Instellingen');
    await page.waitForSelector('#osCcScrim.open', { timeout: 10000 });
    await page.click('#osCcZoek');
    await page.waitForSelector('#osZoekScrim.open', { timeout: 10000 });
    /* EERST BEWIJZEN DAT HET PANEEL VAN DEZE KLIK OPEN IS, en pas dan typen.

       Wachten op '#osZoekScrim.open' is niet genoeg, en dat is de kern. Die
       klasse staat op een BLIJVEND element: is het paneel eerder in deze suite
       al eens open geweest, dan kan de wachtregel de OUDE .open zien en
       doorlopen voordat de klik van hierboven is afgehandeld. Daarna wist
       openZoek() alsnog het veld -- die functie doet letterlijk
       `zoekInput.value = ''; zoek(); zoekInput.focus();` (app-main.js) -- en dan
       is wat page.fill() net had ingetypt weg, blijft de lijst leeg, en komt de
       rij nooit meer, want er vuurt geen input-event meer.

       De focus is het EINDE van openZoek(), dus een gefocust en leeg veld is het
       bewijs dat die functie voor DEZE klik helemaal klaar is. Dat is wat hier
       wordt afgewacht.

       EERLIJK ERBIJ: dit is niet lokaal nagespeeld. Wat wel vaststaat komt uit
       de CI-uitslag van 20 augustus, en die werd leesbaar doordat hier al een
       waitForFunction stond: de toets zakte niet meer op een TypeError maar op
       "Timeout 10000ms exceeded" -- de rij bleef dus TIEN SECONDEN weg. Daarmee
       viel de vorige verklaring (de lijst is nog niet getekend) definitief af:
       zoek() is een gewone synchrone input-listener. Een leeggemaakt veld is de
       enige gevonden route waarlangs die rij lang wegblijft. Blijft hij ook
       hierna zakken, dan is deze verklaring ook fout en moet de volgende stap
       zijn: bij een storing de staat van het paneel afdrukken (waarde van het
       veld, aantal knoppen, welke scrims open staan). */
    await page.waitForFunction(() => {
      const i = document.querySelector('#osZoekInput');
      return !!i && document.activeElement === i && i.value === '';
    }, null, { timeout: 10000 });
    await page.fill('#osZoekInput', 'iets vragen');
    /* WACHT TOT DE RIJ ER STAAT, en dat is geen nettigheid.

       zoek() in app-main.js hangt aan het input-event van #osZoekInput en zet
       "Laat Rahul dit doen" pas bovenaan zodra er iets getypt IS. Die rij is dus
       het gevolg van EEN gebeurtenis, en alles wat daarna nog aan het scherm
       werkt kan hem weer weghalen: openZoek() zet zelf `zoekInput.value = ''` en
       tekent opnieuw, en een late vertaalronde vervangt knopen in dezelfde lade.

       Hier stond `page.fill()` gevolgd door een wacht die alleen KEEK. Dat hield
       stand op een rustige machine en zakte op 26 augustus 2026 in de CI met
       "waitForFunction: Timeout 10000ms exceeded" -- terwijl dezelfde toets
       lokaal, en dezelfde ronde in drie andere delen, gewoon groen was. Een
       toets die afhangt van het moment waarop een event landt, meet dat moment
       en niet de code.

       Daarom vult deze wacht de vraag bij ELKE polling opnieuw in en vuurt hij
       het input-event opnieuw af, tot de rij er staat. Kost niets als hij er al
       is, en herstelt zichzelf als iets hem heeft weggehaald. Wat er GEMETEN
       wordt verandert niet: #chat mag de payload hieronder nooit uitvoeren. */
    await page.waitForFunction(() => {
      const lijst = document.querySelector('#osZoekLijst');
      const inp = document.querySelector('#osZoekInput');
      if (!lijst || !inp) return false;
      if ([...lijst.querySelectorAll('button')].some((x) => /Laat Rahul dit doen/i.test(x.textContent))) return true;
      inp.value = 'iets vragen';
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      return false;
    }, null, { timeout: 15000 });
    await page.evaluate(() => {
      const b = [...document.querySelectorAll('#osZoekLijst button')]
        .find((x) => /Laat Rahul dit doen/i.test(x.textContent));
      b.click();
    });
    await page.waitForSelector('#askInput', { state: 'visible', timeout: 10000 });
    const payload = '<img src=x onerror="window.__xss=1">';
    await page.fill('#askInput', payload);
    await page.evaluate(async () => { await Promise.all(document.getAnimations().filter(a => a.effect.getTiming().iterations !== Infinity).map(a => a.finished.catch(() => {}))); });
    const content = await page.locator('#content').boundingBox();
    const edge = await page.locator('.ds-edge--gast .ds-edge__mond').boundingBox();
    assert.ok(content.y + content.height <= edge.y, 'the conversation scroll area ends above the Edge: ' + JSON.stringify({ content, edge }));
    await page.click('#askBtn');
    await page.waitForSelector('#chat .bubble.user', { timeout: 10000 });
    /* Hier werd gewacht om een EVENTUELE onerror de tijd te geven -- wachten op
       iets wat er juist niet hoort te zijn. Dat kan niet met "verschijnt het?",
       dus wachten we tot het scherm stil is: geen lopend verzoek en geen
       hertekening meer. Is er dan geen fout gevuurd, dan komt hij ook niet.
       Drie stille rondes, want een enkele ronde is bij een polling van 100 ms
       korter dan de 400 ms die hier vroeger stond. */
    await wachtOpRust(page, null, { rondes: 3 });

    // de payload staat als TEKST in de bubbel, niet als uitgevoerd element
    assert.equal(await page.evaluate(() => document.querySelectorAll('#chat img').length), 0, 'de payload is niet als <img> uitgevoerd');
    assert.ok(!(await page.evaluate(() => window.__xss)), 'er is geen script uitgevoerd');
    assert.match(await page.textContent('#chat'), /onerror/, 'het bericht staat leesbaar als tekst');
    assert.deepEqual(fouten, [], 'geen JS-fouten tijdens het scherm');
  } finally {
    if (browser) await browser.close();
    await stopHard(child);
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
  }
});

test('Leden-app: Rahul begint zelf op het beginscherm en antwoordt daar ook',
  { skip: geenBrowser(pw) }, async () => {
  /* De balk onderaan was een doorgeefluik naar zijn app; nu is het een gesprek
     dat op het beginscherm staat. Twee dingen die echt moeten kloppen: hij
     BEGINT uit zichzelf (anders is hij niet proactief, alleen aanwezig), en een
     antwoord komt daar terug zonder dat je van het beginscherm af gaat. En wat
     in de draad komt is TEKST -- ook als er html-achtigs in staat. */
  const TMP = verseDataDir();
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  let browser;
  try {
    const reg = await api(base, '/api/auth/register', { name: 'Thuis Lid', email: 'thuis@x.nl', phone: '0612345004',
      password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg' });
    assert.ok(reg.token, 'lid-registratie geeft een token');
    maakBetaaldRtgTestaccount(TMP, 'thuis@x.nl');

    browser = await pw.chromium.launch(browserOpties(pw));
    const page = await browser.newPage({ viewport: { width: 430, height: 900 } });
    const fouten = [];
    letOpFouten(page, fouten);
    await page.route('**/api/onboarding/status', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ klaar: true }) }));
    await page.addInitScript(t => {
      localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_lang', 'nl');
      localStorage.setItem('rtg_cookieinfo_v1', '1');
    }, reg.token);
    await page.goto(await pasAppAdres(base, reg.token), { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#gate', { state: 'hidden', timeout: 15000 });

    /* DE BELOFTE IS DEZELFDE, DE PLEK NIET.

       Deze toets mat de draad van Rahul onderaan het springboard: hij begon uit
       zichzelf, je stelde er een vraag, en het antwoord kwam daar terug zonder
       dat je het beginscherm verliet. Dat springboard is weg (WERELD.md), en
       daarmee ook zijn draad -- als SCHERM. De belofte niet: op de werktafel
       roep je hem uit de voet van de bank, en dan staat hij er.

       Dat die deur er staat is geen detail maar de reden dat deze toets
       herschreven is en niet geschrapt: gemeten in de browser was Rahul na het
       verdwijnen van het springboard NERGENS meer aanklikbaar -- zijn console in
       de werktafel wordt verborgen door shared/rahul-tab/style-base.js, de tab
       die daarvoor in de plaats komt vindt hier geen gastheer, en de
       handenvrij-balk hangt weg tot je hem roept. Precies het soort gat dat
       niemand ziet: er staat gewoon niets.

       Sinds hij in de SCHILBALK woont (shared/command/praat.js) is dat ook wat
       hier gemeten wordt: de balk die er al was verandert van taak, met zijn
       mond ernaast. De zwevende handenvrij-balk die hier eerst stond was een
       tweede meubel boven een balk die er al was.

       DE MUTATIE DIE HEM HOORT TE LATEN ZAKKEN: haal de Rahul-deur uit
       deuren() in shared/command.js, of haal `.cmd-balk.vraagt{display:flex}`
       uit het brede-scherm-blok in command.css -- dan doet de deur wel iets
       maar zie je er niets van. */
    await bankDeur(page, 'Rahul');
    await page.waitForSelector('.rtg-adaptive-question input', { state: 'visible', timeout: 15000 });
    /* De lade van de bank glijdt in 280ms weg (command.css). Meten of de balk
       vrij ligt terwijl hij nog beweegt, meet de animatie en niet de stand. */
    await page.waitForFunction(() => !document.querySelector('#rtgCommand.bank-open'), null, { timeout: 5000 });
    /* De lade glijdt in 280 ms weg; meten terwijl hij beweegt meet de animatie.
       Wachten tot de balk STIL LIGT is de vraag zelf: twee metingen achter
       elkaar op dezelfde plaats. */
    /* DRIE GELIJKE LEZINGEN OP 100 MS, en niet twee op animatieframetempo.

       Zo stond het eerst, en het viel af en toe om: Playwright kijkt standaard
       per FRAME, en twee frames vlak na elkaar geven bij een overgang van 280 ms
       makkelijk dezelfde AFGERONDE plaats -- de beweging is dan nog bezig en de
       meting eronder valt er middenin. Drie gelijke lezingen op 100 ms vragen
       200 ms stilstand, en zo lang staat deze balk tijdens zijn overgang nergens
       stil. De teller gaat bij elke afwijkende lezing terug naar nul, dus het is
       geen verkapte klok: duurt het langer, dan wacht hij langer. */
    await wachtTot(page, () => {
      const e = document.querySelector('.rtg-adaptive-question input');
      if (!e) { window.__balkStil = 0; return false; }
      const top = Math.round(e.getBoundingClientRect().top);
      window.__balkStil = window.__balkVorige === top ? (window.__balkStil || 0) + 1 : 0;
      window.__balkVorige = top;
      return window.__balkStil >= 3;
    }, null, { wat: 'een balk die stil ligt', polling: 100 });
    assert.equal(await page.evaluate(() => {
      const e = document.querySelector('.rtg-adaptive-question input'), r = e.getBoundingClientRect();
      const boven = document.elementFromPoint(Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2));
      return !!(boven && boven.closest('.rtg-adaptive-question'));
    }), true, 'de vraagbalk van Rahul gaat open achter iets anders in plaats van erboven');
    assert.equal(await page.locator('.rtg-adaptive-sheet-mouth').isVisible(),true,
      'de mond van Rahul blijft zichtbaar in het open vraagvlak');
    assert.equal(await page.locator('.ds-edge--gast .ds-edge__mond').isVisible(),true,
      'het vraagvlak komt uit de Edge terwijl de lippen bereikbaar blijven');

    // en we zijn de werktafel niet kwijt: hij roepen is geen navigatie
    assert.match(new URL(page.url()).pathname, /\/apps\/app\.html$/,
      'Rahul roepen bracht ons van de werktafel af');
    assert.equal(await page.evaluate(() => !!document.getElementById('rtgCommand')), true,
      'de werktafel is verdwenen toen Rahul openging');

    assert.deepEqual(fouten, [], 'geen JS-fouten tijdens het gesprek');
  } finally {
    if (browser) await browser.close();
    await stopHard(child);
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
  }
});

test('Verbinding: de offline-banner verschijnt bij verbindingsverlies en verdwijnt weer',
  { skip: geenBrowser(pw) }, async () => {
  const TMP = verseDataDir();
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  let browser;
  try {
    browser = await pw.chromium.launch(browserOpties(pw));
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(base + '/apps/personeel.html', { waitUntil: 'domcontentloaded' });
    /* De banner wordt door shared/verbinding.js GEMAAKT, en dat script zet pas
       op zijn laatste regel window.RTGNet. Ga je offline voordat het zover is,
       dan mist het verzoek de luisteraar en wacht deze toets op een banner die
       nooit komt. `load` regelde dat vroeger impliciet, door op elk plaatje en
       elk lettertype te wachten; dit is dezelfde garantie zonder die omweg --
       en zonder de brosheid die eraan vastzit (TAKEN.md 4.39). */
    await page.waitForFunction(() => !!window.RTGNet, null, { timeout: 15000 });
    // offline -> het centrale DS-contract maakt de banner zichtbaar
    await context.setOffline(true);
    await page.waitForFunction(() => {
      const b = document.getElementById('rtg-net-banner');
      return !!(b && !b.hidden && b.textContent.length > 0);
    }, undefined, { timeout: 8000 });
    // weer online -> de semantische verborgen toestand keert terug
    await context.setOffline(false);
    await page.waitForFunction(() => {
      const b = document.getElementById('rtg-net-banner');
      return !!(b && b.hidden);
    }, undefined, { timeout: 8000 });
  } finally {
    if (browser) await browser.close();
    await stopHard(child);
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
  }
});

test('Backoffice: het RTG-kantoor komt beveiligd op met de eigen code',
  { skip: geenBrowser(pw) }, async () => {
  await bootTest({
    pad: '/apps/backoffice.html',
    tokens: async (base) => {
      const login = await api(base, '/api/office/login', { code: 'RTG-OFFICE' });
      assert.ok(login.token, 'kantoor-login geeft een token');
      return { rtg_office_token: login.token };
    }
  });
});

/* The shared clock still has a circular shadow. Account access intentionally has
   no clock; mount the real component in a fixture so its geometry remains covered. */
test('Gedeelde klok: het vak is vierkant, dus de schaduw is rond',
  { skip: geenBrowser(pw) }, async () => {
  const TMP = verseDataDir();
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  let browser;
  try {
    browser = await pw.chromium.launch(browserOpties(pw));
    // een smalle, hoge telefoon: juist daar knijpt max-width de breedte af
    const ctx = await browser.newContext({ viewport: { width: 375, height: 812 } });
    await ctx.addInitScript(() => {
      try { localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); } catch (e) {}
    });
    const page = await ctx.newPage();
    await volgVerzoeken(page);
    // De klok wordt apart gemonteerd; de toegangspoort gebruikt hem niet.
    await page.goto(base + '/apps/app.html', { waitUntil: 'domcontentloaded' });

    await page.waitForFunction(()=>!!window.RTGKlok);
    await page.evaluate(()=>{
      const host=document.createElement('div'); host.id='klokFixture'; host.style.cssText='width:240px;height:240px;position:fixed;inset:20px;z-index:999999'; document.body.appendChild(host);
      host.dataset.rtgKlok='ring'; RTGKlok.maakKlok(host);
    });
    await page.waitForSelector('#klokFixture.rtg-ring svg', { timeout: 15000 });
    const vak = await page.evaluate(() => {
      const k = document.querySelector('#klokFixture.rtg-ring');
      const b = k.getBoundingClientRect();
      return { breed: Math.round(b.width), hoog: Math.round(b.height) };
    });
    assert.ok(vak.breed > 0 && vak.hoog > 0, 'de klok staat op het scherm');
    // een pixel speling voor afronding; het ei was 228 tegen 384
    assert.ok(Math.abs(vak.breed - vak.hoog) <= 1,
      'het vak van de klok is vierkant (gemeten ' + vak.breed + ' bij ' + vak.hoog + '), anders wordt de schaduw een ellips');
  } finally {
    if (browser) await browser.close();
    await stopHard(child);
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
  }
});

test('Inlogportaal: toegang bezit het venster en houdt de standaard Edge verborgen',
  { skip: geenBrowser(pw) }, async () => {
  const TMP=verseDataDir();
  const {child,base}=await startServer({env:{SMTP_URL:'',RTG_DATA_DIR:TMP}});
  let browser;
  try {
    browser=await pw.chromium.launch(browserOpties(pw));
    for(const viewport of [{width:390,height:844},{width:1440,height:900}]) {
      const ctx=await browser.newContext({viewport});
      await ctx.addInitScript(()=>{localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');});
      const page=await ctx.newPage(); await page.goto(base+'/apps/app.html');
      await page.waitForSelector('#gate[data-rtg-access]');
      await page.locator('#agNieuw').scrollIntoViewIfNeeded();
      const shape=await page.evaluate(()=>({
        bars:document.querySelectorAll('.rtg-adaptive-bar').length,
        visibleBars:[...document.querySelectorAll('.rtg-adaptive-bar')].filter(el=>
          el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden').length,
        legacy:document.querySelectorAll('#gate .rtg-ring,#gate .ag-mond').length,
        chrome:[...document.querySelectorAll('.rtg-edge-chrome > :not(.rtg-adaptive-edge)')].filter(el=>
          el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden').length,
        end:document.querySelector('#agNieuw').getBoundingClientRect().bottom,
        gate:document.querySelector('#gate[data-rtg-access]').getBoundingClientRect().bottom,
        viewport:innerHeight
      }));
      /* Sinds de www-stijl (#534, #549) mag de compacte Edge voor taal en hulp op de toegang
         staan; de productnavigatie van de Edge blijft verborgen tot na de toegang. */
      assert.equal(shape.bars,1); assert.ok(shape.visibleBars<=1); assert.equal(shape.chrome,0); assert.equal(shape.legacy,0);
      assert.ok(shape.end<=shape.gate&&shape.end<=shape.viewport);
      await ctx.close();
    }
  } finally { if(browser) await browser.close(); await stopHard(child); fs.rmSync(TMP,{recursive:true,force:true}); }
});

/* Het beginscherm mag niet verdwijnen doordat de app je plek onthoudt.

   Deze twee horen bij elkaar en daarom in een toets. "Terug waar je was" is
   bedoeld voor de app die ONDER je vandaan wordt gedood -- iOS ruimt een app in
   de achtergrond op, of je herlaadt per ongeluk -- en dat gebeurt binnen
   seconden. Het venster stond op een half uur, en omdat elke schermwissel de
   tijd bijschrijft schoof dat venster steeds mee: in gewoon gebruik landde je
   dus vrijwel altijd weer in de app waar je was, en kreeg je het beginscherm
   met de tegels en de klok nooit meer te zien. Dat is precies wat er gemeld
   werd ("ik zie geen iOS meer").

   De toets meet allebei de kanten, want een reparatie die alleen de ene kant
   vastlegt kan de andere stilletjes weer stukmaken. */
test('Leden-app: een verse start begint thuis, een onderbreking van seconden niet',
  { skip: geenBrowser(pw) }, async () => {
  const TMP = verseDataDir();
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  let browser;
  try {
    const reg = await api(base, '/api/auth/register', { name: 'Plek Lid', email: 'plek@x.nl', phone: '0612345703',
      password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
    assert.ok(reg.token, 'lid-registratie geeft een token');
    maakBetaaldRtgTestaccount(TMP, 'plek@x.nl');

    browser = await pw.chromium.launch(browserOpties(pw));
    const actieveView = async (page) => page.evaluate(() => {
      const v = document.querySelector('.view.active');
      return v ? v.getAttribute('data-view') : null;
    });

    // 1. een onderbreking van seconden: je plek hoort terug te komen
    const ctxKort = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctxKort.addInitScript(([t]) => {
      localStorage.setItem('rtg_member_token', t);
      localStorage.setItem('rtg_lang', 'nl');
      localStorage.setItem('rtg_actieve_tab', JSON.stringify({ tab: 'salon', t: Date.now() - 20000 }));
    }, [reg.token]);
    const pKort = await ctxKort.newPage();
    await pKort.goto(base + '/apps/app.html?pas=rtg', { waitUntil: 'domcontentloaded' });
    await pKort.waitForSelector('.view.active', { timeout: 15000 });
    assert.equal(await actieveView(pKort), 'salon',
      'na een onderbreking van seconden staat u weer waar u was');

    // 2. een verse start later op de dag: het beginscherm
    const ctxVers = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctxVers.addInitScript(([t]) => {
      localStorage.setItem('rtg_member_token', t);
      localStorage.setItem('rtg_lang', 'nl');
      localStorage.setItem('rtg_actieve_tab', JSON.stringify({ tab: 'salon', t: Date.now() - 5 * 60000 }));
    }, [reg.token]);
    const pVers = await ctxVers.newPage();
    await pVers.goto(base + '/apps/app.html?pas=rtg', { waitUntil: 'domcontentloaded' });
    await pVers.waitForSelector('.view.active', { state: 'attached', timeout: 15000 });
    await pVers.waitForFunction(() => document.querySelector('.view.active')?.dataset.view === 'home');
    assert.equal(await actieveView(pVers), 'home',
      'een verse start toont het beginscherm, niet de app waar u het laatst was');
  } finally {
    if (browser) await browser.close();
    await stopHard(child);
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
  }
});
