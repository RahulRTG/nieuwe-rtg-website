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
const {openActie} = require('./lib/persoonlijk-ds');
const pw = laadPlaywright();
test('Wereld retains current context and reconciles privacy without repeating a write',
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
    await tab('ontdekTab');
    await page.locator('#zoekform').waitFor();

    let release, captured;
    const held = new Promise(resolve => { captured = resolve; });
    const gate = new Promise(resolve => { release = resolve; });
    await page.route('**/api/wereld/zoek', async route => {
      const response = await route.fetch();
      if (route.request().postDataJSON().q === 'oude zoekterm') { captured(); await gate; }
      await route.fulfill({ response });
    });
    await page.fill('#zoekq', 'oude zoekterm'); await page.click('#zoekform button'); await held;
    await page.fill('#zoekq', 'nieuwe zoekterm');
    const searchFinished = page.waitForResponse(r => r.url().endsWith('/api/wereld/zoek'));
    release();
    await (await searchFinished).finished();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await page.waitForFunction(() => !document.querySelector('#zoekuit').hasAttribute('aria-busy'));
    assert.equal(await page.locator('#zoekuit').innerText(), '', 'typing invalidates old results before a new search');
    await page.unroute('**/api/wereld/zoek');
    await page.click('#zoekform button');
    await page.waitForSelector('#zoekuit .leeg');
    assert.match(await page.locator('#zoekuit').innerText(), /Niemand gevonden/);

    let releaseProfile, capturedProfile;
    const profileHeld = new Promise(resolve => { capturedProfile = resolve; });
    const profileGate = new Promise(resolve => { releaseProfile = resolve; });
    await page.route('**/api/wereld/profiel', async route => {
      const response = await route.fetch(); capturedProfile(); await profileGate; await route.fulfill({ response });
    });
    await tab('profielTab'); await profileHeld;
    await tab('homeTab');
    const profileFinished = page.waitForResponse(r => r.url().endsWith('/api/wereld/profiel'));
    releaseProfile(); await (await profileFinished).finished();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await page.waitForFunction(() => document.querySelector('#feed').hidden === false);
    assert.equal(await page.locator('#profiel').isVisible(), false, 'late profile cannot navigate away from chosen feed');
    await page.unroute('**/api/wereld/profiel');
    await tab('profielTab');
    const select = page.getByLabel('Wie mag Over mij zien?', { exact: true });
    await select.waitFor();
    let writes = 0, releasePrivacy;
    const privacyHeld = new Promise(resolve => { releasePrivacy = resolve; });
    await page.route('**/api/wereld/profiel/zicht', async route => {
      writes++; const response = await route.fetch(); assert.equal(response.status(), 200);
      await privacyHeld;
      await route.abort('failed'); // Mutation committed, but browser never received its response.
    });
    await select.selectOption('alleenik');
    await select.selectOption('iedereen');
    releasePrivacy();
    await page.waitForFunction(() => document.querySelector('#fout').textContent.includes('opnieuw opgehaald'));
    assert.equal(await select.inputValue(), 'alleenik');
    assert.equal(await select.isEnabled(), true);
    assert.equal(writes, 1, 'reconciliation reads; it neither resends nor sends the queued choice');
    const actual = await post('/api/wereld/profiel', {}, member.token);
    assert.equal(actual.lagen.flatMap(l => l.velden).find(v => v.pad === 'persoonlijk.over').zicht, 'alleenik');

    await page.unroute('**/api/wereld/profiel/zicht');
    await page.route('**/api/wereld/profiel/zicht', route => {
      writes++; return route.fulfill({ status: 503, json: { error: 'Tijdelijk onbereikbaar' } });
    });
    await select.selectOption('iedereen');
    await page.waitForFunction(() => !document.querySelector('#profiel select[aria-label="Wie mag Over mij zien?"]').closest('[aria-busy]'));
    assert.equal(await select.inputValue(), 'alleenik', 'failed change displays the server value, not desired visibility');
    await page.route('**/api/wereld/profiel', route => route.fulfill({ status: 503, json: { error: 'Niet bereikbaar' } }));
    await select.selectOption('iedereen');
    await page.waitForFunction(() => document.querySelector('#fout').textContent.includes('niet worden gecontroleerd'));
    assert.equal(await select.isDisabled(), true);
    assert.equal(await select.inputValue(), '', 'unconfirmed privacy is not presented as an applied value');
    assert.equal(writes, 3);
    await page.unroute('**/api/wereld/profiel');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#werelden button'); await tab('profielTab');
    assert.equal(await select.inputValue(), 'alleenik', 'reopening restores the actual persisted visibility');
    await tab('homeTab');
    await page.route('**/api/wereld/feed', route => route.fulfill({ status: 200, json: {} }));
    await page.locator('#werelden button:not([disabled]):not([aria-current="true"])').first().click();
    await page.waitForSelector('.living-load-error');
    assert.equal(await page.locator('#feed .living-welcome').count(), 0, 'malformed feed is not an empty or previous world');
    assert.equal(await page.locator('#feed').getAttribute('aria-busy'), null);
    await page.unroute('**/api/wereld/feed');
    await page.locator('[data-living-retry]').click();
    await page.waitForFunction(() => document.querySelector('#feed').getAttribute('aria-busy') === null &&
      !document.querySelector('.living-load-error'));
    assert.equal(await page.locator('#fout').isVisible(), false);
    assert.deepEqual(errors, []);
  } finally {
    if (browser) await browser.close(); await stopHard(srv.child);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
