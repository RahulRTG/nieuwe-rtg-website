'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const pw = laadPlaywright(), skip = geenBrowser(pw); let srv, browser;
test.before(async () => { if (skip) return; srv = await startServer({ env: { RTG_AI_UIT: '1' } }); browser = await pw.chromium.launch(browserOpties(pw)); });
test.after(async () => { if (browser) await browser.close(); if (srv) await stop(srv.child); });
for (const width of [1600, 390]) test('vier Edge standen, uitgesteld geladen werelden en context op ' + width, { skip }, async () => {
  const ctx = await browser.newContext({ viewport: { width, height: 1000 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  await ctx.addInitScript(() => { localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); });
  const page = await ctx.newPage();
  try {
    await page.goto(srv.base + '/apps/reizen.html');
    const edge = page.locator('.ds-edge'), mode = page.getByLabel('Edge stand', { exact: true });
    await page.getByRole('button', { name: 'Open Edge', exact: true }).click();
    assert.equal(await edge.getAttribute('data-ds-edge-stand'), 'balk');
    await page.getByRole('textbox', { name: 'Vraag Rahul', exact: true }).fill('Mijn onopgeslagen vraag');
    assert.equal(await page.locator('.ds-edgewerk__widgets').isVisible(), false);
    await mode.selectOption('werkruimte');
    await page.waitForFunction(() => document.querySelectorAll('.ds-edgewereld__app').length === 4);
    assert.equal(await page.locator('.ds-edgewereld__paneel').count(), 4);
    assert.equal(await page.locator('.ds-edgewereld iframe').count(), 0, 'geen ongetoetste achtergrondprocessen');
    assert.equal(await page.locator('.ds-edge__ontvouw').isVisible(), false);
    assert.equal(await page.locator('.ds-edgewerk__gesprek').count(), 1);
    await page.locator('.ds-edgewereld__app').first().evaluate(f => f.dataset.testIdentity = 'retained');
    assert.equal(await page.evaluate(() => RTGDs.edgeGekozenContext().selectie), '');
    if (width === 390) await page.getByRole('button', { name: 'Toon Rahul & contacten', exact: true }).click();
    await page.locator('.ds-edgewereld__context summary').click();
    await page.locator('.ds-edgewereld__context input').nth(1).check();
    const context = await page.evaluate(() => RTGDs.edgeGekozenContext());
    assert.match(context.selectie, /TravelOS/); assert.doesNotMatch(context.selectie, /LivingOS|WorkOS|FoundationOS/); assert.deepEqual(context.verwijzingen, []);
    if (width === 390) await page.getByRole('button', { name: 'Toon Werelden', exact: true }).click();
    await page.getByLabel('Focus op wereld').selectOption('travel');
    assert.equal(await page.locator('.ds-edgewereld__paneel:visible').count(), 1);
    if (width === 1600) await page.getByRole('button', { name: 'Toon werkblad' }).click();
    await mode.selectOption('paneel'); await mode.selectOption('balk');
    await page.getByRole('button', { name: 'Klap de Edge in' }).click();
    assert.equal(await edge.getAttribute('data-ds-edge-stand'), 'gesloten');
    await page.getByRole('button', { name: 'Open Edge', exact: true }).click(); await mode.selectOption('werkruimte');
    assert.equal(await page.locator('.ds-edgewereld__app').first().getAttribute('data-test-identity'), 'retained');
    assert.equal(await page.locator('.ds-edgewerk__invoer textarea').inputValue(), 'Mijn onopgeslagen vraag');
    assert.ok(await edge.evaluate(e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight + 1; }));
    if (width === 390) { await page.evaluate(() => document.documentElement.dir = 'rtl'); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await page.evaluate(() => document.documentElement.dir = 'ltr'); }
    fs.mkdirSync('../design-review/gebouwd', { recursive: true });
    await page.screenshot({ path: '../design-review/gebouwd/edge-vier-werelden-' + width + '.png' });
  } finally { await ctx.close(); }
});
test('accountindeling bewaart namen en groepen zonder oude werkruimte te overschrijven', { skip }, async () => {
  async function post(url, body, token) { const r = await fetch(srv.base + url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) }); return { status: r.status, data: await r.json() }; }
  const stamp = Date.now();
  const reg = await post('/api/auth/register', { name: 'Edge indeling', email: 'indeling' + stamp + '@e.test', phone: '06' + String(stamp).slice(-8), password: 'geheim123', geboortedatum: '1986-04-04', tier: 'rtg' });
  const token = reg.data.token; assert.ok(token);
  await post('/api/ik/workspace/zet', { scope: 'living', workspace: { order: ['agenda'], active: 'agenda' } }, token);
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, serviceWorkers: 'block' });
  await ctx.addInitScript(t => { localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, token);
  const page = await ctx.newPage();
  try {
    await page.goto(srv.base + '/apps/agenda.html');
    await page.getByRole('button', { name: 'Open Edge', exact: true }).click();
    await page.getByLabel('Edge stand', { exact: true }).selectOption('werkruimte');
    await page.getByLabel('Focus op wereld').selectOption('living');
    const living = page.locator('.ds-edgewereld__paneel[data-world="living"]');
    await living.getByRole('button', { name: 'Pas navigatie aan in living' }).click();
    await living.locator('.ds-edgewereld__editrij input:not([type="checkbox"])').nth(0).fill('Mijn dag');
    await living.locator('.ds-edgewereld__editrij input:not([type="checkbox"])').nth(1).fill('Persoonlijk');
    await living.getByRole('button', { name: 'Bewaar navigatie in living' }).click();
    await living.getByText('Indeling opgeslagen.', { exact: true }).waitFor();
    const saved = (await post('/api/ik/workspace', { scope: 'edge-living' }, token)).data.workspace;
    assert.equal(saved.labels[saved.order[0]], 'Mijn dag'); assert.equal(saved.groups[saved.order[0]], 'Persoonlijk');
    assert.deepEqual((await post('/api/ik/workspace', { scope: 'living' }, token)).data.workspace.order, ['agenda']);
    await page.reload(); await page.getByRole('button', { name: 'Open Edge', exact: true }).click(); await page.getByLabel('Edge stand', { exact: true }).selectOption('werkruimte');
    await page.getByLabel('Focus op wereld').selectOption('living');
    await living.getByRole('button', { name: 'Mijn dag', exact: true }).waitFor();
    await page.evaluate(() => { localStorage.removeItem('rtg_member_token'); window.dispatchEvent(new Event('focus')); });
    await page.getByRole('button', { name: 'Open Edge', exact: true }).waitFor();
    assert.equal(await page.locator('.ds-edgewereld__app').count(), 0);
    assert.equal(await page.evaluate(() => RTGDs.edgeGekozenContext().selectie), '');
    const guest = await post('/api/ik/workspace', { scope: 'edge-living' }); assert.equal(guest.status, 401);
  } finally { await ctx.close(); }
});
test('beheerste owner pauzeert werkelijk en behoudt invoer zonder buurvlak te starten', { skip }, async () => {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); });
  const page = await ctx.newPage();
  try {
    await page.goto(srv.base + '/apps/reizen.html'); await page.getByRole('button', { name: 'Open Edge', exact: true }).click();
    // Gecontroleerde owner: meet echte browsertimers, geen claim over productieapps.
    await page.evaluate(() => {
      window.edgeProbe = { ticks: 0, mounts: 0, disposals: 0 };
      RTGDs.edgeAansluitingen = { agenda: { version: 1, create: async surface => {
        edgeProbe.mounts++; const input = document.createElement('input'); input.setAttribute('aria-label', 'Owner concept'); surface.appendChild(input);
        let timer; return {
          resume: async () => { clearInterval(timer); timer = setInterval(() => edgeProbe.ticks++, 20); return { ok: true }; },
          suspend: async () => { clearInterval(timer); return { ok: true }; },
          checkpoint: async () => ({ saved: false }),
          dispose: async () => { clearInterval(timer); surface.textContent = ''; edgeProbe.disposals++; return { ok: true }; }
        };
      } } };
    });
    await page.getByLabel('Edge stand', { exact: true }).selectOption('werkruimte');
    await page.getByLabel('Focus op wereld').selectOption('living');
    const living = page.locator('.ds-edgewereld__paneel[data-world="living"]');
    await living.getByRole('button', { name: 'Werk in Agenda', exact: true }).click();
    await page.getByLabel('Owner concept').fill('Bewaar mijn werk');
    await page.waitForFunction(() => edgeProbe.ticks > 2);
    await page.getByRole('button', { name: 'Klap de Edge in' }).click();
    const before = await page.evaluate(() => edgeProbe.ticks);
    await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 160)));
    assert.equal(await page.evaluate(() => edgeProbe.ticks), before, 'ingeklapt draait geen timer door');
    await page.getByRole('button', { name: 'Open Edge', exact: true }).click(); await page.getByLabel('Edge stand', { exact: true }).selectOption('werkruimte');
    await living.getByRole('button', { name: 'Werk in Agenda', exact: true }).click();
    assert.equal(await page.getByLabel('Owner concept').inputValue(), 'Bewaar mijn werk');
    assert.equal(await page.evaluate(() => edgeProbe.mounts), 1);
    await page.getByLabel('Focus op wereld').selectOption('travel');
    const paused = await page.evaluate(() => edgeProbe.ticks);
    await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 160)));
    assert.equal(await page.evaluate(() => edgeProbe.ticks), paused);
    await page.evaluate(() => { localStorage.setItem('rtg_member_token', 'andere-testsessie'); window.dispatchEvent(new Event('focus')); });
    await page.waitForFunction(() => edgeProbe.disposals === 1);
    assert.equal(await page.getByLabel('Owner concept').count(), 0);
  } finally { await ctx.close(); }
});

