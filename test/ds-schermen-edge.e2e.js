'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const pw = laadPlaywright(), skip = geenBrowser(pw);
let srv, browser;
test.before(async () => {
  if (skip) return;
  srv = await startServer({ env: { RTG_AI_UIT: '1', SMTP_URL: '' } });
  browser = await pw.chromium.launch(browserOpties(pw));
});
test.after(async () => { if (browser) await browser.close(); if (srv) await stop(srv.child); });

test('echte DS-apps behouden thema en toegankelijke Edge op drie schermbreedtes', { skip }, async () => {
  const page = await browser.newPage({ serviceWorkers: 'block', reducedMotion: 'reduce' });
  for (const width of [390, 820, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of ['/apps/agenda.html', '/apps/bestanden.html', '/apps/reizen.html']) {
      await page.goto(srv.base + route);
      await page.waitForFunction(() => window.RTGDs?.edge && document.querySelector('.ds-edge__balk button'));
      for (const theme of ['licht', 'donker', 'bordeaux']) {
        await page.evaluate(t => RTGDs.weergave.zet(t), theme);
        assert.equal(await page.locator('body').getAttribute('data-ds-weergave'), theme);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), route + ' ' + width + ' ' + theme);
        assert.equal(await page.locator('.ds-edge__balk [data-ds-edge="home"]').getAttribute('title'), 'Home');
        assert.equal(await page.locator('.ds-edge__balk [data-ds-edge="home"] span').evaluate(e => getComputedStyle(e).position), 'absolute');
      }
      await page.reload();
      await page.waitForFunction(() => document.body.dataset.dsWeergave === 'bordeaux');
    }
  }
  await page.close();
});

test('Edge begint gesloten en behoudt invoer en bediening bij scrollen', { skip }, async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 650 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  await page.goto(srv.base + '/apps/reizen.html');
  await page.waitForSelector('.ds-edge__balk', { state: 'attached' });
  // Een lange leesvloer controleert uitsluitend het scrollcontract; geen domeinfixtures.
  await page.evaluate(() => { const vloer = document.createElement('div'); vloer.style.height = '1800px'; document.body.append(vloer); window.scrollTo(0, 300); });
  await page.waitForSelector('.ds-edge[data-ds-ingeklapt]');
  const lips = page.getByRole('button', { name: 'Open Edge', exact: true });
  assert.equal(await page.locator('.ds-edge__balk').isVisible(), false);
  assert.equal(await lips.evaluate(e => getComputedStyle(e).opacity), '1');
  assert.equal(await lips.evaluate(e => getComputedStyle(e).borderTopWidth), '0px');
  await lips.click();
  assert.equal(await page.locator('.ds-edgewerk').isVisible(), true);
  assert.equal(await lips.isVisible(), false);
  await page.getByRole('textbox', { name: 'Vraag Rahul', exact: true }).fill('Mijn reis');
  await page.evaluate(() => window.scrollTo(0, 600));
  assert.equal(await page.getByRole('textbox', { name: 'Vraag Rahul', exact: true }).inputValue(), 'Mijn reis');
  assert.equal(await page.locator('.ds-edge').getAttribute('data-ds-ingeklapt'), null);
  await page.close();
});


test('ingeklapte Edge behoudt focus bij openen en sluiten van een nieuw actieblad', { skip }, async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 650 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  try {
    await page.goto(srv.base + '/apps/reizen.html');
    await page.waitForSelector('.ds-edge__balk', { state: 'attached' });
    await page.evaluate(() => {
      const vloer = document.createElement('div'); vloer.style.height = '1800px'; document.body.append(vloer);
      window.scrollTo(0, 300);
    });
    await page.waitForSelector('.ds-edge[data-ds-ingeklapt]');
    await page.evaluate(() => {
      const inhoud = document.createElement('div'), veld = document.createElement('input');
      veld.setAttribute('aria-label', 'Actie voorbereiden'); inhoud.append(veld);
      RTGDs.edge.delen.openBlad('Voorbereiding', document.querySelector('.ds-edge__ontvouw'), inhoud);
    });
    await page.waitForFunction(() => !document.querySelector('.ds-edge').hasAttribute('data-ds-ingeklapt'));
    const veld = page.getByRole('textbox', { name: 'Actie voorbereiden', exact: true });
    assert.equal(await veld.evaluate(e => e === document.activeElement), true, 'automatisch ontvouwen mag de focus van het blad niet afpakken');
    await page.keyboard.type('Mijn bestemming');
    assert.equal(await veld.inputValue(), 'Mijn bestemming');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#dsEdgeBlad').isVisible(), false);
    assert.equal(await page.evaluate(() => document.activeElement.matches('.ds-edge__ontvouw')), true, 'sluiten keert terug naar zichtbare bediening');
  } finally { await page.close(); }
});
