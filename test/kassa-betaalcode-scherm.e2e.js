/* DE KASSA WEET NIET OF ER BETAALD IS, OP HET SCHERM (public/apps/kassa.html en public/apps/leverancier/leverancier-64.js).

   De klant betaalt met een betaalcode, de server verwerkt het, en het antwoord komt nooit aan. De medewerker staat dan
   voor een klant en weet van niets. Het scherm hoort te zeggen dat het niet zeker is, de bon te laten liggen, en bij de
   volgende tik dezelfde sleutel te sturen: dan herkent de server de betaling (server/kern/kassa/betaalbon.js) en komt de
   bon van de eerste, met erbij dat er niet opnieuw is betaald. De volgende verkoop is weer een nieuwe, ook als het
   precies dezelfde is.

   Beide kassaschermen doen dat zelf, dus beide worden hier bediend. Draai: npm run e2e */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { startServer, stop, letOpFouten, laadPlaywright, browserOpties, geenBrowser, wachtOpTekst, wachtOpWaarde } = require('./helper');

const pw = laadPlaywright();
const NIET_ZEKER = /niet zeker of er betaald is/;
const SCHERMEN = {
  /* `zegt`: wat het scherm over de betaling meldt. De Kassa schrijft het op haar vlak, de zaak-app houdt een venster open. */
  'De Kassa': { pagina: '/apps/kassa.html', klaar: '.art', opBon: page => page.click('.art >> nth=0'),
    betaal: async (page, code) => { await page.click('#payRtg'); await page.fill('#payCode', code); await page.click('#payOk'); },
    zegt: (page, vensters, wat) => wachtOpTekst(page, wat, { in: '#uitkomst' }),
    bonLigtEr: page => page.evaluate(() => document.querySelectorAll('#bon .regel').length) },
  'de zaak-app': { pagina: '/apps/leverancier.html', klaar: '#kassaWrap [data-pos]', open: page => page.evaluate(() => { delete window.TapPay; delete window.RTGScanknop; }),
    opBon: page => page.click('#kassaWrap [data-pos] >> nth=0'), betaal: (page, code, stel) => { stel(code); return page.click('#kassaWrap .js-pay[data-method="rtgpay"]'); },
    zegt: (page, vensters, wat) => wachtOpWaarde(() => vensters.some(v => wat.test(v)), { ms: 10000, wat: 'het venster over de betaling' }),
    bonLigtEr: page => page.evaluate(() => document.querySelectorAll('#kassaWrap .pos-line:not(.total)').length) }
};

test('valt het antwoord op een betaling weg, dan betaalt de klant bij de volgende tik niet nog eens', { skip: geenBrowser(pw) }, async t => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-kassabetaal-'));
  const srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: map, RTG_DEMO: '1' } });
  let browser;
  t.after(async () => { if (browser) await browser.close(); await stop(srv.child); fs.rmSync(map, { recursive: true, force: true }); });
  const api = async (pad, body, token) => (await fetch(srv.base + pad, { method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) })).json();

  const lid = (await api('/api/login', { tier: 'rtg' })).token;
  await api('/api/pay/oplaad', { centen: 100000, idem: 'kassascherm' }, lid);
  const saldo = async () => (await api('/api/pay/overzicht', {}, lid)).saldo;
  const code = async () => (await api('/api/pay/kascode', { maxCenten: 50000 }, lid)).code;
  const baas = (await api('/api/supplier/roster', { code: 'KIKUNOI' })).staff.find(x => x.role === 'manager');
  const zaak = (await api('/api/supplier/login', { code: 'KIKUNOI', staffId: baas.id, pin: '1234' })).token;
  const bonnen = async () => (await api('/api/supplier/kassa/dagrapport', {}, zaak)).bonnen;
  assert.ok(await saldo() >= 100000 && zaak, 'er staat geld op de rekening en de kassa is open');

  browser = await pw.chromium.launch(browserOpties(pw));
  for (const [naam, scherm] of Object.entries(SCHERMEN)) await t.test(naam, async () => {
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    const page = await ctx.newPage(), fouten = [], vensters = [], sleutels = [];
    letOpFouten(page, fouten);
    let getypt = null;
    page.on('dialog', d => { if (d.type() === 'prompt') return d.accept(getypt); vensters.push(d.message()); return d.accept(); });
    await page.addInitScript(o => { for (const [k, v] of Object.entries(o)) localStorage.setItem(k, v); },
      { rtg_sup_token: zaak, rtg_lang: 'nl', rtg_cookieinfo_v1: '1' });
    let kwijt = true;
    await page.route('**/api/supplier/pos/sale', async route => {
      sleutels.push(route.request().postDataJSON().idem);
      if (!kwijt) return route.continue();
      await route.fetch();            // de server verwerkt de betaling echt
      return route.abort('failed');   // en de kassa hoort er niets van
    });
    await page.goto(srv.base + scherm.pagina + (naam === 'De Kassa' ? '' : '?sector=restaurant&rtmail=kassa'), { waitUntil: 'domcontentloaded' });
    await page.waitForSelector(scherm.klaar, { state: 'visible', timeout: 20000 });
    if (scherm.open) await scherm.open(page);
    const reken = async () => scherm.betaal(page, await code(), c => { getypt = c; });

    const had = { saldo: await saldo(), bonnen: await bonnen() };
    await scherm.opBon(page);
    await reken();
    await scherm.zegt(page, vensters, NIET_ZEKER);
    const prijs = had.saldo - await saldo();
    assert.ok(prijs > 0, 'de klant betaalde wel');
    assert.deepEqual([await bonnen(), await scherm.bonLigtEr(page)], [had.bonnen + 1, 1], 'de bon staat bij de server, en ligt nog op het scherm');

    // de medewerker tikt nog eens, met een nieuwe code van dezelfde klant
    kwijt = false;
    await reken();
    await scherm.zegt(page, vensters, /was al binnen, en dit is de bon daarvan\. Er is nu niet opnieuw betaald\./);
    assert.deepEqual([had.saldo - await saldo(), await bonnen()], [prijs, had.bonnen + 1], 'er is een keer betaald, voor een bon');
    await wachtOpWaarde(async () => await scherm.bonLigtEr(page) === 0, { ms: 10000, wat: 'een lege bon' });

    // en de volgende klant met precies dezelfde bestelling is een nieuwe verkoop
    await scherm.opBon(page);
    await reken();
    await wachtOpWaarde(async () => await bonnen() === had.bonnen + 2, { ms: 10000, wat: 'de tweede bon' });
    assert.equal(had.saldo - await saldo(), 2 * prijs);
    assert.deepEqual([sleutels.length, new Set(sleutels).size, sleutels[0] === sleutels[1]], [3, 2, true], 'een sleutel per bon, niet per tik');
    assert.deepEqual(fouten.filter(f => !/Failed to load resource|ERR_FAILED/.test(f)), []);
    await ctx.close();
  });
});
