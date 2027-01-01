/* HET LEDENSCHERM VAN RTG COMMERCE IN EEN ECHTE BROWSER: de mand en de weg terug.

   WAAROM DEZE TOETS BESTAAT

   test/commerce-scherm.e2e.js legt het ONDERNEMERSscherm af
   (/apps/leverancier-commerce.html). Het ledenscherm /apps/commerce.html --
   de etalage, de mand en het retourformulier -- had geen enkele toets die de
   weg werkelijk aflegde; scripts/schermen.js telde hem als scherm zonder
   eigen toets. De commerce-kern heeft servertoetsen genoeg, maar die bewijzen
   niet dat een lid met zijn sessie de mand vult langs dezelfde API en daarna
   op het scherm leest wat COMMERCE.md belooft.

   WAT DIT VASTLEGT, EN WELKE GRENS

   1. EEN MAND IS NIET EEN BEVESTIGING (COMMERCE.md par. 5). Met twee
      verkopers in de mand toont het scherm twee afrekeningen, elk met zijn
      eigen deur, en de zin van de server dat elk zijn eigen deel bevestigt en
      RTG niets namens hen. Er staat nergens een knop "betaal alles".
   2. WAT NIET TE KOOP IS KRIJGT GEEN KNOP MAAR EEN REDEN. De etalage van een
      restaurant toont zijn zaak onder "staat er niet bij" met de uitleg
      erbij, en zonder "In de mand".
   3. EEN RETOUR WORDT KLAARGEZET EN NIET UITGEVOERD (COMMERCE.md par. 6,
      GELD.md par. 3). Een aanvraag zonder bestelkenmerk wordt geweigerd MET
      reden op het scherm; een goede aanvraag staat daarna in de stand
      "gevraagd", zonder besluit, zonder bedrag dat als betaald leest en
      zonder knop waarmee de koper hem zelf verder duwt -- en de server weigert
      dat laatste ook als je het buiten het scherm om probeert.

   NIET BEPROEFD: de overdracht naar de deur van het domein (shared/overdracht.js
   heeft zijn eigen toets) en de verkoperskant van de retour (die staat achter
   supplierAuth, in test/commerce-retour.test.js).

   Draai los: node --test test/commerce-mand-scherm.e2e.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, edgeActies, maakBetaaldRtgTestaccount, letOpFouten, laadPlaywright, browserOpties, geenBrowser } = require('./helper');

const pw = laadPlaywright();

// Een gemiste route of vastgelopen response moet een gerichte fout geven,
// niet de hele CI-shard 45 minuten laten hangen. De timer wordt altijd gewist.
async function begrensd(werk, wat, ms = 20000) {
  let klok;
  try {
    return await Promise.race([werk, new Promise((resolve, reject) => {
      klok = setTimeout(() => reject(new Error(wat + ' kwam niet binnen ' + ms + 'ms')), ms);
    })]);
  } finally { clearTimeout(klok); }
}

async function post(base, pad, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const r = await fetch(base + pad, { method: 'POST', headers, body: JSON.stringify(body || {}) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}

test('RTG Commerce: een lid vult zijn mand bij twee verkopers, leest dat RTG niets bevestigt, en zet een retour klaar',
  { skip: geenBrowser(pw) }, async () => {
    const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-commerce-mand-'));
    const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
    let browser;
    try {
      const u = Date.now().toString().slice(-8) + Math.floor(Math.random() * 90 + 10);
      const reg = await post(base, '/api/auth/register', { name: 'Koper', email: 'cm' + u + '@x.nl',
        phone: '06' + u.slice(0, 8), password: 'geheim12345', geboortedatum: '1990-03-03',
        tier: 'rtg', pasApp: 'rtg' });
      assert.ok(reg.body.token, 'het lid is aangemeld: ' + JSON.stringify(reg.body).slice(0, 160));
      const lid = reg.body.token;

      /* Een TWEEDE verkoper met iets dat te bevestigen is, uit dezelfde bron
         als het scherm (het aanbod van de server) en niet uit een vaste code:
         de koopbaar-id's veranderen per server, en welke zaken er zijn is van
         de zaaiset. Maison Solène is de eerste (die heeft ook retour). */
      const aanbod = await post(base, '/api/commerce/aanbod', {}, lid);
      const tweede = (aanbod.body.koopbaren || []).find(k => k.aanbieder && k.aanbieder.code
        && k.aanbieder.code !== 'MAISON' && (k.werkwoorden || []).includes('bevestig')
        && !k.prijsvraag && k.prijs && k.prijs.bedrag > 0 && !k.prijs.vanaf);
      assert.ok(tweede, 'de zaaiset heeft een tweede verkoper met iets dat te kopen is');

      /* Een echte aankoop bij Maison: alleen wat het lid kocht, kan terug. */
      const chef = (await post(base, '/api/supplier/roster', { code: 'MAISON' })).body.staff.find(x => x.role === 'manager');
      const zaak = (await post(base, '/api/supplier/login', { code: 'MAISON', staffId: chef.id, pin: '1234' })).body.token;
      const teRetour = (aanbod.body.koopbaren || []).find(k => k.aanbieder && k.aanbieder.code === 'MAISON' && (k.werkwoorden || []).includes('retour'));
      maakBetaaldRtgTestaccount(TMP, 'cm' + u + '@x.nl');
      const codenaam = (await post(base, '/api/state', {}, lid)).body.state.user.codename;
      await post(base, '/api/retail/wishlist', { supplierCode: 'MAISON', artikelId: teRetour.id.split(':')[2] }, lid);
      const vloer = (await post(base, '/api/supplier/retail', {}, zaak)).body.retail;
      const koop = await post(base, '/api/supplier/retail/verkoop', { klantKey: vloer.klanten.find(k => k.codenaam === codenaam).key, codenaam, method: 'contant',
        regels: [{ vsku: vloer.artikelen.find(a => a.id === teRetour.id.split(':')[2]).varianten.find(v => v.voorraad > 0).vsku, aantal: 1 }] }, zaak);
      assert.equal(koop.status, 200, JSON.stringify(koop.body).slice(0, 200));

      browser = await pw.chromium.launch(browserOpties(pw));
      // Deze proef vertraagt echte netwerkresponses via page.route. Een actieve
      // service worker kan die interceptie omzeilen; SW/offline heeft eigen tests.
      const ctx = await browser.newContext({ viewport: { width: 900, height: 900 }, serviceWorkers: 'block' });
      await ctx.addInitScript((token) => {
        localStorage.setItem('rtg_member_token', token);
        localStorage.setItem('rtg_lang', 'nl');
        localStorage.setItem('rtg_cookieinfo_v1', '1');
      }, lid);
      const page = await ctx.newPage();
      const fouten = letOpFouten(page, []);
      /* EEN ANDERE VERKOPER KIEZEN, EN WACHTEN OP DIE VERKOPER. tekenEtalage()
         zet eerst "Laden…" en vervangt #etalage pas als het antwoord er is; wie
         alleen op een .waarom of een knop wacht, kan de etalage van de VORIGE
         verkoper te pakken krijgen. Onder belasting gebeurde dat ook (gate van
         2 september 2026: de "Op aanvraag"-regel van de eerste verkoper stond
         nog toen KIKUNOI gekozen was). Daarom: het antwoord voor precies deze
         code afwachten, en daarna de kop "Te koop" van de nieuwe etalage. */
      const kies = async (code) => {
        const klaar = page.waitForResponse(r => r.url().endsWith('/api/commerce/etalage')
          && String(r.request().postData() || '').includes('"' + code + '"'), { timeout: 20000 });
        await page.selectOption('#kies', code);
        assert.equal((await klaar).status(), 200, 'de etalage van ' + code + ' komt van de server');
        await page.waitForFunction(c => document.querySelector('#etalage').dataset.verkoper === c
          && document.querySelector('#etalage').getAttribute('aria-busy') === 'false', code, { timeout: 15000 });
      };
      await page.goto(base + '/apps/commerce.html', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => document.querySelectorAll('#kies option[value]').length > 0
        && document.querySelectorAll('#meters .meter').length === 8, null, { timeout: 20000 });
      assert.match(await page.locator('#meting-n').textContent(), /\d+ koopbaren/, 'de meting telt de levende koopbaren');

      // A slow response from the previous seller must never replace the new
      // selection. Hold a real Maison response, select Kikunoi, then release it.
      await kies('KIKUNOI');
      let releaseOld, oldReady, oldFailed, routeError;
      const release = new Promise(r => { releaseOld = r; });
      const ready = new Promise((resolve, reject) => { oldReady = resolve; oldFailed = reject; });
      // De route kan al falen terwijl selectOption nog bezig is; de fout blijft
      // via ready/routeError bepalend, zonder een onbehandelde promise rejection.
      ready.catch(() => {});
      const holdOld = async route => {
        if (route.request().postDataJSON().verkoper !== 'MAISON') return route.continue();
        try {
          const response = await route.fetch({ timeout: 20000 }); oldReady(); await release;
          await route.fulfill({response});
        } catch (e) {
          routeError = e; oldFailed(e);
          await route.abort().catch(() => {});
        }
      };
      await page.route('**/api/commerce/etalage', holdOld);
      try {
        await page.selectOption('#kies', 'MAISON');
        await begrensd(ready, 'De onderschepte Maison-response');
        await kies('KIKUNOI');
        const oldDelivered = page.waitForResponse(r => r.url().endsWith('/api/commerce/etalage')
          && r.request().postDataJSON().verkoper === 'MAISON', { timeout: 20000 });
        releaseOld();
        const delivered = await oldDelivered;
        assert.equal(await begrensd(delivered.finished(), 'De vrijgegeven Maison-response'), null);
        await begrensd(page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))),
          'De verwerking van de late response in de browser');
        assert.equal(await page.locator('#kies').inputValue(), 'KIKUNOI');
        assert.equal(await page.locator('#etalage').getAttribute('data-verkoper'), 'KIKUNOI', 'a late seller response cannot replace the chosen seller');
        assert.match(await page.locator('#etalage').innerText(), /Een zaak is geen artikel/);
        if (routeError) throw routeError;
      } finally {
        // Ook wanneer een assertion faalt mag de opgehouden request het sluiten
        // van browser en server niet blokkeren.
        releaseOld();
        await page.unroute('**/api/commerce/etalage', holdOld);
      }

      /* ---- 2. niet te koop: een reden, geen knop ---- */
      await kies('KIKUNOI');
      const waaroms = await page.locator('#etalage .waarom').allTextContents();
      assert.ok(waaroms.some(w => /Een zaak is geen artikel/.test(w)),
        'de reden komt van de server en staat op het scherm: ' + waaroms.join(' | '));
      assert.equal(await page.locator('#etalage [data-in]').count(), 0, 'wat niet te koop is krijgt geen "In de mand"');

      /* ---- 1. de mand: twee verkopers, twee deuren, geen "betaal alles" ---- */
      await kies('MAISON');
      await page.waitForSelector('#etalage [data-in]', { state: 'visible', timeout: 20000 });
      const eerste = page.locator('#etalage .rij').filter({ has: page.locator('[data-retour]') }).first();
      assert.ok(await eerste.count(), 'Maison Solène heeft een artikel dat terug kan');
      const eersteTitel = (await eerste.locator('h3').first().textContent()).trim();

      let gezet = page.waitForResponse(r => r.url().endsWith('/api/commerce/mand/zet'));
      await eerste.locator('[data-in]').click();
      assert.equal((await gezet).status(), 200, 'in de mand via het scherm lukt');
      await page.waitForFunction(() => document.querySelectorAll('#mand .afrek').length === 1, null, { timeout: 15000 });
      let mand = await page.locator('#mand').textContent();
      assert.match(mand, /Maison Solène/, 'de afrekening draagt de naam van de verkoper');
      assert.match(mand, new RegExp(eersteTitel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), 'en de regel die erin ging');
      assert.match(mand, /in totaal, maar dat is een optelsom om te tonen, geen bedrag dat je in één keer bevestigt/,
        'het totaal zegt zelf dat het geen bedrag is dat je in een keer bevestigt');
      assert.match(mand, /Bevestigen doe je bij de verkoper zelf/, 'de deur staat bij de verkoper');
      assert.equal(await page.locator('#mand button:not(.ga)').count(), 0,
        'in de mand staan alleen deuren per verkoper, geen andere knop');

      await kies(tweede.aanbieder.code);
      const tweedeKnop = page.locator('#etalage [data-in="' + tweede.id + '"]');
      await tweedeKnop.waitFor({ state: 'visible', timeout: 20000 });
      gezet = page.waitForResponse(r => r.url().endsWith('/api/commerce/mand/zet'));
      await tweedeKnop.click();
      assert.equal((await gezet).status(), 200);
      await page.waitForFunction(() => document.querySelectorAll('#mand .afrek').length === 2, null, { timeout: 15000 });
      mand = await page.locator('#mand').textContent();
      assert.match(mand, /Deze mand loopt over 2 verkopers\. Elk bevestigt zijn eigen deel; RTG bevestigt niets namens hen\./,
        'de zin van de server over twee verkopers staat op het scherm: ' + mand.slice(-300));
      assert.ok(await page.locator('#mand .afrek .deur .ga').count() >= 2, 'elke verkoper heeft zijn eigen deur');
      assert.doesNotMatch(mand, /betaal alles|alles bevestigen|alles afrekenen/i, 'en nergens een knop die alles in een keer doet');
      assert.equal(await page.locator('#mand button:not(.ga)').count(), 0);

      /* ---- 3. de weg terug: klaargezet, nooit uitgevoerd ---- */
      await kies('MAISON');
      const rij = page.locator('#etalage .rij').filter({ has: page.locator('[data-retour]') }).first();
      await rij.locator('[data-retour]').waitFor({ state: 'visible', timeout: 20000 });
      await rij.locator('[data-retour]').click();
      const vorm = rij.locator('.retourvorm');
      await vorm.locator('[data-veld="doe"]').waitFor({ state: 'visible', timeout: 10000 });

      /* HET LID KIEST ZIJN BESTELLING. Hier stond een vrij veld voor een bestelkenmerk
         en een bedrag; beide komen nu uit de aankoop zelf (kern/commerce/retourlus.js),
         dus zonder aankoop is er geen knop en met aankoop valt er niets te typen. */
      assert.equal(await vorm.locator('[data-veld="ref"], [data-veld="bedrag"]').count(), 0, 'geen nummer en geen bedrag om over te tikken');
      await vorm.locator('[data-veld="grond"]').selectOption('defect');
      let gevraagd = page.waitForResponse(r => r.url().endsWith('/api/commerce/retour/vraag'));
      await vorm.locator('[data-veld="doe"]').click();
      const antwoord = await gevraagd;
      assert.equal(antwoord.status(), 200, 'de aanvraag is klaargezet');
      const retour = (await antwoord.json()).retour;
      assert.equal(retour.centen, Math.round(koop.body.sale.total * 100), 'het bedrag van de bon, van de server');
      await page.waitForSelector('#retour .rij', { state: 'visible', timeout: 15000 });
      const weg = await page.locator('#retour .rij').first().textContent();
      assert.match(weg, /Kapot of werkt niet/, 'de grond staat er in woorden');
      assert.ok(weg.includes('bestelling ' + koop.body.sale.id), 'met de bon van de verkoper');
      assert.equal((await page.locator('#retour .rij .stap .nu').first().textContent()).trim(), 'gevraagd',
        'de stand is gevraagd, de eerste van de weg terug');
      assert.equal(await page.locator('#retour [data-verstuurd]').count(), 0,
        'de koper krijgt geen knop om hem zelf verder te duwen zolang de verkoper niets heeft gezegd');
      assert.equal(await page.locator('#retour .klaar').count(), 0, 'en er staat geen bedrag dat als betaald leest');
      assert.doesNotMatch(weg, /Uitgevoerd/);

      /* Ook buiten het scherm om: de koper zet de aanvraag niet zelf op
         "verstuurd" voordat de verkoper hem heeft aanvaard. */
      const duw = await post(base, '/api/commerce/retour/verstuurd', { id: retour.id }, lid);
      assert.equal(duw.status, 409, 'de server weigert de sprong: ' + JSON.stringify(duw.body));
      const mijn = await post(base, '/api/commerce/retour/mijn', {}, lid);
      const r = (mijn.body.retouren || []).find(x => x.id === retour.id);
      assert.ok(r && r.stand === 'gevraagd' && r.besluit === null, 'de aanvraag staat klaar en er is niets uitgevoerd: ' + JSON.stringify(r).slice(0, 200));

      // leegmaken sluit de ronde: de mand is weer leeg, ook op de server
      const geleegd = page.waitForResponse(r2 => r2.url().endsWith('/api/commerce/mand/leeg'));
      if (await page.locator('.ds-edge__ontvouw').isVisible()) await page.locator('.ds-edge__ontvouw').click();
      await edgeActies(page);
      await page.locator('#dsEdgeBlad').getByRole('button', { name: 'Mand leegmaken', exact: true }).click();
      assert.equal((await geleegd).status(), 200);
      await page.waitForFunction(() => /Je mand is leeg\./.test(document.querySelector('#mand').textContent), null, { timeout: 15000 });
      const leeg = await post(base, '/api/commerce/mand', {}, lid);
      assert.equal(leeg.body.leeg, true, 'de server is het ermee eens');
      assert.equal(await page.locator('#leeg').isDisabled(), true, 'lege mand biedt geen tweede wisactie');

      assert.deepEqual(fouten, [], 'geen JS-fouten op het commerce-scherm: ' + fouten.join(' | '));
    } finally {
      if (browser) await browser.close();
      await stop(child);
      try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) { /* weg is weg */ }
    }
  });


