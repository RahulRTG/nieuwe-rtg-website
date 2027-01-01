/* HET ONDERNEMERSSCHERM VAN RTG COMMERCE IN EEN ECHTE BROWSER.

   De commerce-kern heeft zijn eigen servertoetsen, maar die bewijzen niet dat
   het scherm met een leverancierssessie opkomt en zijn verkoopweg werkelijk
   langs dezelfde API aanmaakt. scripts/schermen.js eist daarom ook voor dit
   nieuwe scherm een eigen tocht door de browser.

   Draai los: node --test test/commerce-scherm.e2e.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, edgeActies, maakBetaaldRtgTestaccount, letOpFouten, laadPlaywright, browserOpties, geenBrowser } = require('./helper');

const { decodeer, PAD } = require('../server/middleware/stijlbundel-rij');
const pw = laadPlaywright();

test('RTG Commerce: een leverancier opent zijn verkoopwegen en maakt er een aan',
  { skip: geenBrowser(pw) }, async () => {
    const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-commerce-scherm-'));
    const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
    const post = async (pad, body, token) => {
      const r = await fetch(base + pad, { method: 'POST',
        headers: Object.assign({ 'Content-Type': 'application/json' },
          token ? { Authorization: 'Bearer ' + token } : {}),
        body: JSON.stringify(body || {}) });
      return { status: r.status, body: await r.json().catch(() => ({})) };
    };
    let browser;
    try {
      const bezetting = await post('/api/supplier/roster', { code: 'MAISON' });
      const manager = (bezetting.body.staff || []).find((s) => s.role === 'manager');
      assert.ok(manager, 'de demozaak heeft een manager');
      const login = await post('/api/supplier/login',
        { code: 'MAISON', staffId: manager.id, pin: '1234' });
      assert.ok(login.body.token, 'de manager-login geeft een leverancierssessie');

      browser = await pw.chromium.launch(browserOpties(pw));
      const ctx = await browser.newContext({ viewport: { width: 900, height: 900 }, reducedMotion:'reduce', serviceWorkers:'block' });
      await ctx.addInitScript((token) => {
        localStorage.setItem('rtg_sup_token', token);
        localStorage.setItem('rtg_lang', 'nl');
        localStorage.setItem('rtg_cookieinfo_v1', '1');
      }, login.body.token);
      const page = await ctx.newPage();
      const fouten = [];
      letOpFouten(page, fouten);
      await page.goto(base + '/apps/leverancier-commerce.html', { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#n-maak', { state: 'visible', timeout: 20000 });

      assert.equal((await page.locator('#main').getByRole('heading',
        { name: 'Verkoopwegen en retouren', exact: true }).textContent()).trim(),
      'Verkoopwegen en retouren');
      assert.ok(await page.locator('#n-soort option').count() > 0, 'het scherm toont de soorten uit de server');
      assert.ok(await page.locator('#n-toegang option').count() > 0, 'het scherm toont de toegangsvormen uit de server');

      await page.locator('#n-naam').fill('Schermwinkel');
      const gezet = page.waitForResponse((r) => r.url().endsWith('/api/supplier/verkoopweg/zet'));
      await page.waitForSelector('.ds-edge__balk', {state:'attached'});
      if (await page.locator('.ds-edge__ontvouw').isVisible()) await page.locator('.ds-edge__ontvouw').click();
      await edgeActies(page);
      await page.locator('#dsEdgeBlad').getByRole('button', {name:'Verkoopweg aanmaken',exact:true}).click();
      assert.equal((await gezet).status(), 200, 'aanmaken via het scherm lukt');
      await page.waitForFunction(() => [...document.querySelectorAll('#wegen .kaart h3')]
        .some((h) => /Schermwinkel/.test(h.textContent)), null, { timeout: 15000 });
      const opgeslagen = await post('/api/supplier/verkoopweg/lijst', {}, login.body.token);
      const nieuw = opgeslagen.body.wegen.find(w => w.naam === 'Schermwinkel');
      assert.ok(nieuw && !nieuw.live, 'Edge maakt een concept, geen publicatie');
      await page.reload();
      await page.locator('#wegen h3').filter({ hasText: 'Schermwinkel' }).waitFor();
      // Echte lokale retour: de verkoper beslist, afhandelen betaalt nog niet.
      const koperEmail = 'retour' + Date.now() + '@x.nl';
      const reg = await post('/api/auth/register', { name:'Retourkoper', email:koperEmail, phone:'0612345678', password:'geheim12345', geboortedatum:'1990-03-03', tier:'rtg', pasApp:'rtg' });
      assert.ok(reg.body.token);
      require('./helper').maakBetaaldRtgTestaccount(TMP, koperEmail);
      // Een retour komt uit een echte afgeronde aankoop van deze koper.
      const codenaam = (await post('/api/state', {}, reg.body.token)).body.state.user.codename;
      const retail = () => post('/api/supplier/retail', {}, login.body.token);
      const artikel = (await retail()).body.retail.artikelen.find(a => a.varianten.some(v => v.voorraad > 1));
      assert.ok(artikel);
      const variant = artikel.varianten.find(v => v.voorraad > 1);
      assert.equal((await post('/api/retail/wishlist', { supplierCode:'MAISON', artikelId:artikel.id }, reg.body.token)).status, 200);
      const klant = (await retail()).body.retail.klanten.find(k => k.codenaam === codenaam);
      assert.ok(klant);
      const aankoop = await post('/api/supplier/retail/verkoop', { klantKey:klant.key, codenaam, method:'contant', regels:[{vsku:variant.vsku,aantal:1}] }, login.body.token);
      assert.equal(aankoop.status, 200, JSON.stringify(aankoop.body));
      const bestellingen = await post('/api/commerce/retour/bestellingen', {}, reg.body.token);
      const product = bestellingen.body.bestellingen.find(b => b.orderRef === aankoop.body.sale.id);
      assert.ok(product);
      const vraag = await post('/api/commerce/retour/vraag', { koopbaarId:product.koopbaarId, orderRef:product.orderRef, grond:'defect' }, reg.body.token);
      assert.equal(vraag.status, 200);
      let betalingen = 0;
      page.on('request', r => { if (r.url().endsWith('/api/supplier/retour/uitvoeren')) betalingen++; });
      await page.setViewportSize({width:390,height:900});
      await page.reload();
      const zet = async naam => {
        const antwoord = page.waitForResponse(r => r.url().endsWith('/api/supplier/retour/zet'));
        await page.getByRole('button', {name:naam,exact:true}).click();
        assert.equal((await antwoord).status(), 200);
      };
      await page.getByRole('textbox', {name:'Uw ordernummer (optioneel)',exact:true}).fill(product.orderRef);
      await zet('Terugnemen');
      assert.equal((await post('/api/commerce/retour/verstuurd', {id:vraag.body.retour.id}, reg.body.token)).status, 200);
      await page.reload();
      await page.getByLabel('Staat van de retour', {exact:true}).selectOption('beschadigd');
      await zet('Beoordeeld');
      await page.getByLabel('Uitkomst van de retour', {exact:true}).selectOption('deels-terug');
      await page.getByRole('textbox', {name:'Gedeeltelijke vergoeding in euro',exact:true}).fill('5,00');
      await page.getByRole('textbox', {name:'Reden voor de afhandeling',exact:true}).fill('Gedeeltelijke vergoeding na beoordeling');
      await zet('Afhandelen');
      await page.getByRole('button', {name:'Nu uitbetalen',exact:true}).waitFor();
      const retouren = await post('/api/supplier/retour/lijst', {}, login.body.token);
      const retour = retouren.body.retouren.find(r => r.id === vraag.body.retour.id);
      assert.equal(retour.stand, 'afgehandeld');
      assert.equal(retour.besluit.centen, 500);
      assert.ok(!retour.besluit.uitgevoerd);
      assert.equal(betalingen, 0, 'afhandelen roept de betaalroute niet aan');
      for (const width of [390, 820, 1440]) {
        await page.setViewportSize({width, height:900});
        for (const theme of ['licht','donker','bordeaux']) {
          await page.evaluate(t => RTGDs.weergave.zet(t), theme);
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), width + ' ' + theme + ' past');
        }
        if (process.env.RTG_DS_SCREENSHOTS) { await page.evaluate(() => scrollTo(0,0)); fs.mkdirSync('.review/verkoopbeheer', {recursive:true}); await page.screenshot({path:'.review/verkoopbeheer/' + width + '.png',fullPage:true}); }
      }
      await page.evaluate(() => document.documentElement.dir = 'rtl');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'RTL past');
      assert.equal(await page.locator('.ds-edge').count(), 1);
      assert.equal(await page.locator('.rtg-adaptive-edge').count(), 0);
      const sheets = await page.evaluate(() => [...document.styleSheets].map(x => x.href).filter(Boolean));
      const paden = sheets.flatMap(href => { const u = new URL(href); return u.pathname === PAD ? decodeer(u.searchParams.get('f')) : [u.pathname]; });
      assert.deepEqual(paden.filter(x => !x.startsWith('/ds/') && !x.startsWith('/fonts/')), [], 'geen oude stijlbladen, ook niet in een bundel');
      assert.deepEqual(fouten, [], 'geen JS-fouten op het commerce-scherm: ' + fouten.join(' | '));
    } finally {
      if (browser) await browser.close();
      await stop(child);
      try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) { /* weg is weg */ }
    }
  });
