/* "Nu voor u" en de oproep in de Edge (EDGE.md par. 15.1), tegen de echte
   server: een echte rit, een echt betaalverzoek, een echte offerte en een echt
   belsignaal van een ander lid. Er is niets nagebootst in de browser.

   Wat deze toets eist:
   1. voor het openen haalt de Edge niets op; daarna staan de drie soorten er,
      met het bedrag en de titel van de server;
   2. een regel opent het scherm van het domein in de Edge en betaalt of
      accepteert zelf niets;
   3. op een volgend scherm staat de eerste regel boven de balk;
   4. een ander account op hetzelfde toestel ziet er niets van;
   5. een bron die uitvalt wordt genoemd, niet verzwegen;
   6. een oproep verschijnt in de Edge; weigeren bereikt de beller, en "Naar
      het gesprek" geeft hem over aan de leden-app, die zelf laat opnemen. */
'use strict';
const { edgeUit } = require('./lib/edge-uit');
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, letOpFouten, wachtOpRust, volgVerzoeken } = require('./helper');
const { maakReisketenFixture, goed } = require('./lib/reisketen-fixture');

const pw = laadPlaywright(), skip = geenBrowser(pw);
const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-edgenu-'));
let srv, browser, x, lid, beller, sleutel, verzoek;

test.before(async () => {
  if (skip) return;
  srv = await startServer({ env: { SMTP_URL: '', RTG_AI_UIT: '1', RTG_DATA_DIR: map, OFFICE_CODE: 'RTG-OFFICE' } });
  x = await maakReisketenFixture(srv.base, { datamap: map, betaaldeReizigers: ['81', '82'] });
  lid = x.reiziger.token; beller = x.anderLid.token;
  goed(await x.api('/api/mob/vraag', { ritsoort: 'direct', categorie: 'taxi',
    van: { lat: 38.908, lng: 1.432, label: 'Vara de Rey' }, naar: { zaak: 'KIKUNOI' }, reizigers: 1, stad: 'Ibiza' }, lid), 'rit');
  const reis = goed(await x.api('/api/reisbureau/keten/start', { titel: 'Proefreis', bestemming: 'Ibiza', supplierCode: x.bureau.code, idem: 'edge-nu-reis-start' }, lid), 'reis').reis;
  goed(await x.api('/api/supplier/reisbureau/keten/offerte', x.offerte(reis), x.bureau.token), 'offerte');
  const ik = goed(await x.api('/api/member/connections', {}, lid), 'ik'), hij = goed(await x.api('/api/member/connections', {}, beller), 'beller');
  sleutel = ik.me;
  goed(await x.api('/api/member/connect', { key: ik.me }, beller), 'verbind');
  goed(await x.api('/api/member/connect/respond', { key: hij.me, action: 'accept' }, lid), 'akkoord');
  verzoek = goed(await x.api('/api/pay/verzoek', { aan: ik.codename, perCenten: 1250, oms: 'Lunch', idem: 'edge-nu-verzoek' }, beller), 'verzoek').verzoeken[0];
  browser = await pw.chromium.launch(browserOpties(pw));
});
test.after(async () => {
  if (browser) await browser.close(); if (srv) await stop(srv.child);
  fs.rmSync(map, { recursive: true, force: true });
});

