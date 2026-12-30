/* Blokkeren en melden werkt in Vonk en Rendez-vous via één dialoog
   (public/shared/blokkeerdialoog.js), hier op de echte opmaak van beide schermen.
   Draai los: node --test test/blokkeerdialoog.e2e.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const pw = laadPlaywright(), lees = f => fs.readFileSync(path.join(__dirname, '../public', f), 'utf8');

for (const scherm of ['vonk', 'rendezvous']) test(scherm + ': blokkeren zonder uitleg, melden met reden, en nooit twee keer', { skip: geenBrowser(pw) }, async () => {
  const html = lees('apps/' + scherm + '.html');
  assert.match(html, /RTGBlokkeerdialoog\(\{/); assert.match(html, /shared\/blokkeerdialoog\.js/);
  const dialoog = /<dialog[^>]*id="safetyDialog"[\s\S]*?<\/dialog>/.exec(html)[0];
  const browser = await pw.chromium.launch(browserOpties(pw));
  try {
    const page = await browser.newPage();
    await page.setContent(dialoog); await page.evaluate(lees('shared/blokkeerdialoog.js'));
    await page.evaluate(() => {
      window.log = []; window.zin = []; window.fout = false;
      window.deur = RTGBlokkeerdialoog({ meld: t => zin.push(t), klaar: () => log.push('klaar'),
        blokkeer: (wie, reden) => new Promise((ja, nee) => { log.push([wie, reden]); window.af = () => (fout ? nee(new Error('Geen verbinding.')) : ja()); }) });
      deur('x1', 'Zilveren Reiger');
    });
    assert.equal(await page.innerText('#safetyTitle'), 'Zilveren Reiger blokkeren?');
    await page.click('#blockReport');
    assert.deepEqual(await page.evaluate(() => [log, zin]), [[], ['Vul kort een reden in voor RTG.']]);
    await page.fill('#safetyReason', 'Vervelend');
    await page.evaluate(() => { fout = true; blockReport.click(); blockReport.click(); blockOnly.click(); af(); });
    await page.waitForFunction(() => zin.includes('Geen verbinding.') && !blockOnly.disabled);
    assert.deepEqual(await page.evaluate(() => log), [['x1', 'Vervelend']], 'een tweede tik doet niets');
    assert.equal(await page.inputValue('#safetyReason'), 'Vervelend', 'na een fout blijft de reden staan');
    await page.evaluate(() => { fout = false; blockOnly.click(); af(); });
    await page.waitForFunction(() => log.includes('klaar'));
    assert.deepEqual(await page.evaluate(() => log[1]), ['x1', ''], 'zonder melding gaat de reden niet mee');
    assert.equal(await page.evaluate(() => safetyDialog.open), false);
    await page.evaluate(() => deur('x2', 'Ander'));
    assert.equal(await page.inputValue('#safetyReason'), '');
  } finally { await browser.close(); }
});
