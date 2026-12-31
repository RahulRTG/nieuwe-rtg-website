'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { laadBrowser } = require('./browser');
const { browserOpties, geenBrowser } = require('./helper');
const pw = laadBrowser();

test('vertraagde Werk OS-focus respecteert een later geopend dialoog en een gesloten opdrachtgebied',
  { skip: geenBrowser(pw) }, async () => {
    const browser = await pw.chromium.launch(browserOpties(pw));
    try {
      const page = await browser.newPage();
      await page.setContent('<div class="wk-tabs"><button id="wkRahulTab">Rahul</button></div>' +
        '<section class="wk-rahul"><button id="wkMouth">Vraag</button><button id="wkRahulExpand">Sluiten</button>' +
        '<input id="wkRahulInput"></section>' +
        '<section id="laag" role="dialog" hidden><button id="laagKnop">Andere handeling</button></section>');
      await page.evaluate(() => {
        window.focusTaken = [];
        window.setTimeout = fn => { window.focusTaken.push(fn); return window.focusTaken.length; };
        document.addEventListener('keydown', ev => {
          if (ev.key === 'Escape') document.getElementById('laag').hidden = true;
        });
      });
      await page.addScriptTag({ path: path.join(__dirname, '../public/apps/werk/ai-toggle.js') });
      await page.locator('#wkRahulTab').click();
      await page.evaluate(() => window.focusTaken.shift()());
      assert.equal(await page.locator('#wkRahulInput').evaluate(el => el === document.activeElement), true,
        'zonder andere laag krijgt de opdrachtinvoer focus');
      await page.locator('#wkRahulExpand').click();
      await page.locator('#wkRahulTab').click();
      await page.evaluate(() => {
        document.getElementById('laag').hidden = false;
        document.getElementById('laagKnop').focus();
        window.focusTaken.shift()();
      });
      assert.equal(await page.locator('#laagKnop').evaluate(el => el === document.activeElement), true,
        'vertraagde opdrachtfocus mag de geopende dialoog niet verlaten');
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('#laag').isVisible(), false);
      assert.equal(await page.locator('.wk-rahul').isVisible(), true,
        'Escape sluit uitsluitend de bovenste laag');
      await page.locator('#wkRahulExpand').click();
      await page.locator('#wkRahulTab').click();
      await page.locator('#wkRahulExpand').click();
      await page.evaluate(() => window.focusTaken.shift()());
      assert.equal(await page.locator('#wkRahulInput').evaluate(el => el === document.activeElement), false,
        'een gesloten opdrachtgebied neemt geen focus terug');
    } finally { await browser.close(); }
  });
