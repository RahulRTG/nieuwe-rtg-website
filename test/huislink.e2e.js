/* EEN LINK BINNEN HET HUIS, AANGETIKT DOOR EEN LID.

   test/huislink.test.js bewijst welke tekst een link mag worden. Deze toets bewijst dat
   een lid er in een echte browser ook komt: de aanmeldlink die een zaak in haar mail, in
   een post op De Salon en op haar site zet, is op alle drie de plekken een link, en opent
   het aanmelden bij die zaak. Vast te houden:
     - de tik meldt niemand aan; de knop in Mijn Mall staat dan nog uit;
     - de lezer meldt een klik in een mail met het bericht en de link, en niets over wie
       klikte (het tellen zelf staat in test/marketing-draaiboeken-routes.test.js);
     - een adres buiten RTG en opmaak van een ander blijven gewoon tekst;
     - de campagnelink zoals het scherm van de zaak hem toont, met het domein ervoor, werkt
       op dezelfde drie plekken en heet in RTMAIL geen link naar buiten.
   Draai: node --test test/huislink.e2e.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, letOpFouten, maakBetaaldRtgTestaccount, edgeActies } = require('./helper');
const pw = laadPlaywright(), skip = geenBrowser(pw);
const LINK = '/apps/mijnmall.html?postvan=KIKUNOI', BUITEN = 'https://elders.example/apps/mijnmall.html?postvan=KIKUNOI';
const TEKST = 'Meld u aan: ' + LINK + '. <b>Of niet</b>, zie ' + BUITEN;
let srv, browser, lid, zaak, dataDir;

async function post(pad, body, auth) {
  const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json',
    ...(auth ? { Authorization: 'Bearer ' + auth } : {}) }, body: JSON.stringify(body || {}) });
  return { status: r.status, body: await r.json() };
}

test.before(async () => {
  if (skip) return;
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-huislink-'));
  srv = await startServer({ env: { NODE_ENV: 'test', RTG_DEMO: '1', RTG_AI_UIT: '1', SMTP_URL: '', RTG_DATA_DIR: dataDir } });
  browser = await pw.chromium.launch(browserOpties(pw));
  lid = (await post('/api/auth/register', { name: 'Link Lezer', email: 'link-lezer@example.test', phone: '0612345611',
    password: 'geheim12345', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' })).body.token;
  maakBetaaldRtgTestaccount(dataDir, 'link-lezer@example.test');
  const man = (await post('/api/supplier/roster', { code: 'KIKUNOI' })).body.staff.find((s) => s.role === 'manager');
  zaak = (await post('/api/supplier/login', { code: 'KIKUNOI', staffId: man.id, pin: '1234' })).body.token;
  assert.ok(lid && zaak);
});
test.after(async () => {
  try { if (browser) await browser.close(); }
  finally { if (srv) await stop(srv.child); if (dataDir) fs.rmSync(dataDir, { recursive: true, force: true }); }
});

async function open(breedte, pad) {
  const ctx = await browser.newContext({ viewport: { width: breedte, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  await ctx.addInitScript((t) => { localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, lid);
  const page = await ctx.newPage(), fouten = letOpFouten(page, []);
  await page.goto(srv.base + pad, { waitUntil: 'domcontentloaded' });
  return { ctx, page, fouten };
}
/* De tekst staat er letterlijk, met precies een link, en die opent Mijn Mall met de knop van de zaak nog uit. */
async function tikEnKijk(page, vak, fouten) {
  const links = vak.locator('a[data-huislink]');
  await links.first().waitFor();
  assert.equal(await links.count(), 1, 'een link, en alleen de link van het huis');
  assert.equal(await vak.locator('b').count(), 0, 'opmaak van een ander wordt geen opmaak');
  assert.match(await vak.innerText(), /Of niet.*, zie https:\/\/elders\.example/s, 'de rest van de zin staat er nog');
  const maat = await links.first().boundingBox();
  assert.ok(maat && maat.x >= 0 && maat.x + maat.width <= page.viewportSize().width + 1, 'de link past op het scherm');
  assert.equal(await links.first().evaluate((a) => getComputedStyle(a).color === 'rgb(0, 0, 238)'), false, 'niet het blauw van de browser');
  await links.first().click();
  await page.waitForURL((u) => u.pathname === '/apps/mijnmall.html' && u.searchParams.get('postvan') === 'KIKUNOI');
  const knop = page.locator('#zaakpost button[data-zaak="KIKUNOI"]');
  await knop.waitFor();
  assert.equal(await knop.getAttribute('aria-pressed'), 'false', 'openen meldt niemand aan');
  assert.deepEqual((await post('/api/member/zaakpost', {}, lid)).body.zaken, []);
  assert.deepEqual(fouten, []);
}