const BRON = /\/api\/(?:mob\/mijn|pay\/overzicht|reisbureau\/keten)$/;
async function scherm(token, pad = '/ds/edge-voorbeeld.html') {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  const page = await ctx.newPage(), gelezen = [], stuk = letOpFouten(page, []);
  page.on('request', r => { if (BRON.test(r.url())) gelezen.push(r.url()); });
  await ctx.addInitScript(t => {
    if (!localStorage.getItem('rtg_member_token')) localStorage.setItem('rtg_member_token', t);
    localStorage.setItem('rtg_cookieinfo_v1', '1'); localStorage.setItem('rtg_lang', 'nl');
  }, token);
  await volgVerzoeken(page);
  await page.goto(srv.base + pad, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.ds-edge[data-ds-edge-stand="dicht"]');
  return { ctx, page, gelezen, stuk };
}
const klapUit = async page => { await edgeUit(page); await page.click('.ds-edge__balk [data-ds-edge="rahul"]'); };
const soorten = page => page.$$eval('.ds-edge__nulijst .ds-edge__rij', l => l.map(b => [b.dataset.dsEdgeSoort, b.textContent.replace(/\s/g, ' ')]));

test('onderweg, akkoord en betalen staan er na het openen, en de Edge voert niets uit', { skip }, async () => {
  const { ctx, page, gelezen, stuk } = await scherm(lid);
  await wachtOpRust(page, null, { rondes: 5 });
  assert.deepEqual(gelezen, [], 'voor het openen leest de Edge niets');
  await klapUit(page);
  await page.waitForSelector('.ds-edge__nulijst .ds-edge__rij');
  const lijst = await soorten(page);
  assert.deepEqual(lijst.map(r => r[0]), ['onderweg', 'goedkeuren', 'betalen']);
  assert.match(lijst[0][1], /^Rit /);
  assert.match(lijst[1][1], /Offerte: Proefreis/);
  assert.match(lijst[2][1], /12,50 aan .*Lunch/);
  await page.click('.ds-edge__nulijst [data-ds-edge-soort="betalen"]');
  assert.match(await page.getAttribute('.ds-edge__kader', 'src'), /^\/apps\/pay\.html\?embed=1$/);
  const na = goed(await x.api('/api/pay/overzicht', {}, lid), 'na').aanMij;
  assert.ok(na.some(v => v.id === verzoek.id), 'het verzoek staat nog open: de Edge betaalde niets');

  await page.goto(srv.base + '/apps/notities.html', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.ds-edge__nu', { state: 'visible' });
  assert.match(await page.textContent('.ds-edge__nu'), /\(\+2\).*Volg uw rit/);
  await page.click('.ds-edge__nu');
  assert.match(await page.getAttribute('.ds-edge__kader', 'src'), /^\/apps\/rit\.html\?rit=.+&embed=1$/);

  /* Een ander account op dit toestel. */
  await page.evaluate(t => localStorage.setItem('rtg_member_token', t), beller);
  await page.goto(srv.base + '/ds/edge-voorbeeld.html', { waitUntil: 'domcontentloaded' });
  await klapUit(page);
  await page.waitForSelector('#dsEdgePaginaapp .ds-edge__zoek');
  await wachtOpRust(page, '#dsEdgePaginaapp', { rondes: 3 });
  assert.deepEqual(await soorten(page), [], 'niets van het vorige account');
  assert.deepEqual(stuk, []);
  await ctx.close();
});

test('een bron die uitvalt wordt genoemd', { skip }, async () => {
  const { ctx, page } = await scherm(lid);
  await page.route('**/api/pay/overzicht', r => r.fulfill({ status: 503, body: '{}' }));
  await klapUit(page);
  await page.waitForSelector('.ds-edge__nulijst [role="status"]');
  assert.match(await page.textContent('.ds-edge__nulijst [role="status"]'), /Niet gelezen: RTG Pay\./);
  assert.equal((await soorten(page)).length, 2, 'de andere bronnen staan er gewoon');
  await ctx.close();
});

test('een oproep: weigeren bereikt de beller, het gesprek gaat naar de leden-app', { skip }, async () => {
  const bel = () => x.api('/api/member/call', { toKey: sleutel, kind: 'ring', video: false }, beller);
  const { ctx, page, stuk } = await scherm(lid);
  const stroom = page.waitForResponse(r => r.url().includes('/api/stream') && r.status() === 200);
  const ander = await scherm(beller);
  await ander.page.waitForFunction(() => !!window.RTGStroom);
  const antwoord = ander.page.evaluate(() => new Promise(klaar => {
    const s = window.RTGStroom.open('/api/stream', { token: localStorage.getItem('rtg_member_token') });
    s.addEventListener('call', e => klaar(JSON.parse(e.data).kind));
    s.onopen = () => { window.luistert = true; };
  }));
  await ander.page.waitForFunction(() => window.luistert);
  await stroom;
  goed(await bel(), 'bellen');
  await page.waitForSelector('.ds-edge__balk[data-ds-modus="oproep"]');
  assert.match(await page.textContent('.ds-edge__wie'), /Spraakoproep/);
  await page.click('[data-ds-edge="weiger"]');
  assert.equal(await antwoord, 'decline', 'de beller hoort de weigering');
  await page.waitForSelector('.ds-edge__balk[data-ds-modus="navigatie"]', { state: 'attached' });

  goed(await bel(), 'opnieuw bellen');
  await page.waitForSelector('.ds-edge__balk[data-ds-modus="oproep"]');
  await page.click('[data-ds-edge="neem"]');
  await page.waitForURL(/\/apps\/app\.html/);
  await page.waitForFunction(() => window.RTGSocial && window.RTGSocial.callState().kind === 'incoming', null, { timeout: 40000 });
  assert.equal(await page.evaluate(() => sessionStorage.getItem('rtg.edge.oproep')), null, 'de overdracht is eenmalig');
  assert.deepEqual(stuk, []);
  await ander.ctx.close(); await ctx.close();
});
