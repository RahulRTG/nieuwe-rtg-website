/* DE SPRONG: via Edge naar elke functie, vanaf elk scherm.

   Deze toets bewaakt de belofte die scripts/tikken.js meet. De meter zegt
   HOEVEEL tikken het huis diep is; deze toets zegt of het instrument dat die
   diepte kort houdt, er ook echt staat en werkt.

   Vier beweringen, en alle vier komen ze uit iets dat hier is misgegaan:

   1) DE GREEP STAAT ER, EN NIET VOOR IEDEREEN. Op een gewoon ledenscherm staat
      hij; zonder ledensessie staat hij er niet -- een deur die het hele huis
      opent hoort niet op een inlogscherm.
   2) DE GREEP IS EEN DUIM GROOT. TOEGANKELIJK.md eist minstens 24x24 op
      telefoonformaat; deze is met opzet ruimer.
   3) DE EDGE-ACTIE OPENT DE LIJST, EEN BESTEMMING OPENT DE FUNCTIE.
      De zoekingang deelt de bediening met de andere schermhandelingen.
   4) DE RIJEN DRAGEN HUN ADRES. Zonder data-url ziet scripts/tikken.js de korte
      weg niet, en dan meet het huis zich dieper dan het is -- en erger: dan kan
      iemand de korte weg weghalen zonder dat een meting zakt.

   Draait alleen waar Playwright beschikbaar is; anders overgeslagen.
   Draai: npm run e2e */
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, wachtTot, edgeActies } = require('./helper');
const fs = require('fs');
const os = require('os');
const path = require('path');

const pw = laadPlaywright();

async function opzet() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-sprong-'));
  const srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: dataDir } });
  const u = Date.now().toString(36);
  const r = await fetch(srv.base + '/api/auth/register', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Sprong Proef', email: 'sprong' + u + '@voorbeeld.test',
      phone: '0600' + Date.now().toString().slice(-6),
      password: 'geheim12345', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' })
  });
  const d = await r.json();
  assert.ok(d.token, 'registratie hoort een token te geven, kreeg: ' + JSON.stringify(d).slice(0, 200));
  return { srv, token: d.token, dataDir };
}

/* Telefoonformaat, want een tik is een duim. Op een breed scherm zou deze toets
   iets anders meten dan de belofte belooft. */
/* De sprong gebruikt dezelfde Edge als de andere schermhandelingen. */
const greepVan = (page) => page.locator('.rtg-adaptive-controls')
  .getByRole('button', { name: 'Spring naar een functie', exact: true });
const wachtOpGreep = async (page) => {
  await page.locator('.rtgsprong-greep').waitFor({ state: 'attached' });
  await edgeActies(page);
  await greepVan(page).waitFor({ state: 'visible' });
};

const TELEFOON = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' };

