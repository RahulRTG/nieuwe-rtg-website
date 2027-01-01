'use strict';
const { edgeKeuze, openEdgeMenu } = require('./edge-weergave-helper');
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const pw = laadPlaywright(), skip = geenBrowser(pw); let srv, browser;
test.before(async () => { if (skip) return; srv = await startServer({ env: { RTG_AI_UIT: '1', RTG_DEMO: '1' } }); browser = await pw.chromium.launch(browserOpties(pw)); });
test.after(async () => { if (browser) await browser.close(); if (srv) await stop(srv.child); });
for (const width of [390, 1440]) test('communicatie behoudt concepten en opent alleen gekozen eigenaren op ' + width, { skip }, async () => {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block' });
  const stamp = Date.now();
  const reg = await fetch(srv.base + '/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Communicatie proef', email: 'comm' + stamp + '@e.test', phone: '06' + String(stamp).slice(-8), password: 'geheim123', geboortedatum: '1986-04-04', tier: 'rtg' }) }).then(r => r.json());
  assert.ok(reg.token);
  await ctx.addInitScript(token => { localStorage.setItem('rtg_member_token', token); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, reg.token);
  const page = await ctx.newPage(), forbidden = [];
  page.on('request', r => { if (/\/api\/(?:fluister|supplier\/ai|pay\/(?:stuur|oplaad|verzoek(?:\/|$)|tik(?:\/|$))|comm\/(?:stuur|begin))/.test(r.url())) forbidden.push(r.url()); });
  try {
    await page.goto(srv.base + '/apps/agenda.html');
    await page.getByRole('button', { name: 'Open Edge', exact: true }).click();
    await edgeKeuze(page, 'Edge stand', 'werkruimte');
    if (width < 1024) await page.getByRole('button', { name: 'Toon Rahul & contacten', exact: true }).click();
    const host = page.locator('.ds-edgewerk__gesprek'), keuze = page.locator('#dsEdgeOntvanger');
    const vraag = page.getByRole('textbox', { name: 'Vraag Rahul', exact: true });
    await vraag.fill('Mijn eigen vraag');
    assert.equal(await host.locator('iframe').count(), 0, 'geen vooraf geladen diensten');
    await host.getByRole('button', { name: 'Berichten', exact: true }).click();
    const comm = page.frameLocator('iframe[data-communicatie="contacten"]');
    await comm.locator('#zoek').fill('Mijn zoekopdracht');
    await host.getByRole('button', { name: 'Meer', exact: true }).click();
    await host.getByRole('button', { name: 'Videogesprek', exact: true }).click();
    const meet = page.frameLocator('iframe[data-communicatie="bellen"]');
    await meet.getByLabel('Kamercode', { exact: true }).fill('MEET.CONCEPT');
    await keuze.selectOption('betalen');
    await page.frameLocator('iframe[data-communicatie="betalen"]').locator('#vPay').waitFor();
    for (const [id, path] of [['groepen', '/apps/genootschap.html'], ['sociaal', '/apps/salon.html'], ['krant', '/apps/krant.html']]) {
      await keuze.selectOption(id);
      await page.frameLocator('iframe[data-communicatie="' + id + '"]').locator('body').waitFor();
      assert.equal(await host.locator('iframe[data-communicatie="' + id + '"]').getAttribute('src'), path + '?embed=1');
      assert.equal(await host.locator('iframe:visible').count(), 1);
    }
    await keuze.selectOption('contacten');
    assert.equal(await comm.locator('#zoek').inputValue(), 'Mijn zoekopdracht');
    assert.equal(await host.locator('.ds-edgewereld__context').isVisible(), false, 'privégesprekken staan los van Rahul-context');
    await keuze.selectOption('bellen');
    assert.equal(await meet.getByLabel('Kamercode', { exact: true }).inputValue(), 'MEET.CONCEPT');
    await keuze.selectOption('rahul'); assert.equal(await vraag.inputValue(), 'Mijn eigen vraag');
    await keuze.selectOption('contacten');
    const box = await host.locator('iframe:visible').boundingBox();
    assert.ok(box.width > 240 && box.height > 300 && box.y + box.height <= 900, 'bruikbaar communicatievlak');
    fs.mkdirSync('../design-review/gebouwd', { recursive: true });
    await page.screenshot({ path: '../design-review/gebouwd/edge-communicatie-' + width + '.png' });
    assert.deepEqual(forbidden, [], 'navigatie verstuurt geen bericht, betaling of AI-vraag');
    await page.evaluate(() => window.dispatchEvent(new Event('rtf-session-changed')));
    assert.equal(await host.locator('iframe').count(), 0, 'accountwisseling verwijdert alle privévlakken');
  } finally { await ctx.close(); }
});


