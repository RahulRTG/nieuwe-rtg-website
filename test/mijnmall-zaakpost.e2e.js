/* Post van zaken in Mijn Mall (MARKETING.md par. 3.2): een lid zet de post van
   een zaak zelf aan en uit, door een echte browser tegen een echte server.
   Vast te houden: de knop staat uit tot het lid hem aanzet, afmelden werkt met
   dezelfde knop, en het scherm laat de server beslissen. Wie zijn pas heeft
   opgezegd ziet alleen nog wat hij kan uitzetten. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, letOpFouten, maakBetaaldRtgTestaccount } = require('./helper');
const pw = laadPlaywright(), skip = geenBrowser(pw);
let srv, browser, lid, dataDir;

async function post(pad, body, auth) {
  const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json',
    ...(auth ? { Authorization: 'Bearer ' + auth } : {}) }, body: JSON.stringify(body || {}) });
  return { status: r.status, body: await r.json() };
}

test.before(async () => {
  if (skip) return;
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-mijnmall-zaakpost-'));
  srv = await startServer({ env: { NODE_ENV: 'test', RTG_DEMO: '1', RTG_AI_UIT: '1', SMTP_URL: '', RTG_DATA_DIR: dataDir } });
  browser = await pw.chromium.launch(browserOpties(pw));
  lid = (await post('/api/auth/register', { name: 'Post Lezer', email: 'post-lezer@example.test', phone: '0612345609',
    password: 'geheim12345', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' })).body.token;
  assert.ok(lid);
  maakBetaaldRtgTestaccount(dataDir, 'post-lezer@example.test');
  assert.equal((await post('/api/member/zaakpost/zet', { zaak: 'KIKUNOI', aan: true }, lid)).status, 200);
});
test.after(async () => {
  try { if (browser) await browser.close(); }
  finally { if (srv) await stop(srv.child); if (dataDir) fs.rmSync(dataDir, { recursive: true, force: true }); }
});

test('een lid meldt zich in Mijn Mall af en weer aan voor post van een zaak', { skip }, async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  await ctx.addInitScript(t => { localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, lid);
  const page = await ctx.newPage(), fouten = letOpFouten(page, []);
  try {
    await page.goto(srv.base + '/apps/mijnmall.html', { waitUntil: 'domcontentloaded' });
    const knop = page.locator('#zaakpost button[data-zaak="KIKUNOI"]');
    await knop.waitFor();
    assert.equal(await knop.getAttribute('aria-pressed'), 'true');
    await knop.click();
    await page.waitForFunction(() => document.querySelector('#zaakpost button[data-zaak="KIKUNOI"]')?.getAttribute('aria-pressed') === 'false');
    await page.waitForFunction(() => document.activeElement?.dataset.zaak === 'KIKUNOI', null, { timeout: 5000 }); // het toetsenbord staat nog op deze zaak
    assert.deepEqual((await post('/api/member/zaakpost', {}, lid)).body.zaken, []);
    await page.locator('#zaakpost button[data-zaak="KIKUNOI"]').click();
    await page.waitForFunction(() => document.querySelector('#zaakpost button[data-zaak="KIKUNOI"]')?.getAttribute('aria-pressed') === 'true');
    assert.deepEqual((await post('/api/member/zaakpost', {}, lid)).body.zaken.map((z) => z.zaak), ['KIKUNOI']);
    assert.deepEqual(fouten, []);
  } finally { await ctx.close(); }
});

test('wie zijn pas opzegde ziet zijn aanmelding, zet haar uit, en krijgt geen knop om aan te melden', { skip }, async () => {
  const login = { login: 'oud-lid@example.test', password: 'geheim12345', pasApp: 'rtg' };
  const oud = (await post('/api/auth/register', { name: 'Oud Lid', email: login.login, phone: '0612345610',
    password: login.password, geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' })).body.token;
  maakBetaaldRtgTestaccount(dataDir, login.login);
  assert.equal((await post('/api/member/zaakpost/zet', { zaak: 'KIKUNOI', aan: true }, oud)).status, 200);
  assert.equal((await post('/api/mijn/pas/gast', { wanneer: 'nu' }, oud)).status, 200);
  const gast = (await post('/api/auth/login', login)).body.token;

  const ctx = await browser.newContext({ viewport: { width: 390, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  await ctx.addInitScript(t => { localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, gast);
  const page = await ctx.newPage(), fouten = letOpFouten(page, []);
  try {
    // ook langs de aanmeldlink van een andere zaak komt er geen knop die toch weigert
    await page.goto(srv.base + '/apps/mijnmall.html?postvan=HOSHI', { waitUntil: 'domcontentloaded' });
    const knoppen = page.locator('#zaakpost button[data-zaak]');
    await knoppen.first().waitFor();
    assert.deepEqual(await knoppen.evaluateAll((k) => k.map((x) => x.dataset.zaak)), ['KIKUNOI']);
    assert.match(await knoppen.first().innerText(), /afmelden/i);
    await knoppen.first().click();
    await page.locator('#zaakpost').getByText('U krijgt van geen enkele zaak post. Aanmelden kan met een pas.').waitFor();
    assert.equal(await knoppen.count(), 0);
    assert.deepEqual((await post('/api/member/zaakpost', {}, gast)).body.zaken, []);
    assert.deepEqual(fouten, []);
  } finally { await ctx.close(); }
});

/* Het maandbedrag van RTG Maison (kern/mall/winkelmaand.js): het lid kiest op het bestelscherm
   zelf voor automatisch, ziet vooraf wat er per maand afgaat, en zegt op in Mijn Mall. */
test('een lid kiest automatisch afschrijven bij het bestellen en zegt het daarna op', { skip }, async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  await ctx.addInitScript(t => { localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, lid);
  const page = await ctx.newPage(), fouten = letOpFouten(page, []);
  const maand = async () => (await post('/api/mall/bestellingen', {}, lid)).body.bestellingen.find(b => b.maand)?.maand;
  try {
    await page.goto(srv.base + '/apps/mall.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof koopEigen === 'function');
    await page.evaluate(() => openBoutiek('__eigen', 'RTG Maison', '', 'eigen'));
    await page.locator('.koop[data-slug="rit-tracker"]').click();
    await page.locator('#koopMaand').selectOption('automatisch');
    await page.locator('#koopBevestig').click();
    await page.waitForFunction(() => /per maand/.test(document.querySelector('#koopUitleg').textContent));
    assert.match(await page.locator('#koopUitleg').textContent(), /staat u toe dat wij dit elke maand/);
    assert.equal(await maand(), undefined, 'de eerste tik bestelt niets');
    await page.waitForFunction(() => !document.querySelector('#koopBevestig').disabled);
    await page.locator('#koopBevestig').click();
    await page.locator('#koopBevestig').waitFor({ state: 'detached' });
    assert.equal((await maand()).wijze, 'automatisch');
    await page.goto(srv.base + '/apps/mijnmall.html', { waitUntil: 'domcontentloaded' });
    page.on('dialog', d => d.accept());
    await page.locator('[data-doe="opzeggen"]').click();
    await page.locator('text=Gestopt. Er komt niets meer bij.').waitFor();
    assert.equal((await maand()).kanOpzeggen, false);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    if (process.env.MAANDBEELD) await page.locator('#bestellingen').screenshot({ path: process.env.MAANDBEELD });
    assert.deepEqual(fouten, []);
  } finally { await ctx.close(); }
});
