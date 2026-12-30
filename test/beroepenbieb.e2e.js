'use strict';
/* De Beroepen-Bibliotheek in de browser: een tiener kiest een vak, leest de les,
   ziet het antwoord pas na een tik, bewaart het beroep zonder dat de les
   dichtklapt, en klikt door naar de schoolles die erbij hoort. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, stop, letOpFouten, laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const pw = laadPlaywright();

test('een les over een vak lezen, bewaren en doorklikken naar school', { skip: geenBrowser(pw) }, async () => {
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_AI_UIT: '1' } });
  let browser;
  try {
    const post = (p, b) => fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json());
    const g = await post('/api/foundation/gezin/maak', { gezinsnaam: 'Vakgezin', naam: 'Mam', pin: '1234' });
    const kp = await post('/api/foundation/gezin/profiel/maak', { code: g.code, token: g.token, naam: 'Sem', rol: 'kind', groep: 'tiener', geboortedatum: '2012-05-05' });
    const k = await post('/api/foundation/gezin/profiel/kies', { gezinscode: g.gezinscode, profielId: kp.profiel.id });
    browser = await pw.chromium.launch(browserOpties(pw));
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'nl-NL', serviceWorkers: 'block' });
    await ctx.addInitScript(s => localStorage.setItem('rtf_sessie', JSON.stringify(s)), { code: g.code, token: k.token, profiel: k.profiel || kp.profiel, gezinscode: g.gezinscode });
    const p = await ctx.newPage(), fouten = []; letOpFouten(p, fouten);
    await p.goto(base + '/apps/foundation/beroepen.html', { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('#bbGrid .app', { timeout: 20000 });
    assert.doesNotMatch(await p.innerText('.wrap'), /miljoen|Installeer|€/, 'geen verzonnen aanbod');
    await p.selectOption('#bbWereld', 'zaken');
    await p.fill('#bbZoek', 'boekhouder');
    await p.locator('#bbGrid .app b', { hasText: 'Boekhouder' }).waitFor();
    await p.selectOption('#bbWereld', 'techniek');
    await p.fill('#bbZoek', 'timmerman');
    await p.waitForFunction(() => document.querySelectorAll('#bbGrid .app').length === 2);
    assert.deepEqual(await p.locator('#bbGrid .app b').allInnerTexts().then(n => n.filter(x => /timmerman/i.test(x))), ['Timmerman', 'Restauratietimmerman']);
    await p.fill('#bbZoek', 'timmerman kozijnen');
    await p.waitForFunction(() => document.querySelectorAll('#bbGrid .app').length === 1);
    await p.click('.app summary');
    assert.equal(await p.locator('.app details details p').isVisible(), false, 'het antwoord staat er niet meteen');
    await p.click('.app details details summary');
    assert.match(await p.innerText('.app details details p'), /150 cm/);
    await p.click('.bbBewaar');
    await p.waitForFunction(() => document.querySelector('.bbBewaar').textContent === 'Niet meer bewaren');
    assert.equal(await p.locator('.app > details').getAttribute('open'), '', 'de les blijft open na bewaren');
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await p.locator('.app a', { hasText: 'Pythagoras' }).click();
    await p.locator('#sbGrid .app b', { hasText: 'De stelling van Pythagoras' }).waitFor({ timeout: 20000 });
    await p.goto(base + '/apps/foundation/beroepen.html', { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('#bbGrid .app', { timeout: 20000 });
    await p.click('#bbMijn');
    await p.waitForFunction(() => document.querySelectorAll('#bbGrid .app').length === 1);
    await p.click('.bbBewaar');
    await p.locator('#bbGrid .leeg').waitFor();
    assert.deepEqual(fouten, []);
  } finally { if (browser) await browser.close(); await stop(child); }
});