test('berichten gebruikt de echte gesprekseigenaar en bewaart de composer naast andere diensten', { skip }, async () => {
  const api = async (path, body, token) => {
    const r = await fetch(srv.base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) });
    const data = await r.json(); assert.ok(r.ok, JSON.stringify(data)); return data;
  };
  const a = (await api('/api/login', { tier: 'rtg', pasApp: 'rtg' })).token;
  const b = (await api('/api/login', { tier: 'business', pasApp: 'business' })).token;
  await api('/api/member/connect', { key: 'business' }, a);
  await api('/api/member/connect/respond', { key: 'rtg', action: 'accept' }, b);
  const c = (await api('/api/login', { tier: 'lifestyle', pasApp: 'lifestyle' })).token;
  await api('/api/member/connect', { key: 'lifestyle' }, a);
  await api('/api/member/connect/respond', { key: 'rtg', action: 'accept' }, c);
  const g = (await api('/api/comm/begin', { met: 'business' }, a)).gesprek;
  await api('/api/comm/stuur', { id: g.id, tekst: 'Alleen lokale communicatieproef.' }, b);
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  await ctx.addInitScript(token => { localStorage.setItem('rtg_member_token', token); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, a);
  const page = await ctx.newPage();
  try {
    await page.goto(srv.base + '/apps/agenda.html');
    await page.getByRole('button', { name: 'Open Edge', exact: true }).click();
    await edgeKeuze(page, 'Edge stand', 'werkruimte');
    const keuze = page.locator('#dsEdgeOntvanger'); await keuze.selectOption('contacten');
    const frame = page.frameLocator('iframe[data-communicatie="contacten"]');
    await frame.locator('.gsp').filter({ hasText: 'Alleen lokale communicatieproef.' }).click();
    const composer = frame.getByRole('textbox', { name: 'Schrijf een bericht', exact: true });
    await composer.fill('Mijn nog niet verstuurde bericht');
    await frame.getByRole('button', { name: 'Videobellen', exact: true }).waitFor();
    await keuze.selectOption('betalen');
    await page.frameLocator('iframe[data-communicatie="betalen"]').locator('#vPay').waitFor();
    await keuze.selectOption('contacten');
    assert.equal(await composer.inputValue(), 'Mijn nog niet verstuurde bericht');
    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: width === 320 ? 568 : 900 });
      if (width < 1024) await page.getByRole('button', { name: 'Toon Rahul & contacten', exact: true }).click();
      const box = await composer.boundingBox();
      assert.ok(box.x >= 0 && box.x + box.width <= width && box.y + box.height <= (width === 320 ? 568 : 900), 'composer blijft bereikbaar op ' + width);
      await page.screenshot({ path: '../design-review/gebouwd/edge-gesprek-' + width + '.png' });
    }
    const sent = page.waitForResponse(r => r.url().endsWith('/api/comm/stuur'));
    await frame.getByRole('button', { name: 'Versturen', exact: true }).click();
    assert.equal((await sent).status(), 200);
    assert.equal(await composer.inputValue(), '');
    await frame.getByRole('button', { name: 'Terug naar de lijst', exact: true }).click();
    await frame.getByRole('button', { name: 'Nieuw gesprek', exact: true }).click();
    await frame.getByRole('button', { name: 'Nieuw groepsgesprek', exact: true }).click();
    await frame.getByLabel('Groepsnaam', { exact: true }).fill('Onze lokale proefgroep');
    const begin = frame.getByRole('button', { name: 'Groepsgesprek beginnen', exact: true });
    assert.equal(await begin.isDisabled(), true);
    await frame.locator('[data-groep-key="business"]').click();
    assert.equal(await begin.isDisabled(), true);
    await frame.locator('[data-groep-key="lifestyle"]').click();
    const gemaakt = page.waitForResponse(r => r.url().endsWith('/api/comm/begin'));
    await begin.click();
    const groep = await (await gemaakt).json();
    assert.equal(groep.gesprek.aantal, 3);
    await frame.locator('#draadTitel').filter({ hasText: 'Onze lokale proefgroep' }).waitFor();
    await composer.fill('Concept in onze groep');
    await keuze.selectOption('krant'); await keuze.selectOption('contacten');
    assert.equal(await composer.inputValue(), 'Concept in onze groep');
  } finally { await ctx.close(); }
});