for (const allesVerborgen of [false, true]) test('bewaarde navigatie herstelt de zichtbare keuze; alles verborgen: ' + allesVerborgen, { skip }, async () => {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); });
  const page = await ctx.newPage();
  try {
    await page.goto(srv.base + '/apps/reizen.html'); await page.getByRole('button', { name: 'Open Edge', exact: true }).click();
    // Alleen de accountvoorkeur is gecontroleerd; catalogus en navigatie zijn echt.
    await page.evaluate(allesVerborgen => {
      const original = RTGDs.edgeVoorkeur;
      RTGDs.edgeVoorkeur = scope => scope === 'edge-living' ? {
        actueel: () => true,
        lees: async () => ({ updatedAt: '2026-12-30', order: ['agenda', 'notities'], hidden: allesVerborgen ? ['agenda', 'notities'] : ['agenda'], active: allesVerborgen ? null : 'notities', labels: {}, groups: {} })
      } : original(scope);
    }, allesVerborgen);
    await page.getByLabel('Edge stand', { exact: true }).selectOption('werkruimte');
    await page.getByLabel('Focus op wereld').selectOption('living');
    const living = page.locator('.ds-edgewereld__paneel[data-world="living"]');
    if (allesVerborgen) {
      await living.getByText('Voeg onderdelen toe via Pas aan.', { exact: true }).waitFor();
      assert.equal(await living.locator('.ds-edgewereld__app:visible').count(), 0);
      assert.equal(await living.locator('iframe').count(), 0);
      return;
    }
    await living.locator('.ds-edgewereld__links [data-app="notities"]').waitFor();
    assert.equal(await living.locator('.ds-edgewereld__links [data-app="notities"]').getAttribute('aria-current'), 'page');
    assert.equal(await living.getByRole('button', { name: 'Werk in Notities & Taken', exact: true }).isVisible(), true);
    assert.equal(await living.locator('iframe').count(), 0);
  } finally { await ctx.close(); }
});

