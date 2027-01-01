/* /apps/vertegenwoordiging.html in een echte browser met echte servergegevens.
   Bewijst voorgesteld/actief/ingetrokken, de volledige bevoegdheidsgrens,
   simulatie zonder aanvaarden, netwerkuitval, Edge zonder mutaties en DS-weergaven.
   De cliënt beslist; intrekken wist het eerdere spoor niet. De 18+-poort en
   intrekken door de vertegenwoordiger worden in de domeinsuite beproefd. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, letOpFouten, laadPlaywright, browserOpties, geenBrowser,
  keurLidGoed } = require('./helper');

const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop,beeld}=require('./lib/ds-toets');
const pw = laadPlaywright();
const NOOIT = require('../server/kern/vertegenwoordiging/bevoegdheden').NOOIT;

test('Het team om mij heen: een voorstel, de volle nee-lijst, aanvaarden door de client, en een grens die ook het lopende raakt',
  { skip: geenBrowser(pw) }, async () => {
    const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-vtg-scherm-'));
    const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
    const post = (pad, body, tok) => fetch(base + pad, { method: 'POST',
      headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}),
      body: JSON.stringify(body || {}) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));

    let browser;
    try {
      /* Beide partijen door de keuring: `volwassen()` vraagt 18 jaar EN dat RTG
         het identiteitsbewijs heeft gezien (A3). Zonder deze stap laadt het
         scherm prima en is er niets te zien -- dan zou deze toets op de poort
         zakken in plaats van op het scherm. */
      const client = (await post('/api/auth/register', { name: 'Talent Scherm', email: 'vtgscherm1@x.nl',
        phone: '0612349001', password: 'geheim12345', geboortedatum: '1990-03-03', tier: 'rtg' })).body;
      const agent = (await post('/api/auth/register', { name: 'Waarnemer Scherm', email: 'vtgscherm2@x.nl',
        phone: '0612349002', password: 'geheim12345', geboortedatum: '1984-04-04', tier: 'rtg' })).body;
      assert.ok(client.token && agent.token, 'beide leden zijn aangemeld');
      const clientCode = (await post('/api/state', {}, client.token)).body.state.user.codename;
      await keurLidGoed(base, client.token, clientCode, '1990-03-03');
      await keurLidGoed(base, agent.token,
        (await post('/api/state', {}, agent.token)).body.state.user.codename, '1984-04-04');

      browser = await pw.chromium.launch(browserOpties());
      const ctx = await browser.newContext({ viewport: { width: 390, height: 900 }, reducedMotion:'reduce', serviceWorkers:'block' });
      await ctx.addInitScript((token) => {
        try { localStorage.setItem('rtg_member_token', token); localStorage.setItem('rtg_cookieinfo_v1','1'); } catch (e) {}
      }, client.token);
      const page = await ctx.newPage();
      const fouten=[];letOpFouten(page,fouten);
      let mutaties=0;page.on('request',r=>{if(/\/(upload|selfie|aanvaard|grens|intrek)$/.test(new URL(r.url()).pathname))mutaties++;});

      /* 1. Leeg is een mededeling. */
      await page.goto(base + '/apps/vertegenwoordiging.html', { waitUntil: 'domcontentloaded' });
      /* De tijdelijke laadregel is zelf ook `.leeg`. Wachten op alleen die
         selector maakte de toets afhankelijk van browsersnelheid: onder de
         volledige schermsuite kon de assertion de fetch nét voor zijn. Wacht
         daarom op de server-afgeronde betekenis, niet op de presentatiestijl. */
      await page.waitForFunction(() => {
        const team = document.querySelector('#team');
        return !!team && (/er gebeurt niets namens u|staat niemand naast u/i.test(team.textContent || '') ||
          !!team.querySelector('.kaart'));
      });
      assert.match(await page.textContent('#team'), /er gebeurt niets namens u|staat niemand naast u/i,
        'een leeg team hoort te zeggen dat er niets namens u gebeurt, niet leeg te blijven');

      for(const [naam,id] of [['Mijn team bekijken','kopTeam'],['Eigen grens bekijken','kopGrens'],['Handelingen bekijken','kopSpoor']]){
        await openActie(page,naam);assert.equal(await page.locator('#'+id).evaluate(e=>e===document.activeElement),true);
      }
      assert.equal(mutaties,0);await weergaven(page,'vertegenwoordiging-team');

      /* De vertegenwoordiger stelt voor -- dat is zijn handeling en niet die van
         de client, dus hij gaat langs de API en niet langs dit scherm. */
      const tot = new Date(Date.now() + 90 * 86400000).toISOString();
      const voorstel = await post('/api/vertegenwoordiging/voorstel', { client: clientCode,
        hoedanigheid: 'zaakwaarnemer',
        bevoegdheden: ['aanbod.ontvangen', 'aanbod.bespreken', 'contract.opstellen'],
        tot }, agent.token);
      assert.equal(voorstel.status, 200, 'het voorstel komt erdoor: ' + JSON.stringify(voorstel.body).slice(0, 200));

      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#team .kaart');
      const kaart = await page.textContent('#team .kaart');
      assert.match(kaart, /voorgesteld/, 'de kaart draagt de stand voorgesteld');

      /* 2. `klaarzetten` is zichtbaar, en precies op de goede regels. */
      const merken = await page.$$eval('#team .kaart li', els => els.map(e => ({
        naam: (e.querySelector('b') || {}).textContent || '',
        merk: !!e.querySelector('.merk')
      })));
      const merkVan = n => (merken.find(m => m.naam === n) || {}).merk;
      assert.equal(merkVan('Over een aanbod onderhandelen'), true,
        'een bevoegdheid die alleen mag voorbereiden hoort "legt alleen voor" te dragen');
      assert.equal(merkVan('Een concept opstellen'), true, 'een concept opstellen legt ook alleen voor');
      assert.equal(merkVan('Aanbiedingen ontvangen'), false,
        'een bevoegdheid die NIET alleen voorbereidt, hoort dat merk juist niet te dragen');

      /* 3. De simulatie toont de volle nee-lijst. */
      await page.click('#team .kaart [data-sim]');
      await page.waitForSelector('#sim[open] .lijst.nee li');
      assert.equal(await page.locator('#simKop').evaluate(e=>e===document.activeElement),true);
      assert.doesNotMatch(await page.locator('#simInhoud').innerText(),/\.md|kern\//);
      const nee = await page.textContent('#sim .lijst.nee');
      for (const n of NOOIT) {
        assert.ok(nee.includes(n.wat),
          'de simulatie hoort "' + n.wat + '" te tonen; wat er niet opengaat is de helft die de client nodig heeft');
      }
      assert.match(await page.textContent('#simInhoud'), /machtigen/i,
        'dat een vertegenwoordiger niemand anders mag machtigen, hoort op het scherm te staan');

      for(const width of [390,820,1440]){
        await page.setViewportSize({width,height:900});for(const mode of ['licht','donker','bordeaux']){
          await page.evaluate(m=>RTGDs.weergave.zet(m),mode);await geenOverloop(page);
        }await beeld(page,'vertegenwoordiging-simulatie-'+width);
      }
      await page.setViewportSize({width:390,height:900});await page.evaluate(()=>document.documentElement.style.fontSize='32px');await geenOverloop(page);await page.evaluate(()=>document.documentElement.style.fontSize='');
      await page.locator('#simNee').click();assert.equal((await post('/api/vertegenwoordiging/mijn',{},client.token)).body.team[0].stand,'voorgesteld');
      await page.locator('[data-sim]').click();await page.route('**/api/vertegenwoordiging/aanvaard',r=>r.abort('connectionfailed'));
      await page.locator('#simJa').click();await page.waitForFunction(()=>document.querySelector('#simMelding').textContent.length>0);assert.equal(await page.locator('#sim').isVisible(),true);
      assert.equal((await post('/api/vertegenwoordiging/mijn',{},client.token)).body.team[0].stand,'voorgesteld');await page.unroute('**/api/vertegenwoordiging/aanvaard');

      /* 4. Aanvaarden doet de client, en de server verandert echt. */
      await page.click('#simJa');
      await page.waitForFunction(() => !document.querySelector('#sim[open]'));
      await page.waitForSelector('#team .kaart .stand.actief');
      const naAanvaard = await post('/api/vertegenwoordiging/mijn', {}, client.token);
      const m = naAanvaard.body.team[0];
      assert.equal(m.stand, 'actief', 'na de knop staat de machtiging op de SERVER op actief');

      /* 5. De eigen grens raakt ook wat al loopt. De grens is een WEIGERLIJST en
         geen toestemmingslijst -- "deze bevoegdheden geeft u aan niemand" --
         dus aanvinken is verbieden. Ik had het eerst omgekeerd, en de toets
         zakte terecht: het scherm zegt het met zoveel woorden boven de vinkjes. */
      await page.check('[data-grens="contract.opstellen"]');
      await page.check('[data-grens="aanbod.bespreken"]');
      await page.click('#grensOp');
      await page.waitForFunction(() =>
        document.querySelectorAll('#team .kaart li').length === 1);
      const naGrens = (await post('/api/vertegenwoordiging/mijn', {}, client.token)).body.team[0];
      const sleutels = naGrens.bevoegdheden.map(b => b.sleutel || b.naam);
      assert.equal(naGrens.bevoegdheden.length, 1,
        'de eigen grens hoort de LOPENDE machtiging te versmallen, niet alleen nieuwe');
      assert.ok(String(sleutels).includes('aanbod.ontvangen'),
        'wat de client wel toestond, blijft staan: ' + JSON.stringify(sleutels));
      await page.locator('[data-intrek]').click();await page.locator('#team .stand.ingetrokken').waitFor();
      await page.reload();await page.locator('#team .stand.ingetrokken').waitFor();
      assert.ok(await page.locator('#spoor .spoor').count());assert.deepEqual(fouten,[]);
    } finally {
      if (browser) await browser.close().catch(() => {});
      stop(child);
      try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
    }
  });
