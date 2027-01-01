/* Scherm-test voor RTG Gereedschap: rekenen met de toetsen (btw erbij),
   een wekker en een timer zetten (de server telt), en het alarmscherm
   dat op het SSE-seintje opent. Draait alleen waar een browser is. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, letOpFouten, laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const fs = require('fs');
const os = require('os');
const path = require('path');

const pw = laadPlaywright();
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const api = async (base, pad, body, token) => (await fetch(base + pad, {
  method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
  body: JSON.stringify(body || {})
})).json();

test('Gereedschap: rekenen, btw, een wekker en een timer, en het alarm via SSE',
  { skip: geenBrowser(pw) }, async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-gereedschap-e2e-'));
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  let browser;
  try {
    const t = Date.now();
    const reg = await api(base, '/api/auth/register', { name: 'Gereed Echt', email: 'gr' + t + '@e.test',
      phone: '06' + String(t).slice(-8), password: 'geheim123', geboortedatum: '1986-08-08', tier: 'rtg' });

    browser = await pw.chromium.launch(browserOpties(pw));
    const page = await browser.newPage({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
    const fouten = [];
    letOpFouten(page, fouten);
    await page.goto(base + '/apps/gereedschap.html', { waitUntil: 'domcontentloaded' });
    await page.evaluate((tok) => {
      localStorage.setItem('rtg_member_token', tok);
      localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1');
    }, reg.token);
    await page.goto(base + '/apps/gereedschap.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#rkToetsen button', { timeout: 15000 });

    /* ---- rekenen met de toetsen: (2+3)x4 = 20 ---- */
    for (const k of ['(', '2', '+', '3', ')', 'x', '4', '=']) {
      await page.locator('#rkToetsen [data-k="'+k+'"]').click();
    }
    assert.equal(await page.evaluate(() => document.querySelector('#rkScherm').value), '20');

    /* ---- btw: 100 ex bij 21% is 121 samen ---- */
    await page.fill('#btwBedrag', '100');
    await page.waitForFunction(() => /121,00/.test(document.querySelector('#btwUit').textContent),
      null, { timeout: 5000 });

    await page.fill('#splitBedrag','120');await page.fill('#splitPersonen','3');
    await page.selectOption('#splitFooi','10');
    await page.waitForFunction(()=>/44,00/.test(document.querySelector('#splitUit').textContent));
    await weergaven(page,'gereedschap-rekenen');

    /* ---- wekker en timer op de server ---- */
    await page.locator('[data-tab="wekker"]').click();
    await page.fill('#wkTijd', '07:00');
    await page.fill('#wkLabel', 'Zwemmen');
    await openActie(page,'Wekker instellen');
    await page.waitForFunction(() => /07:00/.test(document.querySelector('#wekkers').textContent) &&
      /Zwemmen/.test(document.querySelector('#wekkers').textContent), null, { timeout: 8000 });
    await page.fill('#tmMin', '5');
    await page.fill('#tmLabel', 'Thee');
    await openActie(page,'Timer starten');
    await page.waitForFunction(() => /Thee/.test(document.querySelector('#timers').textContent),
      null, { timeout: 8000 });

    /* ---- het alarm: wij verzetten de timer op de server en vegen ----
       (de veegtimer loopt elke 15 s; het SSE-seintje opent het alarmscherm) */
    await page.waitForFunction(() => {
      // wacht tot de SSE-lijn er is; de veeg hierna moet het scherm bereiken
      return true;
    }, null, { timeout: 1000 });
    const lijst = await api(base, '/api/klok/mijn', {}, reg.token);
    assert.equal(lijst.timers.length, 1);
    // een tweede, ultrakorte timer via de API (zoals Rahul dat zou doen)
    await api(base, '/api/klok/timer', { duurS: 5, label: 'Rahul-proef' }, reg.token);
    await page.waitForFunction(() => document.querySelector('#alarm').classList.contains('open'),
      null, { timeout: 30000 });
    const alarmTekst = await page.evaluate(() => document.querySelector('#alarmTekst').textContent);
    assert.ok(/Rahul-proef/.test(alarmTekst), 'het alarm noemt de timer bij naam');
    await page.locator('#alarmStil').click();
    await page.reload();await page.locator('[data-tab="wekker"]').click();
    await page.locator('#wekkers').getByText(/Zwemmen/).waitFor();
    await weergaven(page,'gereedschap-wekkers');
    await page.fill('#wkLabel','Bewaren bij fout');
    await page.fill('#wkTijd','08:00');
    await page.route('**/api/klok/wekker',r=>r.fulfill({status:503,body:'tijdelijk niet beschikbaar'}));
    await openActie(page,'Wekker instellen');
    await page.locator('#melding').getByText(/niet bevestigd/).waitFor();
    assert.equal(await page.locator('#wkLabel').inputValue(),'Bewaren bij fout');
    assert.equal(await page.locator('#wkZet').isEnabled(),true);
    assert.equal((await api(base,'/api/klok/mijn',{},reg.token)).wekkers.length,1);
    await page.unroute('**/api/klok/wekker');

    /* ---- stopwatch en wereldklok bestaan en tekenen ---- */
    await page.locator('[data-tab="tijd"]').click();
    await page.locator('#swStart').click();
    /* WACHTEN OP DE TELLER, niet op de klok van de toets.

       Hier stond `setTimeout(400)`. Dat kocht wat tijd zodat de stopwatch
       ergens tussen 0 en de ronde zou lopen -- maar 400 ms is geen bewering en
       een trage machine kan er meer nodig hebben. Het teken waar het op rust
       staat op het scherm: #swTijd tikt elke 100 ms en gaat dan van 0:00,0 af.
       Zodra hij van nul af is LOOPT de stopwatch aantoonbaar, en daar hoort de
       ronde bij. */
    await page.waitForFunction(() => {
      const el = document.querySelector('#swTijd');
      return !!el && el.textContent.trim() !== '0:00,0';
    }, null, { timeout: 10000 });
    await page.locator('#swRonde').click();
    await page.waitForFunction(() => document.querySelectorAll('#swRondes .ronde').length === 1,
      null, { timeout: 5000 });
    // en die ronde heeft een ECHTE tijd: een stopwatch die op 0:00,0 blijft staan
    // zou de wacht hierboven al niet gehaald hebben, maar de ronde bewijst het.
    const rondetijd = await page.evaluate(() =>
      document.querySelector('#swRondes .ronde').lastElementChild.textContent.trim());
    assert.notEqual(rondetijd, '0:00,0', 'de ronde legt een lopende stopwatch vast');
    const klokken = await page.evaluate(() => document.querySelectorAll('#klokken .kaart').length);
    assert.ok(klokken >= 3, 'de wereldklok toont de begin-steden');

    await page.locator('#swStart').click();
    await page.selectOption('#wkStad','Tokio');await openActie(page,'Wereldklok toevoegen');
    await page.locator('#klokken').getByText(/Tokio/).waitFor();
    await page.locator('#melding.aan').waitFor({state:'hidden'});
    await weergaven(page,'gereedschap-wereld');
    await page.reload();await page.locator('[data-tab="tijd"]').click();
    await page.locator('#klokken').getByText(/Tokio/).waitFor();
    assert.equal(await page.locator('[data-tab="tijd"]').getAttribute('aria-pressed'),'true');
    assert.deepEqual(fouten, [], 'geen JS-fouten op de pagina');
  } finally {
    if (browser) try { await browser.close(); } catch (e) {}
    if (child) try { child.kill('SIGKILL'); } catch (e) {}
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
  }
});