test('Commerce: een ontbrekende retourlijst blijft onbekend en toont geen ruwe fout',
  { skip: geenBrowser(pw) }, async () => {
    const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-commerce-retour-antwoord-'));
    const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
    let browser;
    try {
      const reg = await post(base, '/api/auth/register', { name: 'Retour proef',
        email: 'retour-antwoord@example.test', phone: '0612345678', password: 'geheim12345',
        geboortedatum: '1990-03-03', tier: 'rtg' });
      assert.equal(reg.status, 200); assert.ok(reg.body.token);
      browser = await pw.chromium.launch(browserOpties(pw));
      const ctx = await browser.newContext({ serviceWorkers: 'block' });
      await ctx.addInitScript(token => {
        localStorage.setItem('rtg_member_token', token);
        localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1');
      }, reg.body.token);
      const page = await ctx.newPage(), fouten = letOpFouten(page, []);
      let antwoord = {};
      await page.route('**/api/commerce/retour/bestellingen', route => route.fulfill({
        status: 200, contentType: 'application/json', body: JSON.stringify(antwoord) }));
      for (const waarde of [{}, { bestellingen: null }, { bestellingen: [] }]) {
        antwoord = waarde;
        await page.goto(base + '/apps/commerce.html');
        await page.locator('#retour-nieuw > :first-child').waitFor({ state: 'attached' });
        const tekst = await page.locator('#retour-nieuw').textContent();
        if (Array.isArray(waarde.bestellingen)) {
          assert.match(tekst, /Er is geen afgeronde bestelling die terug kan/);
        } else {
          assert.match(tekst, /bestellingen konden niet worden geladen/i);
          assert.doesNotMatch(tekst, /geen afgeronde bestelling|undefined|null|TypeError/);
          assert.equal(await page.locator('#retour-nieuw button').count(), 0);
        }
      }
      assert.deepEqual(fouten, []);
    } finally {
      if (browser) await browser.close(); await stop(child);
      fs.rmSync(TMP, { recursive: true, force: true });
    }
  });