for (const breedte of [390, 1280]) {
  test('een aanmeldlink in een mail van de zaak opent het aanmelden, en de lezer meldt de klik zonder naam (' + breedte + ')', { skip }, async () => {
    const naar = (await post('/api/state', {}, lid)).body.state.user.codename;
    const onderwerp = 'Post van ons ' + breedte;
    assert.equal((await post('/api/supplier/rtmail/stuur', { naar, onderwerp, tekst: TEKST }, zaak)).status, 200);
    const { ctx, page, fouten } = await open(breedte, '/apps/rtmail.html');
    try {
      await edgeActies(page);
      await page.locator('.rtg-adaptive-controls').getByRole('button', { name: /Alle post$/i }).click();
      await page.locator('.rij', { hasText: onderwerp }).first().click();
      const vak = page.locator('*:has(> a[data-huislink])').first();
      const gemeld = page.waitForRequest((q) => q.url().endsWith('/api/member/rtmail/klik'));
      await tikEnKijk(page, vak, fouten);
      const klik = (await gemeld).postDataJSON();
      assert.deepEqual(Object.keys(klik).sort(), ['bericht', 'url'], 'niets over wie klikte');
      assert.equal(klik.url, LINK);
    } finally { await ctx.close(); }
  });

  test('een aanmeldlink in een post op De Salon opent het aanmelden (' + breedte + ')', { skip }, async () => {
    const kop = 'Winterpost ' + breedte + '. ';
    assert.equal((await post('/api/supplier/salon/post', { text: kop + TEKST }, zaak)).status, 200);
    const { ctx, page, fouten } = await open(breedte, '/apps/salon.html');
    try { await tikEnKijk(page, page.locator('[data-post] .tekst', { hasText: kop.trim() }).first(), fouten); }
    finally { await ctx.close(); }
  });

  test('een aanmeldlink en een knop op de site van de zaak openen het aanmelden (' + breedte + ')', { skip }, async () => {
    const adres = 'winterpost-' + breedte;
    const blokken = [{ type: 'tekst', tekst: TEKST }, { type: 'knop', tekst: 'Aanmelden', href: LINK }, { type: 'knop', tekst: 'Elders', href: BUITEN }];
    const mk = (await post('/api/supplier/site/bewaar', { design: { titel: 'Winterpost ' + breedte, blokken } }, zaak)).body;
    const pub = await post('/api/supplier/site/publiceer', { id: mk.id || (mk.design || {}).id, adres }, zaak);
    assert.equal(pub.status, 200, JSON.stringify(pub.body));
    const { ctx, page, fouten } = await open(breedte, '/apps/browser.html?adres=' + adres);
    try {
      await page.locator('.b-knoprij').first().waitFor();
      assert.equal(await page.locator('a.b-knop', { hasText: 'Aanmelden' }).getAttribute('href'), LINK);
      assert.equal(await page.locator('a.b-knop', { hasText: 'Elders' }).count(), 0, 'een adres buiten RTG is een opschrift, geen link');
      await tikEnKijk(page, page.locator('.b-tekst').first(), fouten);
    } finally { await ctx.close(); }
  });
}

