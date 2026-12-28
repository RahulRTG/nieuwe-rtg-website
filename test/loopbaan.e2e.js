/* DE TWEE LOOPBAANSCHERMEN IN EEN ECHTE BROWSER.

   test/carriereledger.test.js bewijst het besluit en test/carriereledger.e2e.test.js
   dat een verzoek over HTTP bij dat besluit aankomt. Geen van beide zegt iets
   over het SCHERM, en `schermenZonderToets` in NORM.json staat op een HARDE NUL:
   elk scherm dat bestaat, hoort ooit door een toets te zijn geopend. Deze twee
   stonden na het bouwen van het ledger in die lijst.

   HET TWEEDE SCHERM IS DE REDEN DAT DIT GEEN LAADPROEF IS. /apps/loopbaanbewijs.html
   bestaat voor iemand ZONDER RTG-account: een club, een bond, een sponsor, een
   visumloket. Een toets die die pagina alleen opent, bewijst niets over waar hij
   voor is. Deze loopt daarom de hele keten -- lid, feit, deelcode, tonen -- en
   kijkt in een browser ZONDER token of er staat wat er hoort te staan.

   VIER DINGEN DIE HIER VASTLIGGEN, en alle vier staan ze nergens anders:

   1. EEN LEEG LEDGER IS EEN UITNODIGING EN GEEN GEBREK. Het scherm zegt dat uw
      loopbaan hier begint; een leeg vlak zou lezen als een kapot scherm.
   2. DE ZEVEN VOORRADEN STAAN ER ZONDER TOTAAL. Dat is CARRIERE.md par. 4.1 op
      het scherm: geen cijfer op een mens, ook niet opgeteld.
   3. WAT EEN BEVESTIGING NIET ZEGT, STAAT ER NAAST WAT ZIJ WEL ZEGT. Dat blok is
      de helft die een lezer het hardst nodig heeft, en het is de helft die overal
      ontbreekt.
   4. DE ONTVANGER ZIET EEN REGEL EN NOOIT DE LOOPBAAN. Het scherm toont het ene
      gedeelde feit; de tweede regel van hetzelfde ledger komt er niet in voor.

   Draai los: node --test test/loopbaan.e2e.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, letOpFouten, laadPlaywright, browserOpties, geenBrowser } = require('./helper');

const pw = laadPlaywright();
const {openActie,weergaven}=require('./lib/persoonlijk-ds');

test('Mijn loopbaan en het deelbewijs: van een leeg ledger naar een regel die een vreemde kan nakijken',
  { skip: geenBrowser(pw) }, async () => {
    const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-loopbaan-scherm-'));
    const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
    const post = (pad, body, tok) => fetch(base + pad, { method: 'POST',
      headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}),
      body: JSON.stringify(body || {}) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));

    let browser;
    try {
      const lid = (await post('/api/auth/register', { name: 'Talent Loopbaan', email: 'lb1@x.nl',
        phone: '0612349501', password: 'geheim12345', geboortedatum: '1995-05-05', tier: 'rtg' })).body;
      assert.ok(lid.token, 'het lid is aangemeld');

      browser = await pw.chromium.launch(browserOpties());
      const ctx = await browser.newContext({ viewport: { width: 390, height: 900 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
      await ctx.addInitScript((token) => {
        try { localStorage.setItem('rtg_member_token', token); localStorage.setItem('rtg_lang','nl'); localStorage.setItem('rtg_cookieinfo_v1','1'); } catch (e) {}
      }, lid.token);
      const page = await ctx.newPage();
      letOpFouten(page);

      /* 1. Leeg is een uitnodiging. */
      await page.goto(base + '/apps/loopbaan.html', { waitUntil: 'domcontentloaded' });
      /* Niet op `#reeks .leeg` alleen: de laadtekst "Bezig met laden." draagt die
         klasse ook, dus dan kijkt de toets voor het antwoord er is. Onder belasting
         (vier toetsbestanden tegelijk) zakte hij daarop, 24 september 2026. */
      await page.waitForFunction(() => {
        const r = document.querySelector('#reeks');
        return r && r.querySelector('.leeg, .kaart') && !/Bezig met laden/.test(r.textContent);
      });
      assert.match(await page.textContent('#reeks'), /begint hier|jaren geleden/i,
        'een leeg ledger hoort te zeggen dat het hier begint, niet leeg te blijven');

      /* 2. Zeven voorraden, en nergens een totaal. */
      const voorraden = await page.textContent('#voorraden');
      for (const k of ['vermogen', 'netwerk', 'publiek', 'financieel', 'eigendom', 'bewijs', 'reputatie']) {
        assert.match(voorraden, new RegExp(k, 'i'), 'de voorraad ' + k + ' hoort op het scherm te staan');
      }
      assert.equal(/totaal|score|niveau \d|\d+\s*%/i.test(voorraden), false,
        'CARRIERE.md par. 4.1: er komt geen samengesteld getal over een mens op dit scherm');

      /* 3. Een feit erbij, langs de server, en een bevestiging van het kantoor --
         zo staat er iets op het scherm dat NIET van het lid zelf komt. */
      await page.fill('#wat','Nederlands kampioen junior');
      await page.selectOption('#kapitaal','vermogen');await page.fill('#op','2025-06-14');
      await openActie(page,'Loopbaanregel toevoegen');
      await page.locator('#reeks').getByText('Nederlands kampioen junior',{exact:true}).waitFor();
      const tweede = await post('/api/carriere/ledger/zet',
        { kapitaal: 'netwerk', wat: 'Iets dat een vreemde niet hoeft te zien', op: '2021-01-01' }, lid.token);
      assert.equal(tweede.status, 200);

      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#reeks .kaart');
      const reeks = await page.textContent('#reeks');
      assert.match(reeks, /Nederlands kampioen junior/);
      assert.match(reeks, /Nog niemand heeft dit bevestigd/i,
        'een regel zonder bevestiging hoort dat te zeggen in plaats van te zwijgen');

      /* 4. Delen: de code gaat EEN keer over het scherm. */
      const feitId = (await post('/api/carriere/ledger/mijn', {}, lid.token)).body.feiten
        .find(f => f.wat.startsWith('Nederlands')).id;
      await page.locator('[data-deel="'+feitId+'"]').click();
      await page.fill('#deelvoor','Bond X');await page.click('#deelja');
      await page.locator('#deelklaar code').waitFor();
      const deelcode=await page.locator('#deelklaar code').textContent();
      assert.match(deelcode,/^RTGCL\./);
      await page.click('#deelnee');

      /* 4b. Meenemen: de knop levert het HELE eigen ledger als bestand, met het
         voorbehoud erin -- en "Waar ik werk" zegt eerlijk dat er nog niets staat. */
      await page.waitForFunction(() => !/Bezig met laden/.test(document.querySelector('#werk').textContent));
      assert.match(await page.textContent('#werk'), /nog geen dienstverband/i,
        'zonder dienstverband zegt het scherm dat, en blijft het niet leeg');
      const [dl] = await Promise.all([page.waitForEvent('download'), openActie(page,'Mijn loopbaan downloaden')]);
      assert.match(dl.suggestedFilename(), /^mijn-loopbaan-\d{4}-\d{2}-\d{2}\.json$/);
      /* saveAs en niet path(): in CI draait de browser op afstand, en dan bestaat path() niet. */
      const kopie = path.join(TMP, 'loopbaan-download.json');
      await dl.saveAs(kopie);
      const bestand = JSON.parse(fs.readFileSync(kopie, 'utf8'));
      assert.equal(bestand.vorm, 'rtg-loopbaan-afschrift/1');
      assert.deepEqual(bestand.feiten.map(f => f.wat).sort(),
        ['Iets dat een vreemde niet hoeft te zien', 'Nederlands kampioen junior'],
        'het afschrift is het hele eigen ledger, niet een regel');
      assert.ok(bestand.nietZegt.some(z => /niet ondertekend/i.test(z)),
        'het bestand zegt zelf dat het geen ondertekend bewijs is');

      /* 5. En nu de andere kant: een browser ZONDER token, zoals een bond hem
         opent. Een eigen context, want een gedeelde zou de sessie van het lid
         meenemen en dan bewijst dit scherm niets. */
      await page.locator('#melding.aan').waitFor({state:'hidden'});
      await weergaven(page,'loopbaan-overzicht');
      await page.fill('#wat','Invoer bij storing');
      await page.route('**/api/carriere/ledger/zet',r=>r.fulfill({status:503,json:{error:'Opslaan is tijdelijk niet beschikbaar.'}}));
      await openActie(page,'Loopbaanregel toevoegen');
      await page.locator('#melding').getByText('Opslaan is tijdelijk niet beschikbaar.',{exact:true}).waitFor();
      assert.equal(await page.inputValue('#wat'),'Invoer bij storing');
      assert.equal(await page.locator('#zet').isEnabled(),true);

      const gastCtx = await browser.newContext({ viewport: { width: 390, height: 900 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
      await gastCtx.addInitScript(()=>{localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');});
      const gast = await gastCtx.newPage();
      letOpFouten(gast);
      await gast.goto(base + '/apps/loopbaanbewijs.html#code=' + encodeURIComponent(deelcode),
        { waitUntil: 'domcontentloaded' });
      await gast.waitForSelector('#uit .kaart');
      const bewijs = await gast.textContent('#uit');

      assert.match(bewijs, /Nederlands kampioen junior/, 'de ontvanger ziet het gedeelde feit');
      assert.equal(bewijs.includes('Iets dat een vreemde niet hoeft te zien'), false,
        'de ontvanger ziet EEN regel en nooit de loopbaan eromheen');
      assert.match(bewijs, /Wat dit niet zegt/i,
        'het voorbehoud hoort even groot op het scherm te staan als het feit zelf');
      assert.match(bewijs, /door de mens zelf opgegeven/i,
        'zonder bevestiging hoort er te staan dat het van de mens zelf komt');
      assert.equal(/inloggen|log in/i.test(bewijs), false,
        'dit scherm bestaat juist voor iemand zonder RTG-account');
      await weergaven(gast,'loopbaan-gedeeld',{randenZonderPaneel:true});
      await gast.goto(base+'/apps/loopbaanbewijs.html');
      await gast.fill('#code','ongeldige-code');await openActie(gast,'Gedeelde regel bekijken');
      await gast.locator('#uit').getByText(/Vraag degene/).waitFor();
      await gast.fill('#code',deelcode);await openActie(gast,'Gedeelde regel bekijken');
      await gast.locator('#uit .feit').getByText('Nederlands kampioen junior',{exact:true}).waitFor();
      const delen=(await post('/api/carriere/ledger/delen',{},lid.token)).body.delen;
      const gestopt=await post('/api/carriere/ledger/stopdelen',{id:delen.find(x=>x.voor==='Bond X').id},lid.token);
      assert.equal(gestopt.status,200);
      await gast.goto(base+'/apps/loopbaanbewijs.html#code='+encodeURIComponent(deelcode));
      await gast.reload({waitUntil:'domcontentloaded'});
      await gast.locator('#uit').getByText(/Vraag degene/).waitFor();
      assert.equal(await gast.locator('#uit .feit').count(),0,'gestopte deelcode toont geen feit');
    } finally {
      if (browser) await browser.close().catch(() => {});
      await stop(child);
      try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
    }
  });
