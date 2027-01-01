/* Real member, server reads/writes and Edge navigation. Only transport failures
   and delivery order are controlled; no fabricated member or search results. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startServer, stopHard, laadPlaywright, browserOpties, geenBrowser,
  elevateTier, edgeActies, letOpFouten } = require('./helper');
const {openActie,weergaven} = require('./lib/persoonlijk-ds');
const pw = laadPlaywright();
test('Wereld DS: feed, netwerk, profiel en publicatie via één Edge',
  { skip: geenBrowser(pw), timeout: 180000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wereld-context-'));
  const srv = await startServer({ env: { RTG_DATA_DIR: dir, SMTP_URL: '', RTG_AI_UIT: '1' } });
  let browser;
  const post = async (url, body, token) => {
    const r = await fetch(srv.base + url, { method: 'POST', headers: {
      'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {})
    }, body: JSON.stringify(body || {}) });
    assert.equal(r.status, 200, url); return r.json();
  };
  try {
    const member = await post('/api/auth/register', { name: 'Context reader', email: 'context@e.test',
      phone: '0612345678', password: 'geheim123', geboortedatum: '1990-02-02', tier: 'rtg' });
    const office = await post('/api/office/login', { code: 'RTG-OFFICE' });
    await elevateTier(srv.base, member.token, 'lifestyle', office.token);
    browser = await pw.chromium.launch(browserOpties(pw));
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
    await page.addInitScript(token => {
      localStorage.setItem('rtg_member_token', token);
      localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1');
    }, member.token);
    const errors = []; letOpFouten(page, errors);
    const tab = id => openActie(page, {homeTab:'Bekijk uw momenten', ontdekTab:'Zoek in uw netwerk', profielTab:'Bekijk uw profiel'}[id]);
    await page.goto(srv.base + '/apps/wereld.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#werelden button');
    assert.equal(await page.locator('#werelden button').first().getAttribute('aria-controls'), 'feed',
      'de wereldkeuze koppelt de bestaande feed');


    await page.waitForFunction(()=>window.RTGDs && RTGDs.weergave);
    await weergaven(page,'wereld-feed');
    await openActie(page,'Uw Saloon-voorkeuren');
    assert.equal(await page.locator('#saloonKeuzes').getAttribute('open'), '');
    const voor = (await post('/api/wereld/feed',{modus:'alles',lens:'all',ervaring:'saloon'},member.token)).items.map(i=>i.id);
    await openActie(page,'Delen in Saloon');
    const dialog = page.locator('dialog[open]'); await dialog.waitFor();
    assert.equal(await dialog.evaluate(d => d.contains(document.activeElement)),true);
    await page.keyboard.press('Escape'); await dialog.waitFor({state:'hidden'});
    assert.deepEqual((await post('/api/wereld/feed',{modus:'alles',lens:'all',ervaring:'saloon'},member.token)).items.map(i=>i.id),voor,
      'voorbereiden plaatst geen bericht');
    await openActie(page,'Delen in Saloon');
    await dialog.locator('[name="tekst"]').fill('Mijn eigen DS-moment');
    await dialog.locator('[name="publiek"]').selectOption('alleenik');
    await dialog.getByRole('button',{name:'Bericht plaatsen',exact:true}).click();
    await dialog.waitFor({state:'hidden'});
    await page.waitForFunction(()=>!document.querySelector('#feed').hasAttribute('aria-busy'));
    await page.locator('#saloonZoekveld').fill('Mijn eigen DS-moment');
    await page.getByRole('button',{name:'Zoek in Saloon',exact:true}).click();
    await page.waitForFunction(()=>document.querySelector('#saloonStatus').textContent.startsWith('1 resultaten'));
    await page.locator('#feed').getByText('Mijn eigen DS-moment',{exact:true}).waitFor();
    await weergaven(page,'wereld-eigen-bericht');
    await page.locator('#feed').scrollIntoViewIfNeeded();
    await require('./lib/ds-toets').beeld(page,'wereld-bericht-inhoud');
    await page.reload();
    await page.waitForSelector('#saloonStatus');
    await page.locator('#feed').getByText('Mijn eigen DS-moment',{exact:true}).waitFor();
    for (const [actie,paneel] of [['Zoek in uw netwerk','#ontdek'],['Bekijk uw profiel','#profiel']]) {
      await openActie(page,actie); await page.locator(paneel).waitFor();
      await weergaven(page,'wereld-'+paneel.slice(1));
    }
    await page.setViewportSize({width:390,height:900});
    await page.evaluate(()=>document.documentElement.style.fontSize='200%');
    await require('./lib/ds-toets').geenOverloop(page);
    await page.evaluate(()=>document.documentElement.style.fontSize='');
    assert.deepEqual(errors,[]);
  } finally {
    if(browser) await browser.close(); await stopHard(srv.child);
    fs.rmSync(dir,{recursive:true,force:true});
  }
});
