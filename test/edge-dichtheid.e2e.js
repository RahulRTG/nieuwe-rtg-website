'use strict';
const { edgeKeuze, openEdgeMenu } = require('./edge-weergave-helper');
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper');
const pw = laadPlaywright(), skip = geenBrowser(pw); let srv, browser;
test.before(async () => { if (skip) return; srv = await startServer({ env: { RTG_AI_UIT: '1' } }); browser = await pw.chromium.launch(browserOpties(pw)); });
test.after(async () => { if (browser) await browser.close(); if (srv) await stop(srv.child); });
for (const width of [1440, 390]) test('modulaire widgets: dichtheid, groot vlak, invoer en voorkeur op ' + width, { skip }, async () => {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce', timezoneId: 'Europe/Amsterdam' });
  const post = async (path, body, token) => {
    const response = await fetch(srv.base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) });
    const value = await response.json(); assert.ok(response.ok, path); return value;
  };
  const stamp = Date.now(), account = await post('/api/auth/register', { name: 'Widgetproef', email: 'widgets' + stamp + '@e.test', phone: '06' + String(stamp).slice(-8), password: 'geheim123', geboortedatum: '1986-04-04', tier: 'rtg' });
  await post('/api/agenda/bewaar', { titel: 'Gezamenlijke ontwerpbespreking', datum: new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Amsterdam' }), tijd: '15:30', locatie: 'Atelierproef' }, account.token);
  await post('/api/notities/bewaar', { soort: 'lijst', titel: 'Ontwerpreview', items: [{ t: 'Compacte widgets en leesbaarheid controleren', af: false }] }, account.token);
  await ctx.addInitScript(token => { localStorage.setItem('rtg_member_token', token); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, account.token);
  const page = await ctx.newPage(), errors = letOpFouten(page, []); page.setDefaultTimeout(15000);
  try {
    await page.goto(srv.base + '/apps/reizen.html');
    await page.getByRole('button', { name: 'Open Edge', exact: true }).click();
    await edgeKeuze(page, 'Edge stand', 'werkruimte');
    await page.locator('.ds-edgewerk__widget').first().waitFor({ state: 'attached' });
    if (width < 1024) await page.getByRole('button', { name: 'Toon Rahul & contacten', exact: true }).click();
    const vraag = page.locator('.ds-edgewerk__invoer textarea');
    await vraag.fill('Dit concept blijft bij mij');
    if (width < 1024) await page.getByRole('button', { name: 'Toon Widgets', exact: true }).click();
    await page.evaluate(async () => { const image = new Image(); image.src = '/images/brand/rtg-painted-horizon.webp'; await image.decode(); });
    await page.waitForFunction(() => [...document.querySelectorAll('.ds-edgewerk__widget .wd-widget-content')].every(e => e.dataset.state && e.dataset.state !== 'loading'));
    const columns = [], agendaHeights = [];
    for (const dichtheid of ['ruim', 'gebalanceerd', 'compact']) {
      await edgeKeuze(page, 'Informatiedichtheid', dichtheid);
      assert.equal(await vraag.inputValue(), 'Dit concept blijft bij mij');
      const state = await page.evaluate(() => {
        const root = document.querySelector('.ds-edgewerk'), widgets = [...root.querySelectorAll('.ds-edgewerk__widget')], style = getComputedStyle(root.querySelector('.ds-edgewerk__rooster'));
        return { agendaHeight: root.querySelector('[data-widget="agenda"]').getBoundingClientRect().height, headerHeight: root.querySelector('.ds-edgewerk__kop').getBoundingClientRect().height, columns: style.gridTemplateColumns.split(' ').length, overflow: document.documentElement.scrollWidth > innerWidth, fits: widgets.every(e => e.scrollWidth <= e.clientWidth + 1), controls: [...root.querySelectorAll('.ds-edgewerk__widgettools summary')].every(e => e.getBoundingClientRect().width >= 44 && e.getBoundingClientRect().height >= 44), artSize: getComputedStyle(root.querySelector('.ds-edgewereld__kunst')).backgroundSize, timeHeight: root.querySelector('.wd-date-tile b').getBoundingClientRect().height };
      });
      columns.push(state.columns); agendaHeights.push(state.agendaHeight); if (width < 1024) assert.ok(state.headerHeight < 75, JSON.stringify(state)); assert.ok(!state.overflow && state.fits, JSON.stringify(state)); assert.ok(state.controls, 'bediening blijft minstens 44px'); assert.equal(state.artSize, 'contain'); assert.ok(state.timeHeight < 50, 'tijdstip blijft op één regel');
      for (const theme of ['licht', 'donker', 'bordeaux']) {
        await edgeKeuze(page, 'Kleurthema', theme);
        fs.mkdirSync('../design-review/modulair', { recursive: true });
        await page.screenshot({ path: '../design-review/modulair/' + theme + '-' + dichtheid + '-' + width + '.png' });
      }
    }
    if (width >= 1024) { assert.ok(columns[1] > columns[0], columns.join(',')); assert.equal(columns[2], 2, 'compact behoudt twee comfortabele kolommen'); }
    else { assert.deepEqual(columns, [1, 1, 1]); assert.ok(agendaHeights[2] < agendaHeights[0] * .85, agendaHeights.join(',')); assert.ok(agendaHeights[2] < 280, agendaHeights.join(',')); }
    assert.equal(await page.locator('.ds-edgewerk__bewaar').count(), 1);
    if (width >= 1024) {
      await page.setViewportSize({ width: 1600, height: 1000 });
      await vraag.fill(''); await page.getByRole('heading', { name: 'Vandaag', exact: true }).click();
      await page.screenshot({ path: '../design-review/modulair/atelier-verfijnd-1600.png' });
      await page.setViewportSize({ width, height: 900 });
    }
    if (width < 1024) await page.getByRole('button', { name: 'Toon Rahul & contacten', exact: true }).click();
    await page.getByRole('button', { name: 'Kies context', exact: true }).click();
    assert.equal(await page.locator('.ds-edgewereld__context').getAttribute('open'), '');
    await page.locator('.ds-edgewereld__context summary').click();
    await page.getByRole('button', { name: 'Later', exact: true }).click();
    assert.ok(await vraag.evaluate(e => e === document.activeElement));
    if (width < 1024) await page.getByRole('button', { name: 'Toon Widgets', exact: true }).click();
    await openEdgeMenu(page);
    assert.ok(await page.locator('.ds-edgewerk__instellingen').evaluate(e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; }));
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.ds-edge').getAttribute('data-ds-edge-stand'), 'werkruimte');
    assert.ok(await page.getByLabel('Edge menu', { exact: true }).evaluate(e => e === document.activeElement));
    await openEdgeMenu(page);
    await page.getByRole('button', { name: 'Meer mogelijkheden', exact: true }).click();
    await page.locator('.ds-edge__blad').waitFor({ state: 'visible' });
    await page.keyboard.press('Escape');
    assert.ok(await page.getByLabel('Edge menu', { exact: true }).evaluate(e => e === document.activeElement));
    if (width < 1024) {
      assert.equal(await page.locator('.ds-edgewerk__mobiel button svg').count(), 3);
      await page.setViewportSize({ width, height: 550 });
      assert.ok(await page.locator('.ds-edgewerk__mobiel').evaluate(e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }));
      await page.setViewportSize({ width, height: 900 });
    }
    const groot = page.getByRole('button', { name: 'Vergroot widget Agenda', exact: true });
    await page.getByLabel('Opties voor Agenda', { exact: true }).click(); await page.keyboard.press('Escape'); assert.equal(await page.locator('.ds-edge').getAttribute('data-ds-edge-stand'), 'werkruimte'); await page.getByLabel('Opties voor Agenda', { exact: true }).click(); await groot.click(); assert.equal(await groot.getAttribute('aria-pressed'), 'true');
    const note = page.getByRole('button', { name: 'Vergroot widget Notities & Taken', exact: true });
    await page.getByLabel('Opties voor Notities & Taken', { exact: true }).click(); await note.click(); assert.equal(await groot.getAttribute('aria-pressed'), 'false'); assert.equal(await note.getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('.ds-edgewerk__widget[data-groot]').count(), 1);
    await page.getByRole('button', { name: 'Wijzig widgets' }).click();
    const keuze = page.locator('.ds-edgewerk__kiezer').getByRole('checkbox', { name: 'Bestanden', exact: true });
    await keuze.uncheck(); assert.equal(await page.locator('.ds-edgewerk__widget').count(), 3); await keuze.check();
    await page.getByRole('button', { name: 'Wijzig widgets' }).click();
    await page.evaluate(() => document.documentElement.dir = 'rtl');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.reload();
    await page.getByRole('button', { name: 'Open Edge', exact: true }).click();
    assert.equal(await page.getByLabel('Informatiedichtheid', { exact: true }).inputValue(), 'compact');
    assert.equal(await page.getByLabel('Kleurthema', { exact: true }).inputValue(), 'bordeaux');
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); }
});
