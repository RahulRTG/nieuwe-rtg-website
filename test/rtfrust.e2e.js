/* Scherm-test voor rust.html: de box-ademhaling met zachte teller en het
   stiltemoment. Alles op deze pagina blijft lokaal (er gaat niets naar de
   server); de test kijkt alleen naar het scherm zelf.
   Draait alleen waar een browser beschikbaar is. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { letOpFouten } = require('./helper');
const { inrichting } = require('./lib/foundation-route-browser');
const { context } = require('./lib/foundation-kind-browser');
const f = inrichting(test);

test('Even rust: de ademteller loopt, de fasen wisselen en het stiltemoment vult de ring',
  { skip: f.skip, timeout: 60000 }, async () => {
  const ctx = await context(f.browser, f.sessie);
  try {
    const page = await ctx.newPage(), fouten = [];
    letOpFouten(page, fouten);
    await f.land(page, 'rust', f.srv.base);

    /* de ademhaling: fase + teller, en de fase wisselt na vier tellen */
    await page.evaluate(() => { document.querySelector('#ademStart').click(); });
    await page.waitForFunction(() => document.querySelector('#fase').textContent === 'Adem in' &&
      /^[1-4]$/.test(document.querySelector('#tel').textContent), null, { timeout: 8000 });
    await page.waitForFunction(() => document.querySelector('#fase').textContent === 'Houd vast',
      null, { timeout: 8000 });
    await page.evaluate(() => { document.querySelector('#ademStart').click(); });
    assert.equal(await page.evaluate(() => document.querySelector('#fase').textContent), 'Klaar?',
      'stoppen zet alles netjes terug');

    /* het stiltemoment: de ring loopt vol, en stoppen mag altijd */
    await page.evaluate(() => { document.querySelector('[data-t="stil"]').click(); });
    const vol = await page.evaluate(() => parseFloat(document.querySelector('#stilLoop').style.strokeDashoffset));
    await page.evaluate(() => { document.querySelector('#stilStart').click(); });
    await page.waitForFunction(v => parseFloat(document.querySelector('#stilLoop').style.strokeDashoffset) < v - 1,
      vol, { timeout: 8000 });
    assert.equal(await page.evaluate(() => document.querySelector('#stilTekst').textContent), '',
      'tijdens de minuut is het scherm stil -- geen tekst, geen druk');
    await page.evaluate(() => { document.querySelector('#stilStart').click(); });
    assert.ok(await page.evaluate(() => /Een minuut voor jezelf/.test(document.querySelector('#stilTekst').textContent)),
      'stoppen mag altijd, zonder gedoe');

    assert.deepEqual(fouten, [], 'geen JS-fouten op de pagina');
  } finally {
    await ctx.close();
  }
});
