'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const {edgeUit}=require('./lib/edge-uit');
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
        assert.equal(await page.locator('html').getAttribute('data-ds-weergave'), theme==='bordeaux'?'rtg':theme);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), route + ' ' + width + ' ' + theme);
        assert.equal(await page.locator('.ds-edge__balk [data-ds-edge="home"]').getAttribute('title'), 'Home');
        assert.equal(await page.locator('.ds-edge__balk [data-ds-edge="home"] span').evaluate(e => getComputedStyle(e).position), 'absolute');
      }
      await page.reload();
      await page.waitForFunction(() => document.documentElement.dataset.dsWeergave === 'rtg');
    }
  }
  await page.close();
});

test('scroll laat alleen vrije lippen over; openen, invoer en moduswisseling behouden bediening', { skip }, async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 650 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  await page.goto(srv.base + '/apps/reizen.html');
  await edgeUit(page);
  // Een lange leesvloer controleert uitsluitend het scrollcontract; geen domeinfixtures.
  await page.evaluate(() => { const vloer = document.createElement('div'); vloer.style.height = '1800px'; document.body.append(vloer); });
  await page.locator('h1').first().click();
  await page.mouse.wheel(0,300);
  await page.waitForSelector('.ds-edge[data-ds-edge-stand="dicht"]');
  const lips = page.locator('.ds-edge__mond');
  assert.equal(await page.locator('.ds-edge__balk').isVisible(), false);
  assert.equal(await lips.isVisible(), true);
  assert.equal(await lips.evaluate(e => getComputedStyle(e).borderTopWidth), '0px');
  await lips.click();
  assert.equal(await page.locator('.ds-edge__balk').isVisible(), true);
  await page.evaluate(() => RTGDs.edge.modus('rahul'));
  await page.getByRole('textbox', { name: 'Vraag Rahul', exact: true }).fill('Mijn reis');
  await page.evaluate(() => window.scrollTo(0, 600));
  assert.equal(await page.getByRole('textbox', { name: 'Vraag Rahul', exact: true }).inputValue(), 'Mijn reis');
  assert.equal(await page.locator('.ds-edge__balk').isVisible(), true);
  await page.close();
});


test('ingeklapte Edge behoudt focus bij openen en sluiten van een nieuw actieblad', { skip }, async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 650 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  try {
    await page.goto(srv.base + '/apps/reizen.html');
    await edgeUit(page);
    await page.evaluate(() => {
      const vloer = document.createElement('div'); vloer.style.height = '1800px'; document.body.append(vloer);

    });
    await page.locator('h1').first().click();
  await page.mouse.wheel(0,300);
  await page.waitForSelector('.ds-edge[data-ds-edge-stand="dicht"]');
    await page.evaluate(() => {
      const inhoud = document.createElement('div'), veld = document.createElement('input');
      veld.setAttribute('aria-label', 'Actie voorbereiden'); inhoud.append(veld);
      RTGDs.edge.delen.openBlad('Voorbereiding', document.querySelector('.ds-edge__mond'), inhoud);
    });
    await page.locator('#dsEdgeBlad').waitFor({state:'visible'});
    const veld = page.getByRole('textbox', { name: 'Actie voorbereiden', exact: true });
    assert.equal(await veld.evaluate(e => e === document.activeElement), true, 'automatisch ontvouwen mag de focus van het blad niet afpakken');
    await page.keyboard.type('Mijn bestemming');
    assert.equal(await veld.inputValue(), 'Mijn bestemming');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#dsEdgeBlad').isVisible(), false);
    assert.equal(await page.evaluate(() => document.activeElement.closest('.ds-edge') !== null && document.activeElement.getClientRects().length > 0), true, 'sluiten keert terug naar zichtbare bediening');
  } finally { await page.close(); }
});