/* De link die de manager kopieert: van zijn scherm, niet nagebouwd. */
async function linkVanHetScherm() {
  const ctx = await browser.newContext({ serviceWorkers: 'block', reducedMotion: 'reduce' });
  await ctx.addInitScript((t) => { localStorage.setItem('rtg_sup_token', t); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, zaak);
  try {
    const page = await ctx.newPage();
    await page.goto(srv.base + '/apps/leverancier-marketing.html', { waitUntil: 'domcontentloaded' });
    await page.locator('#anaCampagneNaam').fill('Winteravond');
    await page.getByRole('button', { name: 'Campagnelink maken' }).click();
    const zin = await page.waitForFunction(() => (/Zet deze link in uw stuk: (\S+)/.exec(document.querySelector('#anaCampagneUit p') ? document.querySelector('#anaCampagneUit p').textContent : '') || [])[1]);
    return await zin.jsonValue();
  } finally { await ctx.close(); }
}
test('de campagnelink die het scherm van de zaak toont, is in een post, een mail en op haar site een link binnen RTG', { skip }, async () => {
  const link = await linkVanHetScherm(), kort = link.slice(srv.base.length);
  assert.match(link, /^http:\/\/127\.0\.0\.1:\d+\/apps\/(mall|foodcourt)\.html\?zaak=KIKUNOI&campagne=[a-z0-9]{8}$/);
  const tekst = 'Boek uw winteravond: ' + link + '. Of zie ' + BUITEN;
  const naar = (await post('/api/state', {}, lid)).body.state.user.codename;
  assert.equal((await post('/api/supplier/rtmail/stuur', { naar, onderwerp: 'Een winteravond', tekst }, zaak)).status, 200);
  assert.equal((await post('/api/supplier/salon/post', { text: tekst }, zaak)).status, 200);
  const mk = (await post('/api/supplier/site/bewaar', { design: { titel: 'Winteravond', blokken: [{ type: 'tekst', tekst }, { type: 'knop', tekst: 'Boeken', href: link }] } }, zaak)).body;
  assert.equal((await post('/api/supplier/site/publiceer', { id: mk.id || (mk.design || {}).id, adres: 'winteravond' }, zaak)).status, 200);

  /* Een link in het huis, met de tekst die er stond; een tik opent hem meteen. */
  const open1 = async (page, vak) => {
    const a = vak.locator('a[data-huislink]');
    await a.first().waitFor();
    assert.equal(await a.count(), 1);
    assert.equal(await a.textContent(), link);
    assert.equal(await a.getAttribute('href'), kort, 'de bestemming heeft geen domein');
    await a.click();
    await page.waitForURL((u) => u.pathname + u.search === kort);
    assert.equal(page.context().pages().length, 1, 'geen nieuw tabblad');
  };
  let t = await open(390, '/apps/salon.html');
  try { await open1(t.page, t.page.locator('[data-post] .tekst', { hasText: 'Boek uw winteravond' }).first()); assert.deepEqual(t.fouten, []); }
  finally { await t.ctx.close(); }

  t = await open(390, '/apps/browser.html?adres=winteravond');
  try {
    await t.page.locator('.b-knoprij').first().waitFor();
    assert.equal(await t.page.locator('a.b-knop', { hasText: 'Boeken' }).getAttribute('href'), kort, 'ook op een knop');
    await open1(t.page, t.page.locator('.b-tekst').first());
    assert.deepEqual(t.fouten, []);
  } finally { await t.ctx.close(); }

  t = await open(390, '/apps/rtmail.html');
  try {
    await edgeActies(t.page);
    await t.page.locator('.rtg-adaptive-controls').getByRole('button', { name: /Alle post$/i }).click();
    await t.page.locator('.rij', { hasText: 'Een winteravond' }).first().click();
    const vak = t.page.locator('*:has(> a[data-huislink])').first();
    await vak.waitFor();
    assert.deepEqual(await vak.locator('a[data-ext]').evaluateAll((n) => n.map((a) => a.dataset.ext)), [BUITEN], 'alleen het adres buiten RTG vraagt een bevestiging');
    const gemeld = t.page.waitForRequest((q) => q.url().endsWith('/api/member/rtmail/klik'));
    await open1(t.page, vak);
    assert.equal((await gemeld).postDataJSON().url, link, 'zoals hij in de mail staat, want zo zoekt de server hem op');
    assert.equal(await t.page.locator('.modal').count(), 0);
    assert.deepEqual(t.fouten, []);
  } finally { await t.ctx.close(); }
});
