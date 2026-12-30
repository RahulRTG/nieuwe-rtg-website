'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs');
const { bladen } = require('./lib/ds-toets');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper');
const pw = laadPlaywright(), skip = geenBrowser(pw);
let srv, browser;
test.before(async () => {
  if (skip) return;
  srv = await startServer({ env: { RTG_AI_UIT: '1', SMTP_URL: '', RTG_DEMO: '1' } });
  browser = await pw.chromium.launch(browserOpties(pw));
});
test.after(async () => { if (browser) await browser.close(); if (srv) await stop(srv.child); });
for (const route of ['/apps/comm.html', '/apps/rtmail.html', '/apps/mall.html', '/apps/mijnmall.html', '/apps/commerce.html']) {
  test(route + ' gebruikt één DS en Edge in drie modi op mobiel, tablet en desktop', { skip }, async () => {
    const page = await browser.newPage({ serviceWorkers: 'block', reducedMotion: 'reduce' });
    const errors = letOpFouten(page, []);
    const login = await (await fetch(srv.base + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tier: 'rtg', pasApp: 'rtg' }) })).json();
    assert.ok(login.token);
    await page.addInitScript(tok => { localStorage.setItem('rtg_member_token', tok); localStorage.setItem('rtg_lang','nl'); localStorage.setItem('rtg_cookieinfo_v1','1'); }, login.token);
    await page.goto(srv.base + route);
    await page.waitForFunction(() => window.RTGDs?.edge && document.querySelector('.ds-edge__balk button'));
    for (const width of [390, 820, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const kleuren = new Set();
      for (const theme of ['licht', 'donker', 'bordeaux']) {
        await page.evaluate(t => RTGDs.weergave.zet(t), theme);
        assert.equal(await page.locator('html').getAttribute('data-ds-weergave'), theme === 'bordeaux' ? 'rtg' : theme);
        kleuren.add(await page.evaluate(() => getComputedStyle(document.body).backgroundColor));
        const overflow = await page.evaluate(() => [...document.querySelectorAll('body *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1 && getComputedStyle(e).position !== 'fixed').slice(0,8).map(e => e.className));
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), route + ' ' + width + ' ' + theme + JSON.stringify(overflow));
      }
      assert.equal(kleuren.size, 3, 'de drie modi veranderen de werkelijke schermkleur');
      if (process.env.RTG_DS_SCREENSHOTS) { fs.mkdirSync('.review/appkamers', { recursive: true }); await page.screenshot({ path: '.review/appkamers/' + route.split('/').pop() + '-' + width + '.png', fullPage: true }); }
    }
    await page.evaluate(() => document.documentElement.dir = 'rtl');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'RTL past');
    const sheets = await bladen(page);
    assert.ok(sheets.includes('/ds/rtg-ds.css'));
    assert.deepEqual(sheets.filter(s => !/^\/(ds|fonts)\//.test(s)), [], 'geen oude stijlbladen, ook niet in een bundel of import');
    assert.equal(await page.locator('.ds-edge').count(), 1);
    assert.equal(await page.locator('.rtg-adaptive-edge').count(), 0);
    assert.deepEqual(errors, [], 'geen browserfouten');
    await page.close();
  });
}

test('Edge opent echte mailconcepten; bewaren en heropenen verstuurt niets', { skip }, async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  const login = await (await fetch(srv.base + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tier: 'rtg', pasApp: 'rtg' }) })).json();
  await page.addInitScript(tok => { localStorage.setItem('rtg_member_token', tok); localStorage.setItem('rtg_cookieinfo_v1','1'); }, login.token);
  let deliveries = 0; page.on('request', r => { if (r.url().endsWith('/concept/verstuur')) deliveries++; });
  await page.goto(srv.base + '/apps/rtmail.html');
  const { edgeBediening } = require('./helper');
  await edgeBediening(page, 'Nieuw bericht');
  await page.locator('[name="naar"]').fill('voorbeeld@rtgpass.rtg');
  await page.locator('[name="onderwerp"]').fill('Bewaar mijn eigen woorden');
  await page.locator('[name="tekst"]').fill('Dit is een concept, geen verzonden bericht.');
  await page.locator('[data-mail-save]').click();
  await page.waitForFunction(() => document.querySelector('.rtm-compose-status').textContent === 'Uw concept is bewaard.');
  await page.reload();
  await edgeBediening(page, 'Concepten');
  await page.locator('.rtm-draft-list button').filter({ hasText: 'Bewaar mijn eigen woorden' }).click();
  assert.equal(await page.locator('[name="tekst"]').inputValue(), 'Dit is een concept, geen verzonden bericht.');
  assert.equal(deliveries, 0);
  assert.equal(await page.locator('#main').isVisible(), false, 'geen dubbel postvak achter de editor');
  await page.close();
});