test('een late accountindeling overschrijft geen nieuwe navigatiekeuze', { skip }, async () => {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); });
  const page = await ctx.newPage();
  try {
    await page.goto(srv.base + '/apps/reizen.html'); await page.getByRole('button', { name: 'Open Edge', exact: true }).click();
    await page.evaluate(() => {
      const original = RTGDs.edgeVoorkeur;
      RTGDs.edgeVoorkeur = scope => scope === 'edge-living' ? {
        actueel: () => true, lees: () => new Promise(resolve => { window.edgePrefResolve = resolve; })
      } : original(scope);
    });
    await page.getByLabel('Edge stand', { exact: true }).selectOption('werkruimte');
    await page.getByLabel('Focus op wereld').selectOption('living');
    const living = page.locator('.ds-edgewereld__paneel[data-world="living"]');
    await living.locator('.ds-edgewereld__links [data-app="notities"]').click();
    await page.evaluate(async () => {
      edgePrefResolve({ updatedAt: '2026-12-30', order: ['agenda'], hidden: [], active: 'agenda', labels: {}, groups: {} });
      await Promise.resolve();
    });
    assert.equal(await living.locator('.ds-edgewereld__links [data-app="notities"]').getAttribute('aria-current'), 'page');
    assert.equal(await living.getByRole('button', { name: 'Werk in Notities & Taken', exact: true }).isVisible(), true);
  } finally { await ctx.close(); }
});