test('de sprong: via Edge naar elke functie, vanaf elk scherm', { skip: geenBrowser(pw) }, async (t) => {
  const { srv, token, dataDir } = await opzet();
  const browser = await pw.chromium.launch(browserOpties());
  const opruimen = () => { try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch (e) {} };
  try {
    await t.test('zonder ledensessie staat er geen greep', async () => {
      const ctx = await browser.newContext(TELEFOON);
      const page = await ctx.newPage();
      await page.goto(srv.base + '/apps/leven.html', { waitUntil: 'domcontentloaded' });
      /* Wachten op een TOESTAND en niet op een klok (test/klokwacht.test.js):
         de sprong hangt zichzelf aan zodra hij draait, dus wachten we tot het
         script geladen is. Komt de greep er daarna alsnog, dan zakt de
         bewering hieronder -- en dat is precies wat we willen weten. */
      await wachtTot(page, () => !!window.RTGSprong, null, { wat: 'shared/sprong.js geladen' });
      assert.equal(await page.locator('.rtgsprong-greep').count(), 0,
        'een uitgelogde bezoeker hoort geen deur naar het hele huis te krijgen');
      await ctx.close();
    });

    const ctx = await browser.newContext(TELEFOON);
    await ctx.addInitScript((tok) => {
      try { localStorage.setItem('rtg_member_token', tok); localStorage.setItem('rtg_cookieinfo_v1', '1'); } catch (e) {}
    }, token);
    const page = await ctx.newPage();
    /* Een gewoon ledenscherm dat app-main NIET laadt: juist daar bestond de
       korte weg niet, en juist daar moet hij nu staan. */
    await page.goto(srv.base + '/apps/leven.html', { waitUntil: 'domcontentloaded' });
    await wachtOpGreep(page);

    await t.test('de greep staat er en is een duim groot', async () => {
      const greep = greepVan(page);
      assert.equal(await page.locator('.rtgsprong-greep').isVisible(), false,
        'de sprong hoort geen losse bedieningsknop naast Edge te hebben');
      assert.equal(await greep.count(), 1, 'de greep hoort op elk ledenscherm te staan');
      const doos = await greep.boundingBox();
      assert.ok(doos && doos.width >= 24 && doos.height >= 24,
        'een raakvlak is minstens 24x24 (TOEGANKELIJK.md), gemeten: ' + JSON.stringify(doos));
    });

    await t.test('de Edge-actie opent de lijst, en die lijst is niet leeg', async () => {
      await greepVan(page).click();
      await wachtTot(page, () => document.querySelectorAll('.rtgsprong-rij').length > 20,
        null, { wat: 'de lijst met bestemmingen' });
      const rijen = await page.locator('.rtgsprong-rij:visible').count();
      assert.ok(rijen > 20, 'de lijst hoort alles te tonen zonder dat er getypt wordt, kreeg ' + rijen + ' rijen');
    });

    await t.test('elke rij met een adres draagt dat adres ook echt', async () => {
      const zonder = await page.evaluate(() => [...document.querySelectorAll('.rtgsprong-rij')]
        .filter(b => !b.dataset.url && !b.dataset.handeling).map(b => b.textContent.trim()));
      /* Tabs en os-apps wonen IN de leden-app en hebben geen eigen adres; die
         mogen er zonder staan. Een rij met een adres dat het verzwijgt, niet:
         dan ziet scripts/tikken.js de korte weg niet. */
      const index = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'public/shared/sprongindex.json'), 'utf8'));
      const zonderAdres = index.items.filter(i => !i.url).length;
      assert.ok(zonder.length <= zonderAdres,
        'rijen zonder data-url: ' + zonder.length + ', terwijl er maar ' + zonderAdres +
        ' bestemmingen zonder adres zijn -- ' + JSON.stringify(zonder.slice(0, 5)));
    });

    await t.test('wat je HIER kunt doen staat bovenaan, en komt uit het app-menu', async () => {
      /* Fase 2 van TIKKEN.md: de sprong toont niet alleen bestemmingen maar ook
         de handelingen van het scherm waar je staat -- uit RTGAppMenu.functies(),
         dezelfde lijst die het app-menu toont. Een eigen lijst handelingen zou
         binnen een week iets anders zeggen dan het menu ernaast. */
      const uitMenu = await page.evaluate(() =>
        (window.RTGAppMenu && RTGAppMenu.functies ? RTGAppMenu.functies() : []).map(f => f.label));
      const secties = await page.$$eval('.rtgsprong-wereld', e => e.map(x => x.textContent));
      if (!uitMenu.length) {
        assert.ok(!secties.includes('Hier'),
          'zonder handelingen hoort er geen kopje Hier te staan: een leeg kopje belooft iets');
        return;
      }
      assert.equal(secties[0], 'Hier', 'wat je hier kunt doen hoort bovenaan te staan, kreeg: ' + secties[0]);
      const eerste = await page.$$eval('.rtgsprong-rij', e => e.slice(0, 3).map(x => x.textContent.trim()));
      assert.ok(eerste.some(t => uitMenu.some(l => t.indexOf(l) === 0)),
        'de bovenste rijen horen de handelingen van dit scherm te zijn: ' + JSON.stringify(eerste));
    });

    await t.test('een handeling die in een ANDERE app woont, is hier ook te vinden', async () => {
      /* Fase 3 van TIKKEN.md. scripts/vindbaar.js mat dat je een functie vaak
         niet terugvond met het woord dat erop staat: die woorden waren
         handelingen ("fooi", "tegoed"), en die stonden in geen enkele index.
         Nu wel -- en een tik brengt je ERHEEN, hij voert niets uit. */
      await page.fill('.rtgsprong-kop input', 'fooi');
      await wachtTot(page, () => [...document.querySelectorAll('.rtgsprong-rij')]
        .every(b => /fooi/i.test(b.textContent)), null, { wat: 'de lijst gefilterd op fooi' });
      const rijen = await page.$$eval('.rtgsprong-rij:visible', e => e.map(x => x.textContent.trim()));
      assert.ok(rijen.some(t => /fooi/i.test(t) && /aan tafel/i.test(t)),
        'zoeken op "fooi" hoort de handeling in Aan tafel te vinden, kreeg: ' + JSON.stringify(rijen));
      /* Horeca is het scherm van de zaak; een lid zonder zaaksessie krijgt het niet aangeboden (EDGE.md par. 16). */
      assert.equal(rijen.some(t => /horeca/i.test(t)), false, 'geen handeling van een zaak voor een lid: ' + JSON.stringify(rijen));
      const tafel = await page.evaluate(async () => (await (await fetch('/shared/handelingindex.json')).json()).items.find(h => h.label === 'Fooi vastleggen').url.split(/[?#]/)[0]);
      await Promise.all([page.waitForURL('**' + tafel + '*', { timeout: 20000 }),
        page.locator('.rtgsprong-rij:visible').first().click()]);
      assert.equal(new URL(page.url()).pathname, tafel,
        'een handeling brengt je naar het scherm waar hij woont');
      await page.goto(srv.base + '/apps/leven.html', { waitUntil: 'domcontentloaded' });
      await wachtOpGreep(page);
      await greepVan(page).click();
      await wachtTot(page, () => {
        const v = document.querySelector('.rtgsprong-kop input');
        return !!v && v.getBoundingClientRect().width > 0;
      }, null, { wat: 'het zoekveld van de sprong' });
    });

    await t.test('een bestemming opent de functie', async () => {
      /* Gefilterd betekent: elke rij draagt het zoekwoord. Een grens op het
         AANTAL rijen (dat was < 10) meet iets anders -- sinds de rij "RTG Pay"
         heet (SCHERMEIGENAAR.json: geen twee menu-items "Betalen") staan ook de
         handelingen die in RTG Pay wonen eronder, en dat zijn er tien. */
      await page.fill('.rtgsprong-kop input', 'pay');
      await wachtTot(page, () => {
        const r = [...document.querySelectorAll('.rtgsprong-rij')];
        return r.length > 0 && r.every(b => /pay/i.test(b.textContent));
      }, null, { wat: 'de lijst gefilterd op pay' });
      await Promise.all([page.waitForURL('**/apps/pay.html', { timeout: 20000 }),
        page.locator('.rtgsprong-rij:visible').first().click()]);
      assert.equal(new URL(page.url()).pathname, '/apps/pay.html',
        'zoeken op pay hoort als bovenste treffer de bestemming RTG Pay te openen, niet een handeling erin');
    });
    await t.test('zoeken op de SLEUTEL vindt een rij die anders heet', async () => {
      /* Wat de stap hierboven bewees tot de rij "RTG Pay" ging heten: je vindt
         een functie ook op haar sleutel als de naam iets anders zegt. vonk is de
         sleutel, "Daten" de naam. */
      await page.goto(srv.base + '/apps/leven.html', { waitUntil: 'domcontentloaded' });
      await wachtOpGreep(page);
      await greepVan(page).click();
      await wachtTot(page, () => {
        const v = document.querySelector('.rtgsprong-kop input');
        return !!v && v.getBoundingClientRect().width > 0;
      }, null, { wat: 'het zoekveld van de sprong' });
      await page.fill('.rtgsprong-kop input', 'vonk');
      await wachtTot(page, () => {
        const r = document.querySelector('.rtgsprong-rij');
        return !!r && /Daten/.test(r.textContent);
      }, null, { wat: 'de rij Daten op de sleutel vonk' });
      await Promise.all([page.waitForURL('**/apps/vonk.html', { timeout: 20000 }),
        page.locator('.rtgsprong-rij:visible').first().click()]);
      assert.equal(new URL(page.url()).pathname, '/apps/vonk.html',
        'zoeken op de sleutel (vonk) hoort Daten te openen, ook al staat het woord niet in de naam');
    });
    await t.test('op een toetsenbord: typen en Enter opent de beste treffer', async () => {
      /* Op een bureau is dit een toetsenbordding: wie typt en meteen Enter
         drukt, hoort de bovenste treffer te openen zonder de muis aan te raken.
         Deze toets ving ook een echte fout: de pijltjes werden aangehangen
         voordat de lijst bestond, en toen tekende de lade helemaal niets meer. */
      await page.goto(srv.base + '/apps/leven.html', { waitUntil: 'domcontentloaded' });
      await wachtOpGreep(page);
      await greepVan(page).click();
      await wachtTot(page, () => {
        const v = document.querySelector('.rtgsprong-kop input');
        return !!v && v.getBoundingClientRect().width > 0;
      }, null, { wat: 'het zoekveld van de sprong' });
      await page.fill('.rtgsprong-kop input', 'wallet');
      await wachtTot(page, () => [...document.querySelectorAll('.rtgsprong-rij')]
        .every(b => /wallet/i.test(b.textContent)), null, { wat: 'de lijst gefilterd op wallet' });
      await Promise.all([page.waitForNavigation({ timeout: 20000 }), page.keyboard.press('Enter')]);
      /* Wallet woont als STAND in RTG Geld (/apps/geld.html#wallet) en niet op
         een eigen adres; dat is precies waarom deze toets het adres uit de index
         haalt in plaats van er een te verzinnen. */
      const wallet = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'public/shared/sprongindex.json'), 'utf8'))
        .items.find(i => /^wallet$/i.test(i.naam));
      assert.equal(new URL(page.url()).pathname, new URL(wallet.url, 'http://x').pathname,
        'typen en Enter hoort de bovenste treffer te openen');
    });

    await ctx.close();
  } finally {
    await browser.close();
    stop(srv);
    opruimen();
  }
});
