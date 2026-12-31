'use strict';
const { edgeUit } = require('./lib/edge-uit');
const { openActie } = require('./lib/persoonlijk-ds');
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stopHard, maakBetaaldRtgTestaccount, laadPlaywright, browserOpties, geenBrowser, letOpFouten, edgeActies } = require('./helper');
const pw = laadPlaywright(), skip = geenBrowser(pw);
const { haalSessies, opslagVoor } = require('../scripts/lib/proefsessies');
let srv, browser, member, other, composer, conversation, TMP;
async function post(path, body, token) {
  const r = await fetch(srv.base + path, { method: 'POST', headers: { 'Content-Type': 'application/json',
    ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
  const j = await r.json(); assert.equal(r.status, 200, path + ': ' + JSON.stringify(j)); return j;
}
async function pageFor(token = member.token) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
    reducedMotion: 'reduce', serviceWorkers: 'block' });
  await ctx.addInitScript(token => { localStorage.setItem('rtg_member_token', token);
    localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, token);
  const page = await ctx.newPage(); page.setDefaultTimeout(10000); return { ctx, page };
}
async function open(page, route) {
  await page.goto(srv.base + route, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.ds-edge__balk', { state: 'attached' });
}
async function actions(page) { await edgeActies(page); }
test.before(async () => {
  if (skip) return;
  TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-world-controls-'));
  srv = await startServer({ env: { RTG_DEMO: '0', RTG_AI_UIT: '1', SMTP_URL: '', RTG_DATA_DIR: TMP } });
  browser = await pw.chromium.launch(browserOpties(pw, { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] }));
  const stamp = Date.now();
  async function register(n) { return post('/api/auth/register', { name: 'Controls test ' + n, email: 'controls-' + stamp + '-' + n + '@e.test',
    phone: '06' + String(stamp + n).slice(-8), password: 'geheim123', geboortedatum: '1985-01-01', tier: 'rtg', pasApp: 'rtg' }); }
  member = await register(1); other = await register(2);
  const onboarding = await post('/api/onboarding/status', {}, member.token);
  await post('/api/onboarding/teken', { naam: 'Controls test 1', akkoord: true, contractVersion: onboarding.contract.versie }, member.token);
  assert.equal(member.state.user.tier, 'guest', 'camera en berichten blijven met een gratis account getest');
  assert.equal(other.state.user.tier, 'guest', 'de ontvanger van berichten blijft gratis');
  composer = await register(3);
  maakBetaaldRtgTestaccount(TMP, 'controls-' + stamp + '-3@e.test');
  const key = 'user-' + (await post('/api/auth/me', {}, member.token)).user.id;
  const otherKey = 'user-' + (await post('/api/auth/me', {}, other.token)).user.id;
  await post('/api/member/connect', { key: otherKey }, member.token);
  await post('/api/member/connect/respond', { key, action: 'accept' }, other.token);
  conversation = (await post('/api/comm/begin', { met: otherKey }, member.token)).gesprek.id;
});
test.after(async () => {
  if (browser) await browser.close();
  await stopHard(srv && srv.child);
  if (TMP) fs.rmSync(TMP, { recursive: true, force: true });
});

test('mobile camera controls remain reachable through the standard Edge', { skip }, async () => {
  const { ctx, page } = await pageFor();
  try {
    await open(page, '/apps/camera.html');
    await page.waitForFunction(() => !document.querySelector('#sluiter').disabled);
    assert.equal(await page.locator('#openKnop svg').isVisible(), true);
    assert.equal(await page.locator('#flitsKnop[hidden]').isVisible(), false);
    await actions(page);
    const swap = page.locator('#dsEdgeBlad').getByRole('button', { name: 'Camera wisselen', exact: true });
    assert.equal(await swap.count(), 1, 'the hidden overflow camera switch must remain in Edge actions');
    await swap.click();
    await page.waitForFunction(() => !document.querySelector('#sluiter').disabled);
    await page.locator('#sluiter').click();
    await page.waitForSelector('#duimpje:not([hidden])');
    assert.match(await page.locator('#duimBeeld').getAttribute('src'), /^blob:/);
  } finally { await ctx.close(); }
});

test('mobile Klankwerk can save a real composition from the Edge', { skip }, async () => {
  const { ctx, page } = await pageFor(composer.token);
  try {
    await open(page, '/apps/klankwerk.html'); await openActie(page, 'Nieuw stuk');
    await page.waitForSelector('#rack .kanaal');
    await page.locator('#tNaam').fill('Mobiele compositie');
    await page.locator('#tNaam').press('Tab');
    await actions(page);
    const save = page.locator('#dsEdgeBlad').getByRole('button', { name: 'Bewaren', exact: true });
    assert.equal(await save.count(), 1, 'the mobile save action must not disappear with the old menu');
    await save.click();
    await page.waitForFunction(() => /Bewaard/.test(document.querySelector('#melding').textContent));
    await page.reload();
    await page.getByText('Mobiele compositie', { exact: true }).waitFor();
  } finally { await ctx.close(); }
});

test('mobile messages send to the intended test recipient and retain the conversation after reload', { skip }, async () => {
  const { ctx, page } = await pageFor();
  try {
    await open(page, '/apps/comm.html?gesprek=' + encodeURIComponent(conversation));
    await page.locator('#veld').fill('Bericht via de mobiele bediening.');
    await page.locator('#stuur').click();
    await page.locator('#bubbels .bub').filter({ hasText: 'Bericht via de mobiele bediening.' }).waitFor();
    const read = await post('/api/comm/gesprek', { id: conversation }, other.token);
    assert.equal(read.gesprek.berichten.filter(b => b.tekst === 'Bericht via de mobiele bediening.').length, 1);
    await page.reload(); await page.locator('#veld').waitFor();
    await page.locator('#bubbels .bub').filter({ hasText: 'Bericht via de mobiele bediening.' }).waitFor();
    await actions(page);
    const control = page.locator('#dsEdgeBlad').getByRole('button',{name:'Wat is er afgesproken?',exact:true});
    await control.waitFor({state:'visible'});
    // Scrollen en de raaktoets in een stap, herhaald tot hij klopt: de balk mag zich
    // tussendoor herbouwen, maar de echte knop moet dan nog steeds zijn eigen bovenste element zijn.
    const reachable = await page.waitForFunction(() => {
      const e = [...document.querySelectorAll('#dsEdgeBlad button')]
        .find(b => b.textContent.trim() === 'Wat is er afgesproken?');
      if (!e) return false;
      e.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const r = e.getBoundingClientRect();
      const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return !!top && e.contains(top);
    }, null, { timeout: 5000 }).then(() => true, () => false);
    assert.equal(reachable, true, 'the single Edge keeps the original conversation action reachable');
    page.once('dialog',dialog=>dialog.dismiss());
    const requested = page.waitForRequest(r=>r.url().endsWith('/api/comm/ai'));
    await control.click();
    assert.deepEqual((await requested).postDataJSON(),{id:conversation,taak:'afspraken',wens:'',levenscontext:'prive'},
      'the visible action reaches the original handler for this conversation');
  } finally { await ctx.close(); }
});

test('switching worlds reaches their current homes through the visible Edge', { skip }, async () => {
  const { ctx, page } = await pageFor();
  const errors = []; letOpFouten(page, errors);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  try {
    await open(page, '/apps/kantoor.html');
    await edgeUit(page);
    await page.locator('.ds-edge__balk [data-ds-edge="home"]').click();
    await page.locator('.ds-edge--gast').waitFor({ state: 'attached' });
    for (const [name, route] of [['LivingOS', '/apps/rtg.html'], ['TravelOS', '/apps/reizen.html'],
      ['FoundationOS', '/apps/foundation/os-publiek.html'], ['WorkOS', '/apps/kantoor.html']]) {
      await edgeUit(page);
      await page.locator('.ds-edge--gast [data-ds-edge="werelden"]').click();
      await page.locator('#dsEdgeBlad').getByRole('button', { name, exact: true }).click();
      const frame = page.locator('.ds-command-main-selected iframe');
      await page.waitForFunction(route => {
        const f = document.querySelector('.ds-command-main-selected iframe');
        return f && new URL(f.src).pathname === route;
      }, route);
      await frame.contentFrame().locator('html[data-ds]').waitFor({ state: 'attached' });
      assert.equal(await page.locator('.ds-edge:visible, .rtg-adaptive-bar:visible').count(), 1,
        name + ': precies één zichtbare Edge blijft eigenaar van de wereldwissel');
    }
    assert.deepEqual(errors, [], 'world switches preserve working navigation without application errors');
  } finally { await ctx.close(); }
});

test('mobile office screens keep the standard Edge inside the physical viewport', { skip }, async () => {
  const staffMap = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-world-staff-controls-'));
  const staff = await startServer({ env: { RTG_MAGNAAT_TEST: '1', RTG_AI_UIT: '1', SMTP_URL: '', RTG_DATA_DIR: staffMap } });
  let ctx;
  try {
    const auth = await haalSessies(staff.base);
    assert.deepEqual(auth.overgeslagen, []);
    ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    await ctx.addInitScript(data => { for (const [k, v] of Object.entries(data)) localStorage.setItem(k, v); },
      { ...opslagVoor(auth.sessies), rtg_lang: 'nl' });
    /* routedossier staat op het Design System (TRAVELOS-MIGRATIE.md par. 1b):
       zijn Edge is .ds-edge__balk en zijn acties openen #dsEdgeBlad. De eis is
       dezelfde: de vaste Edge blijft binnen de telefoon en zijn acties openen. */
    for (const [route, ds] of [['/apps/kantoren.html', false], ['/apps/routedossier.html', true]]) {
      const page = await ctx.newPage();
      await page.goto(staff.base + route, { waitUntil: 'domcontentloaded' });
      if (ds) await page.waitForSelector('#lijst [data-pad]', { timeout: 30000 });
      else await page.waitForSelector('body[data-rtg-adaptive-ready="true"]');
      const edge = page.locator(ds ? '.ds-edge__balk [data-ds-edge="acties"]' : '.rtg-adaptive-bar [data-rtg-adaptive-action="context"]');
      if (ds) await edgeUit(page);
      const rect = await edge.boundingBox();
      assert.ok(rect && rect.y >= 0 && rect.y + rect.height <= 844 && rect.x + rect.width <= 390,
        route + ': content overflow must not push the fixed Edge outside the phone screen');
      await edge.click();
      assert.equal(await page.locator(ds ? '#dsEdgeBlad' : '.rtg-adaptive-controls').isVisible(), true);
      await page.close();
    }
  } finally { if (ctx) await ctx.close(); await stopHard(staff.child); fs.rmSync(staffMap, { recursive: true, force: true }); }
});
