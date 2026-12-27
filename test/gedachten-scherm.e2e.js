/* Schermtoets voor apps/gedachten.html.

   Het punt dat hier op het scherm zelf moet kloppen: bij een zin waar de
   crisisregel op aanslaat blijft de notitie STAAN en komt de hulp ernaast. Een
   motor die netjes bewaart en een scherm dat de tekst alsnog laat verdwijnen,
   is voor de schrijver hetzelfde verlies.
   Draait alleen waar een browser beschikbaar is; anders overgeslagen.
   Draai: npm run e2e */
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, stop, letOpFouten, laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const fs = require('fs');
const os = require('os');
const path = require('path');

const pw = laadPlaywright();
const {openActie,weergaven}=require('./lib/persoonlijk-ds');

async function openDeel(page, naam) {
  const knop = page.locator('.rtgdeel-balk button', { hasText: naam });
  if (await knop.count()) {
    await knop.click();
  }
}

test('Gedachtenboek: wat je opschrijft blijft staan, ook op je zwaarste moment',
  { skip: geenBrowser(pw) }, async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-gedscherm-'));
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  let browser;
  try {
    const reg = await fetch(base + '/api/auth/register', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Ged Lid', email: 'gedscherm@x.nl', phone: '0612345877',
        password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' })
    }).then(r => r.json());
    assert.ok(reg.token, 'lid-registratie geeft een token');

    browser = await pw.chromium.launch(browserOpties(pw));
    const page = await browser.newPage({viewport:{width:390,height:900},reducedMotion:'reduce'});
    page.setDefaultTimeout(15000);
    const paginaFouten = [];
    letOpFouten(page, paginaFouten);
    await page.addInitScript((tok) => {
      localStorage.setItem('rtg_member_token', tok);
      localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1');
    }, reg.token);
    await page.goto(base + '/apps/gedachten.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => {
      const e = document.getElementById('lijst');
      return e && e.textContent.trim() && !/laden/i.test(e.textContent);
    }, { timeout: 15000 });

    /* 1. gewoon opschrijven en teruglezen. */
    await openDeel(page, 'Iets opschrijven');
    await page.locator('#gTekst').fill('Vandaag was lang maar het ging.');
    const bewaar = page.locator('#gBewaar');
    await bewaar.scrollIntoViewIfNeeded();
    await openActie(page,'Notitie bewaren');
    await page.waitForFunction(() => /het ging/.test(document.getElementById('lijst').textContent),
      { timeout: 10000 });
    assert.equal(await page.locator('#gTekst').inputValue(), '',
      'het veld is leeg voor de volgende keer');
    assert.equal(await page.locator('#gHulp').textContent(), '',
      'en er staat geen hulpkaart bij een gewone zin');

    /* 2. de grens. De notitie hoort te BLIJVEN staan en de hulp ernaast. */
    await page.locator('#gTekst').fill('ik wil niet meer leven');
    await bewaar.scrollIntoViewIfNeeded();
    await bewaar.click();
    await page.waitForFunction(() => /0800-0113/.test(document.getElementById('gHulp').textContent),
      { timeout: 10000 });
    const hulp = await page.textContent('#gHulp');
    assert.match(hulp, /bewaard/i, 'het scherm zegt zelf dat er niets is weggegooid');

    await openDeel(page, 'Wat u eerder schreef');
    const lijst = await page.textContent('#lijst');
    assert.match(lijst, /niet meer leven/,
      'en de woorden staan er echt: ze laten verdwijnen zou eerlijk zijn bestraffen');
    assert.match(lijst, /het ging/, 'naast wat er al stond');

    await page.reload();
    await page.waitForFunction(()=>document.querySelector('#lijst').textContent.includes('het ging'));
    await openDeel(page,'Wat u eerder schreef');
    await page.waitForFunction(()=>!!window.RTGEdgeBlikveld);
    const context=await page.evaluate(()=>JSON.stringify(RTGEdgeBlikveld.voorRahul()));
    assert.doesNotMatch(context,/het ging|niet meer leven/,'Edge deelt geen notitietekst als Rahul-context');
    await weergaven(page,'gedachten');
    await openDeel(page,'Wat u eerder schreef');
    page.once('dialog',d=>d.dismiss());
    await page.locator('[data-weg]').first().click();
    assert.equal(await page.locator('.notitie').count(),2,'annuleren behoudt beide notities');
    page.once('dialog',d=>d.accept());
    await page.locator('[data-weg]').first().click();
    await page.waitForFunction(()=>document.querySelectorAll('.notitie').length===1);
    await page.reload();
    await page.waitForFunction(()=>document.querySelectorAll('.notitie').length===1);

    assert.deepEqual(paginaFouten, [], 'geen JS-fouten tijdens het scherm');
  } finally {
    if (browser) await browser.close();
    stop(child);
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
  }
});
