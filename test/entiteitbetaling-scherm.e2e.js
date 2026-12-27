/* WAT EEN MENS ZIET ALS DE EIGENAAR VAN DE ENTITEIT WEG IS, in een echte browser
   (public/apps/concern-werkruimtes.js, public/apps/werk/uitgaven.js).

   De grens zelf staat in test/entiteitbetaling-vertrek.test.js en
   test/entiteitbetaling-gestart.test.js, langs de routes. Hier gaat het om de
   schermen: een koppeling die je alleen met een kale aanroep kunt losmaken, kan een
   mens niet losmaken, en een betaling die "gestart" heet zonder dat iemand zegt wat
   hij ermee moet, blijft liggen.

   1. In Concern ziet Eva, die uit dienst is, welke werkruimte nog aan haar entiteit
      hangt. Losmaken vraagt een tweede klik en gebeurt pas daarna. Is dat niet op te
      halen, dan staat dat er, en niet niets.
   2. In het Werk OS leest Dan waarom er buiten RTG wordt betaald, ziet hij het IBAN
      van Eva niet, en vindt hij de knop die een gestarte betaling afmaakt.

   Draai los: node --test test/entiteitbetaling-scherm.e2e.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { wereld } = require('./lib/entiteitgeld');
const { laadPlaywright, browserOpties, geenBrowser, letOpFouten, wachtOpTekst } = require('./helper');
const pw = laadPlaywright();

test('1. in Concern maakt de eigenaar de werkruimte los waar zij niet meer in komt', { skip: geenBrowser(pw), timeout: 240000 }, async () => {
  const w = await wereld(); let browser;
  try {
    assert.equal((await w.kies('entiteit', w.eva.context)).status, 200);
    await w.vertrekt(w.eva);

    browser = await pw.chromium.launch(browserOpties(pw));
    const context = await browser.newContext({ serviceWorkers: 'block' });
    await context.addInitScript((token) => { localStorage.setItem('rtg_member_token', token); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, w.v.token);
    const stuk = await context.newPage();
    await stuk.route('**/api/concern/rekening', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"Er ging iets mis."}' }));
    await stuk.goto(w.f.base + '/apps/concern.html', { waitUntil: 'domcontentloaded' });
    await wachtOpTekst(stuk, /werkruimtes eraan hangen, zijn nu niet op te halen/, { in: '#rkVak' });
    assert.equal(await stuk.locator('#ruimteVak').count(), 0);
    await stuk.close();

    const page = await context.newPage(), fouten = letOpFouten(page, []), los = [];
    page.on('request', (r) => { if (r.url().endsWith('/api/concern/entiteit/werkruimte/los')) los.push(r.postDataJSON()); });
    await page.goto(w.f.base + '/apps/concern.html', { waitUntil: 'domcontentloaded' });
    const vak = page.locator('#ruimteVak'), knop = vak.locator('[data-ruimte-los="' + w.W + '"]'), paneel = vak.locator('[data-ruimte-paneel]');
    await knop.waitFor({ timeout: 20000 });
    assert.match(await vak.textContent(), /Ondernemerswerk/);

    /* De eerste klik legt uit en doet niets; annuleren laat alles staan. */
    await knop.click();
    await paneel.locator('[data-ruimte-bevestig]').waitFor();
    assert.match(await paneel.textContent(), /De werkruimte blijft bestaan.*betaalt dan niet meer van deze rekening/);
    await paneel.locator('[data-ruimte-annuleer]').click();
    assert.equal(await paneel.textContent(), '');
    assert.equal(los.length, 0, 'uitleggen en annuleren sturen niets');
    assert.equal((await w.lijst(w.dan.context)).tekenwijze.gekoppeld, true);

    await knop.click();
    await paneel.locator('[data-ruimte-bevestig]').click();
    await vak.waitFor({ state: 'detached' });
    await page.waitForSelector('#rkVak');
    assert.deepEqual(los, [{ entiteit: w.E, werkruimte: w.W }], 'een keer verstuurd');
    assert.equal(await page.locator('#ruimteVak').count(), 0, 'er hangt niets meer aan, dus het blok is weg');
    const na = await w.lijst(w.dan.context);
    assert.deepEqual([na.tekenwijze.gekoppeld, na.betaalwijze.gekozen], [false, 'extern']);
    assert.deepEqual(fouten, []);
  } finally { if (browser) await browser.close(); await w.f.sluit(); }
});

test('2. in het Werk OS staat waarom er buiten RTG wordt betaald, en hoe een gestarte betaling af komt', { skip: geenBrowser(pw), timeout: 240000 }, async () => {
  const w = await wereld({ RTG_STORE: 'json' }); let browser;
  try {
    assert.equal((await w.kies('entiteit', w.eva.context)).status, 200);
    const id = await w.uitgave(120);
    assert.equal((await w.betaal(id)).status, 200);
    await w.storing((u) => { delete u[id].betaald; delete u[id].betaalBon; });

    browser = await pw.chromium.launch(browserOpties(pw));
    const page = await (await browser.newContext({ serviceWorkers: 'block' })).newPage(), fouten = letOpFouten(page, []);
    async function alsDan() {
      await page.goto(w.f.base + '/apps/werk.html', { waitUntil: 'domcontentloaded' });
      await page.evaluate((s) => { localStorage.setItem('rtg_cookieinfo_v1', '1'); localStorage.setItem('rtg_werk_sessie', JSON.stringify(s)); }, w.dan.context);
      await page.goto(w.f.base + '/apps/werk.html', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.RTGWerkModules && window.RTGWerkModules.MODULES.uitgaven &&
        !document.getElementById('inhoud').hidden, null, { timeout: 15000 });
      await page.evaluate(() => {
        document.getElementById('tabModules').click();
        const k = document.getElementById('mKeuze'); k.value = 'uitgaven'; k.dispatchEvent(new Event('change'));
      });
      await wachtOpTekst(page, /Drukwerk 120/, { in: '#mLijst' });
      return page.evaluate(() => document.getElementById('mExtra').innerText.replace(/\s+/g, ' '));
    }

    /* Zolang Eva er werkt: hoe er betaald wordt, zonder haar rekeningnummer. */
    const voor = await alsDan();
    assert.match(voor, /van de RTG-rekening van de entiteit\./);
    assert.equal(voor.includes(w.iban), false, voor);

    await w.vertrekt(w.eva);
    assert.match(await alsDan(), /eigenaar van de gekoppelde entiteit.*buiten RTG betaald/);

    /* De gestarte betaling zegt welke knop haar afmaakt, en die knop doet het. */
    assert.match(await page.locator('#mLijst').innerText(), /gestart; kies .Betalen vanaf de entiteit. om te lezen of zij is uitgevoerd/);
    const nr = await page.evaluate(() => window.RTGWerkActies.HANDELINGEN.uitgaven.findIndex((h) => h[0] === 'Betalen vanaf de entiteit'));
    await page.fill('#a_h' + nr + '_id', id);
    await page.click('#mActie [data-doe="' + nr + '"]');
    await wachtOpTekst(page, /had deze uitgave al betaald/, { in: '#melding' });
    await wachtOpTekst(page, /betaald \(entiteit,/, { in: '#mLijst' });
    assert.equal(await w.saldo(), 40000 - 12000, 'een keer afgeschreven');
    assert.deepEqual(fouten, []);
  } finally { if (browser) await browser.close(); await w.f.sluit(); }
});
