/* DE WINKELVLOER REKENT AF, OP HET SCHERM (public/apps/leverancier/leverancier-77.js en
   public/apps/personeel/personeel-19.js).

   De server weigert een tweede verkoop van precies hetzelfde mandje aan dezelfde klant tot iemand zegt dat het er
   echt een is (server/kern/retail/afrekenen.js). Dat besluit valt aan de kassa, dus het scherm moet de vraag stellen,
   op "nee" niets doen, en op "ja" hetzelfde nog eens sturen. Beide apps doen dat zelf, dus beide worden hier bediend.
   Draai: npm run e2e */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { startServer, stop, letOpFouten, laadPlaywright, browserOpties, geenBrowser, maakBetaaldRtgTestaccount, wachtOpWaarde } = require('./helper');

const pw = laadPlaywright();
const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const SCHERMEN = {
  'de zaak-app': { pagina: '/apps/leverancier.html?sector=retail&rtmail=winkelvloer', opslag: {}, token: 'rtg_sup_token', open: [], scan: true,
    zoek: '#wvZoek', zoekKnop: '#wvZoekBtn', opBon: 'data-wvadd', bijNaam: 'data-nm', betaal: '[data-wvbetaal="rtgpay"]', regel: '[data-wvdel]' },
  'de personeels-app': { pagina: '/apps/personeel.html', opslag: { rtg_pda_code: 'MAISON', rtg_pda_bedrijf: 'MAISON' }, token: 'rtg_pda_token', open: ['[data-trm-diep="taken"]', '#tabWinkel'],
    zoek: '#wZoek', zoekKnop: '#wZoekBtn', opBon: 'data-wadd', bijNaam: 'data-wnaam', betaal: '[data-wbetaal="rtgpay"]', regel: '[data-wcartdel]' }
};

