'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper');
const pw = laadPlaywright(), skip = geenBrowser(pw); let srv, browser;
test.before(async () => { if (skip) return; srv = await startServer({ env: { RTG_AI_UIT: '1' } }); browser = await pw.chromium.launch(browserOpties(pw)); });
test.after(async () => { if (browser) await browser.close(); if (srv) await stop(srv.child); });
for (const width of [1440, 390]) test('modulaire widgets: dichtheid, groot vlak, invoer en voorkeur op ' + width, { skip }, async () => {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  const post = async (path, body, token) => {
    const response = await fetch(srv.base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) });
    const value = await response.json(); assert.ok(response.ok, path); return value;
  };
  const stamp = Date.now(), account = await post('/api/auth/register', { name: 'Widgetproef', email: 'widgets' + stamp + '@e.test', phone: '06' + String(stamp).slice(-8), password: 'geheim123', geboortedatum: '1986-04-04', tier: 'rtg' });
  await post('/api/agenda/bewaar', { titel: 'Gezamenlijke ontwerpbespreking', datum: new Date().toISOString().slice(0, 10), tijd: '15:30', locatie: 'Atelierproef' }, account.token);
  await post('/api/notities/bewaar', { soort: 'lijst', titel: 'Ontwerpreview', items: [{ t: 'Compacte widgets en leesbaarheid controleren', af: false }] }, account.token);
  await ctx.addInitScript(token => { localStorage.setItem('rtg_member_token', token); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, account.token);
  const page = await ctx.newPage(), errors = letOpFouten(page, []); page.setDefaultTimeout(15000);
  try {
    await page.goto(srv.base + '/apps/reizen.html');
    await page.getByRole('button', { name: 'Open Edge', exact: true }).click();
    await page.getByLabel('Edge stand', { exact: true }).selectOption('werkruimte');
    await page.locator('.ds-edgewerk__widget').first().waitFor({ state: 'attached' });
    if (width < 1024) await page.getByRole('button', { name: 'Toon Rahul & contacten', exact: true }).click();
    const vraag = page.locator('.ds-edgewerk__invoer textarea');
    await vraag.fill('Dit concept blijft bij mij');
    if (width < 1024) await page.getByRole('button', { name: 'Toon Widgets', exact: true }).click();
    await page.evaluate(async () => { const image = new Image(); image.src = '/images/brand/rtg-painted-horizon.webp'; await image.decode(); });
    await page.waitForFunction(() => [...document.querySelectorAll('.ds-edgewerk__widget .wd-widget-content')].every(e => e.dataset.state && e.dataset.state !== 'loading'));
    const columns = [];
    for (const dichtheid of ['ruim', 'gebalanceerd', 'compact']) {
      await page.getByLabel('Informatiedichtheid', { exact: true }).selectOption(dichtheid);
      assert.equal(await vraag.inputValue(), 'Dit concept blijft bij mij');
      const state = await page.evaluate(() => {
        const root = document.querySelector('.ds-edgewerk'), widgets = [...root.querySelectorAll('.ds-edgewerk__widget')], style = getComputedStyle(root.querySelector('.ds-edgewerk__rooster'));
        return { columns: style.gridTemplateColumns.split(' ').length, overflow: document.documentElement.scrollWidth > innerWidth, fits: widgets.every(e => e.scrollWidth <= e.clientWidth + 1), controls: [...root.querySelectorAll('.ds-edgewerk__widgettools button')].every(e => e.getBoundingClientRect().width >= 44 && e.getBoundingClientRect().height >= 44), artSize: getComputedStyle(root.querySelector('.ds-edgewereld__kunst')).backgroundSize, timeHeight: root.querySelector('.wd-date-tile b').getBoundingClientRect().height };
      });
      columns.push(state.columns); assert.ok(!state.overflow && state.fits, JSON.stringify(state)); assert.ok(state.controls, 'bediening blijft minstens 44px'); assert.equal(state.artSize, 'contain'); assert.ok(state.timeHeight < 45, 'tijdstip blijft op één regel');
      for (const theme of ['licht', 'donker', 'bordeaux']) {
        await page.getByLabel('Kleurthema', { exact: true }).selectOption(theme);
        fs.mkdirSync('../design-review/modulair', { recursive: true });
        await page.screenshot({ path: '../design-review/modulair/' + theme + '-' + dichtheid + '-' + width + '.png' });
      }
    }
    if (width >= 1024) { assert.ok(columns[1] > columns[0], columns.join(',')); assert.ok(columns[2] > columns[1], columns.join(',')); }
    else assert.deepEqual(columns, [1, 1, 1]);
    const groot = page.getByRole('button', { name: 'Vergroot widget Agenda', exact: true });
    await groot.click(); assert.equal(await groot.getAttribute('aria-pressed'), 'true');
    const note = page.getByRole('button', { name: 'Vergroot widget Notities & Taken', exact: true });
    await note.click(); assert.equal(await groot.getAttribute('aria-pressed'), 'false'); assert.equal(await note.getAttribute('aria-pressed'), 'true');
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
