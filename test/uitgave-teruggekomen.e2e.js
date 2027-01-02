/* WAT EEN MENS ZIET ALS DE BANK EEN BETALING WEIGERT, in een echte browser
   (public/apps/werk/uitgaven.js): de uitgave zegt dat het geld terug is, de knop
   heropent haar, en het oude opdrachtnummer blijft leesbaar.

   Draai los: node --test test/uitgave-teruggekomen.e2e.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { wereld } = require('./lib/entiteitgeld');
const { laadPlaywright, browserOpties, geenBrowser, letOpFouten, wachtOpTekst } = require('./helper');
const pw = laadPlaywright();

test('een teruggekomen betaling staat er zo bij, en is op het scherm te heropenen', { skip: geenBrowser(pw), timeout: 240000 }, async () => {
  const bank = require('./lib/wachtbank')(); let w, browser;
  try {
    w = await wereld(bank.omgeving);
    assert.equal((await w.kies('entiteit', w.eva.context)).status, 200);
    const id = await w.uitgave(120);
    bank.weiger(true);
    const kenmerk = (await w.betaal(id)).body.uitgave.betaald.kenmerk;

    browser = await pw.chromium.launch(browserOpties(pw));
    const page = await (await browser.newContext({ serviceWorkers: 'block' })).newPage(), fouten = letOpFouten(page, []);
    await page.goto(w.f.base + '/apps/werk.html', { waitUntil: 'domcontentloaded' });
    await page.evaluate((s) => { localStorage.setItem('rtg_cookieinfo_v1', '1'); localStorage.setItem('rtg_werk_sessie', JSON.stringify(s)); }, w.dan.context);
    await page.goto(w.f.base + '/apps/werk.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.RTGWerkModules && window.RTGWerkModules.MODULES.uitgaven &&
      !document.getElementById('inhoud').hidden, null, { timeout: 15000 });
    await page.evaluate(() => {
      document.getElementById('tabModules').click();
      const k = document.getElementById('mKeuze'); k.value = 'uitgaven'; k.dispatchEvent(new Event('change'));
    });
    await wachtOpTekst(page, /teruggekomen van de bank.*Het geld staat weer op de rekening/s, { in: '#mLijst' });

    const nr = await page.evaluate(() => window.RTGWerkActies.HANDELINGEN.uitgaven.findIndex((h) => h[1] === '/uitgave/heropen'));
    await page.fill('#a_h' + nr + '_id', id);
    await page.click('#mActie [data-doe="' + nr + '"]');
    await wachtOpTekst(page, /Heropend\. Er is nu niets betaald/, { in: '#melding' });
    await wachtOpTekst(page, new RegExp('goedgekeurd.*eerder teruggekomen: ' + kenmerk, 's'), { in: '#mLijst' });
    assert.equal(await w.saldo(), 40000, 'er ging niets af');
    assert.deepEqual(fouten, []);
  } finally { if (browser) await browser.close(); if (w) await w.f.sluit(); bank.weg(); }
});