for (const [naam, scherm] of Object.entries(SCHERMEN)) test('afrekenen met een betaalcode in ' + naam + ': eerst de vraag, dan pas een tweede verkoop',
  { skip: geenBrowser(pw) }, async t => {
    const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-winkelscherm-'));
    const srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: map, DEMO_SUPPLIER: 'MAISON' } });
    let browser;
    t.after(async () => { if (browser) await browser.close(); await stop(srv.child); fs.rmSync(map, { recursive: true, force: true }); });
    const api = async (pad, body, token) => (await fetch(srv.base + pad, { method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) })).json();

    // een lid met geld op de rekening, en een kassa
    const email = 'winkel@voorbeeld.test';
    const lid = (await api('/api/auth/register', { name: 'Klant', email, phone: '0612345678', password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' })).token;
    maakBetaaldRtgTestaccount(map, email);
    await api('/api/verify/upload', { image: PIXEL }, lid);
    await api('/api/pay/oplaad', { centen: 200000, idem: 'winkelscherm' }, lid);
    const saldo = async () => (await api('/api/pay/overzicht', {}, lid)).saldo;
    const code = async () => (await api('/api/pay/kascode', { maxCenten: 50000 }, lid)).code;
    // op eigen naam: alleen zo'n sessie pakt de personeels-app weer op
    const staffId = (await api('/api/supplier/roster', { code: 'MAISON' })).staff[0].id;
    const kassa = (await api('/api/supplier/login', { code: 'MAISON', staffId, pin: '1234' })).token;
    const artikel = (await api('/api/supplier/retail', {}, kassa)).retail.artikelen.find(a => a.varianten.some(v => v.voorraad > 3));
    const begin = await saldo();
    assert.ok(begin > 0, 'er staat geld op de rekening, anders meet deze toets niets');

    browser = await pw.chromium.launch(browserOpties(pw));
    const page = await browser.newPage(), fouten = [], vragen = [];
    letOpFouten(page, fouten);
    const antwoord = { ja: false, code: null };
    page.on('dialog', d => {
      if (d.type() === 'prompt') return d.accept(antwoord.code);
      vragen.push(d.message());
      return d.type() === 'confirm' && !antwoord.ja ? d.dismiss() : d.accept();
    });
    await page.addInitScript(o => { for (const [k, v] of Object.entries(o)) localStorage.setItem(k, v); },
      { ...scherm.opslag, [scherm.token]: kassa, rtg_lang: 'nl', rtg_cookieinfo_v1: '1' });
    await page.goto(srv.base + scherm.pagina, { waitUntil: 'domcontentloaded' });
    for (const knop of scherm.open) await page.click(knop, { timeout: 20000 });
    await page.waitForSelector(scherm.zoek, { state: 'visible', timeout: 20000 });

    /* Een signaal van de server tekent de vloer opnieuw en haalt de zoekuitslag weg, of net daarvoor de getypte naam. Dan
       zoekt de verkoper nog eens. Alleen dit artikel telt: een zoekopdracht zonder naam zet het duurste stuk vooraan. */
    const opBon = '[' + scherm.opBon + '][' + scherm.bijNaam + '="' + artikel.naam + '"] >> nth=0';
    const opDeBon = async () => {
      for (let i = 0; i < 8 && !(await page.$(scherm.regel)); i++) {
        const uitslag = page.waitForResponse(r => r.url().endsWith('/api/supplier/retail/zoek'), { timeout: 10000 });
        await page.fill(scherm.zoek, artikel.naam); await page.click(scherm.zoekKnop); await uitslag;
        await page.click(opBon, { timeout: 2000 }).catch(() => {});
      }
      await page.waitForSelector(scherm.regel, { timeout: 10000 });
    };
    const reken = async foute => {
      antwoord.code = foute || await code();
      const klaar = page.waitForResponse(r => r.url().endsWith('/api/supplier/retail/verkoop'), { timeout: 15000 });
      await page.click(scherm.betaal);
      if (scherm.scan) {   // de zaak-app heeft een scanscherm; de personeels-app vraagt de code in een venster
        await page.click('.rtg-scan-hint [data-hand]'); await page.fill('.rtg-scan-hand input', antwoord.code); await page.press('.rtg-scan-hand input', 'Enter');
      }
      return (await klaar).status();
    };
    const af = () => page.waitForFunction(s => !document.querySelector(s), scherm.regel, { timeout: 10000 });

    const vraag = async () => { await wachtOpWaarde(() => vragen.length, { ms: 10000, wat: 'het venster van de kassa' }); return vragen.shift(); };

    // een code die niet deugt: dat blijft staan tot de verkoper het gelezen heeft, en het mandje ligt er nog
    await opDeBon();
    assert.equal(await reken('KC-BESTAAT-NIET'), 404);
    assert.equal(await vraag(), 'Deze betaalcode is niet (meer) geldig.');
    assert.deepEqual([await saldo(), !!await page.$(scherm.regel)], [begin, true]);

    assert.equal(await reken(), 200);
    await af();
    const prijs = begin - await saldo();
    assert.ok(prijs > 0, 'de eerste verkoop is betaald');

    // dezelfde klant, hetzelfde mandje, een nieuwe code: de kassa vraagt het, en "nee" doet niets
    await opDeBon();
    assert.equal(await reken(), 409);
    assert.match(await vraag(), /^Deze klant betaalde precies dit mandje zojuist al: € [\d,]+\. Nog een keer laten betalen\?$/);
    assert.equal(await saldo(), begin - prijs);
    assert.ok(await page.$(scherm.regel), 'het mandje ligt er nog');

    // en "ja" is een tweede verkoop
    antwoord.ja = true;
    assert.equal(await reken(), 409);
    await af();
    assert.deepEqual([await saldo(), !!await vraag(), vragen], [begin - 2 * prijs, true, []]);
    assert.deepEqual(fouten.filter(f => !/40[49]/.test(f)), []);
  });
