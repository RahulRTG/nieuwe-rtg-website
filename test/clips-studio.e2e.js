/* Scherm-test voor de Clips-studio: knippen, geluid en ondertitels, en het
   toegangsfilter in de kop. test/clips.test.js bewijst de server-kant; deze
   bewijst dat de studio op het scherm werkt en dat de feed de standen toont.
   Draait alleen waar een browser beschikbaar is; anders overgeslagen.
   Draai: npm run e2e */
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, stopHard, maakBetaaldRtgTestaccount, letOpFouten, laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { weergaven, openActie } = require('./lib/persoonlijk-ds');
const { studioweergaven } = require('./lib/opname-ds');
const pw = laadPlaywright();
const api = async (base, pad, body, token) => {
  const r = await fetch(base + pad, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify(body || {})
  });
  const data = await r.json();
  assert.equal(r.status, 200, pad + ' tijdens voorbereiding: ' + JSON.stringify(data));
  return data;
};

test('Clips-studio: knippen, geluid, ondertitels en het toegangsfilter',
  { skip: geenBrowser(pw) }, async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-clips-e2e-'));
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  let browser;
  try {
    const t = Date.now();
    const reg = await api(base, '/api/auth/register', { name: 'Clip E2E', email: 'ce' + t + '@e.test',
      phone: '06' + String(t).slice(-8), password: 'geheim123', geboortedatum: '1995-05-05', tier: 'rtg' });
    maakBetaaldRtgTestaccount(TMP, 'ce' + t + '@e.test');
    // twee clips: een die we bewerken, en een kale om het filter op te toetsen
    const mijn = await api(base, '/api/clips/maak', { titel: 'Kade bij avond', duurS: 30 }, reg.token);
    await api(base, '/api/clips/maak', { titel: 'Zonder ondertitel', duurS: 8 }, reg.token);

    browser = await pw.chromium.launch(browserOpties(pw));
    const page = await browser.newPage({reducedMotion:'reduce',serviceWorkers:'block'});
    const fouten = [];
    letOpFouten(page, fouten);
    await page.addInitScript((tok) => {
      localStorage.setItem('rtg_member_token', tok);
      localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1');
    }, reg.token);
    await page.goto(base + '/apps/clips.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => /Kade bij avond/.test(document.body.textContent), null, { timeout: 15000 });

    await page.waitForFunction(()=>window.RTGDs&&RTGDs.weergave);
    await weergaven(page,'clips-selectie');
    // de studio openen op de eigen clip
    await page.click('[data-id="' + mijn.id + '"] .rij button:nth-child(3)');
    await page.waitForSelector('#knipVan', { timeout: 8000 });

    await studioweergaven(page,'clips-bewerken');
    // knippen: het scherm meldt de nieuwe speelduur en dat het origineel heel bleef
    await page.fill('#knipVan', '4');
    await page.fill('#knipTot', '19');
    await page.click('#knipZet');
    await page.waitForFunction(() => /15 seconden/.test(document.querySelector('#knipStatus').textContent),
      null, { timeout: 8000 });
    assert.match(await page.evaluate(() => document.querySelector('#knipStatus').textContent),
      /origineel is heel gebleven/);

    // geluid: "stil" is een mededeling van de maker, geen muziekkeuze
    await page.click('[data-geluid="stil"]');
    await page.waitForFunction(() => document.querySelector('[data-geluid="stil"]').getAttribute('aria-pressed') === 'true',
      null, { timeout: 8000 });

    // ondertitels bewaren
    const velden = await page.$$('#cueLijst .cue input');
    await velden[0].fill('1');
    await velden[1].fill('4');
    await velden[2].fill('Het is bijna donker.');
    await page.click('#cueBewaar');
    await page.waitForFunction(() => /1 regel bewaard/.test(document.querySelector('#knipStatus').textContent),
      null, { timeout: 8000 });

    await page.click('#knipDicht');
    // de feed draagt nu het merk "ondertiteld" en de stand van het geluid
    await page.waitForFunction(() => /ondertiteld/.test(document.body.textContent), null, { timeout: 8000 });
    const feed = await page.evaluate(() => document.querySelector('#feed').textContent);
    assert.match(feed, /zonder geluid te bekijken/, 'de kijker leest wat hij gaat horen: ' + feed.slice(0, 200));
    assert.match(feed, /15s/, 'en de speelduur volgt de knip');

    /* Het toegangsfilter, gezien door een KIJKER. Bij de maker zelf staat zijn
       eigen werk altijd bovenaan -- het filter gaat over wat je kijkt, niet over
       wat je maakte -- dus is een tweede lid nodig om hem te zien werken. */
    const kijker = await api(base, '/api/auth/register', { name: 'Kijker E2E', email: 'ke' + t + '@e.test',
      phone: '06' + String(t + 1).slice(-8), password: 'geheim123', geboortedatum: '1994-04-04', tier: 'rtg' });
    assert.equal(kijker.state.user.tier, 'guest', 'registratie verleent nog geen betaalrechten');
    // Het filter wordt door een afzonderlijk betaald RTG-lid gebruikt, niet door de maker.
    maakBetaaldRtgTestaccount(TMP, 'ke' + t + '@e.test');
    await api(base, '/api/clips/feed', {}, kijker.token);
    const pagina2 = await browser.newPage({reducedMotion:'reduce',serviceWorkers:'block'});
    letOpFouten(pagina2, fouten);
    await pagina2.addInitScript((tok) => {
      localStorage.setItem('rtg_member_token', tok);
      localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1');
    }, kijker.token);
    await pagina2.goto(base + '/apps/clips.html', { waitUntil: 'domcontentloaded' });
    await pagina2.waitForFunction(() => /Zonder ondertitel/.test(document.querySelector('#feed').textContent),
      null, { timeout: 15000 });

    await pagina2.click('#volgbaar');
    await pagina2.waitForFunction(() => !/Zonder ondertitel/.test(document.querySelector('#feed').textContent),
      null, { timeout: 8000 });
    assert.match(await pagina2.evaluate(() => document.querySelector('#feed').textContent), /Kade bij avond/,
      'wat wel ondertiteld is, blijft gewoon staan');
    assert.equal(await pagina2.evaluate(() => document.querySelector('#volgbaar').getAttribute('aria-pressed')), 'true');

    const zonder=await browser.newPage({reducedMotion:'reduce',serviceWorkers:'block'});
    await zonder.addInitScript(()=>{localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');});
    letOpFouten(zonder,fouten);await zonder.goto(base+'/apps/clips.html');
    await zonder.getByRole('heading',{name:'Uw clips beginnen hier'}).waitFor();
    assert.equal(await zonder.locator('#feed .clip').count(),0);
    assert.equal(await zonder.getByRole('link',{name:'Naar uw account'}).getAttribute('href'),'/apps/app.html');
    await zonder.waitForFunction(()=>window.RTGDs&&RTGDs.weergave);await weergaven(zonder,'clips-toegang');await zonder.close();

    assert.deepEqual(fouten, [], 'geen JS-fouten op de pagina');
  } finally {
    if (browser) try { await browser.close(); } catch (e) {}
    await stopHard(child);
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
  }
});