test('Mall selecteert en vergelijkt werkelijk aanbod, en houdt de volledige catalogus bereikbaar', { skip }, async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  const login = await (await fetch(srv.base + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tier: 'rtg', pasApp: 'rtg' }) })).json();
  await page.addInitScript(tok => { localStorage.setItem('rtg_member_token', tok); localStorage.setItem('rtg_cookieinfo_v1','1'); }, login.token);
  await page.goto(srv.base + '/apps/mall.html');
  await page.waitForSelector('#mallLiving[aria-busy="false"]');
  await page.locator('[data-department="software"]').click();
  assert.ok(await page.locator('.mall-product').count() >= 2);
  const names = [];
  for (let i = 0; i < 2; i++) {
    await page.locator('.mall-product').nth(i).click();
    names.push(await page.locator('#mallStageTitle').innerText());
    await page.locator('#mallCompare').click();
  }
  assert.equal(await page.locator('#mallComparePanel').isVisible(), true);
  assert.deepEqual(await page.locator('.mall-compare-card h3').allTextContents(), names);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#mallComparePanel').isVisible(), false);
  await page.locator('#mallCompleteTrigger').click();
  assert.equal(await page.locator('.vind').isVisible(), true);
  await page.locator('#zoek').fill('agenda');
  await page.locator('#zoekKnop').click();
  await page.waitForSelector('#trefWrap:not([hidden])');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await page.close();
});

test('Mijn Mall bewaart een echte lijst via Edge en beperkt acties tot het actieve tabblad', { skip }, async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  const errors = letOpFouten(page, []);
  const login = await (await fetch(srv.base + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tier: 'rtg', pasApp: 'rtg' }) })).json();
  await page.addInitScript(tok => { localStorage.setItem('rtg_member_token', tok); localStorage.setItem('rtg_cookieinfo_v1','1'); }, login.token);
  await page.goto(srv.base + '/apps/mijnmall.html#bewaard');
  await page.locator('#nieuwNaam').fill('Mijn rustige reis');
  const { edgeActies } = require('./helper');
  await page.waitForSelector('.ds-edge__balk', {state:'attached'});
  if (await page.locator('.ds-edge__ontvouw').isVisible()) await page.locator('.ds-edge__ontvouw').click();
  await edgeActies(page);
  const saved = page.waitForResponse(r => r.url().endsWith('/api/mall/lijst/nieuw'));
  await page.locator('#dsEdgeBlad').getByRole('button', {name:'Nieuwe lijst',exact:true}).click();
  assert.equal((await saved).status(), 200);
  await page.reload();
  await page.locator('#lijsten h3').filter({ hasText: 'Mijn rustige reis' }).waitFor();
  await page.locator('.shop-nav [data-shop="meer"]').click();
  if (await page.locator('.ds-edge__ontvouw').isVisible()) await page.locator('.ds-edge__ontvouw').click();
  await edgeActies(page);
  assert.equal(await page.locator('#dsEdgeBlad').getByRole('button', { name: 'Nieuwe lijst', exact: true }).count(), 0);
  assert.equal(await page.locator('#dsEdgeBlad').getByRole('button', { name: 'Vraag plaatsen', exact: true }).count(), 1);
  assert.deepEqual(errors, [], 'geen browserfouten tijdens bewaren en tabwissel');
  await page.close();
});
