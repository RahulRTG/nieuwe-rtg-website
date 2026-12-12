/* Elk werkelijk gedeeld coachscherm, met een serveruitgegeven leeftijdspas. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { startServer, stopHard, laadPlaywright, browserOpties, geenBrowser, keurLidGoed, letOpFouten, edgeBediening } = require('./helper');
const { registreerGratis } = require('../scripts/lib/gratisaccount');
const { post, context } = require('./lib/foundation-kind-browser');
const pw = laadPlaywright(), skip = geenBrowser(pw);
let srv, browser, ouder; const kinderen = {};
test.before(async () => {
  if (skip) return;
  srv = await startServer({ env: { RTG_DEMO: '1', RTG_KLOK: '2026-12-08T12:00:00Z', RTG_AI_UIT: '1', RTG_EXTERNE_AI_UIT: '1', SMTP_URL: '' } });
  const account = await registreerGratis(srv.base); assert.ok(account);
  await keurLidGoed(srv.base, account.token, account.codenaam, '1985-05-05');
  ouder = await post(srv.base, '/api/rtf/eigen-gezin/maak', { gezinsnaam: 'Dossierschermen', naam: 'Ouder', bevoegdGezin: true, privacyAkkoord: true }, account.token);
  for (const [leeftijd, jaar] of [[10, 2016], [15, 2011]]) {
    const k = await post(srv.base, '/api/rtf/eigen-gezin/kind', { naam: 'Kind ' + leeftijd, geboortedatum: jaar + '-01-01' }, account.token);
    kinderen[leeftijd] = await post(srv.base, '/api/rtf/eigen-gezin/sessie', { profielId: k.profiel.id }, account.token);
    assert.equal(kinderen[leeftijd].profiel.leeftijdBevestigd, true);
  }
  browser = await pw.chromium.launch(browserOpties(pw));
});
test.after(async () => { if (browser) await browser.close(); if (srv) await stopHard(srv.child); });
const routes = [['studie', 'studie'], ['hulpwijzer', 'hulp'], ['steun', 'steun'], ['opvoeden', 'opvoeden'],
  ['gezondheid', 'gezondheid'], ['babyboek', 'baby'], ['dromen', 'dromen'],
  ['gevoel', 'gevoel', 15], ['pesten', 'pesten', 10], ['mediawijs', 'mediawijs', 15], ['kompas', 'tiener', 15]];
for (const [route, kind, leeftijd] of routes) test('Dossier bereikbaar en werkend op ' + route, { skip, timeout: 60000 }, async () => {
  const ctx = await context(browser, leeftijd ? kinderen[leeftijd] : ouder);
  try {
    const page = await ctx.newPage(), fouten = []; letOpFouten(page, fouten);
    await page.goto(srv.base + '/apps/foundation/' + route + '.html', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.Sessie?.actief() && !document.documentElement.classList.contains('rtf-toegang-dicht'));
    if (route === 'babyboek') {
      await page.locator('#iNaam').fill('Mijn kindje');
      if (await page.locator('#iDoe').isVisible()) await page.locator('#iDoe').click(); else await edgeBediening(page, 'Begin het boekje');
      await page.locator('#vBoek').waitFor({ state: 'visible' });
      await page.locator('.rtgdeel-balk button').getByText('Voor jou, papa of mama', { exact: true }).waitFor({ state: 'attached' });
      await edgeBediening(page, 'Voor jou, papa of mama');
    }
    const summary = page.locator('#coachDossier summary');
    if (!await summary.isVisible()) {
      const vasteDeel = { gezondheid: 'Samen gezonder', dromen: 'Vertel je droom' }[route];
      if (vasteDeel) await edgeBediening(page, vasteDeel);
      else {
        const tabs = page.locator('.rtgdeel-balk button:visible');
        for (let i = 0; i < await tabs.count(); i++) { await tabs.nth(i).click(); if (await summary.isVisible()) break; }
      }
    }
    await summary.click();
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.locator('#dossierWaarnemingen').fill('Mijn waarneming op ' + route + '.');
      await page.locator('#dossierVragen').fill('Mijn eigen vraag.');
      const [response] = await Promise.all([
        page.waitForResponse(r => r.url().endsWith('/hulp/ai')),
        page.locator('#dossierMaak').click({ timeout: 10000 })
      ]);
      assert.equal(response.status(), 200); const d = await response.json();
      assert.equal(d.kind, kind); assert.equal(d.ai, false); assert.equal(d.handmatig, false);
      assert.equal(d.persoonlijkAntwoord, false); assert.deepEqual(d.waarnemingen, ['Mijn waarneming op ' + route + '.']);
      assert.deepEqual(d.controles, { waarnemingen: 1, vragen: 1, eigenStapIngevuld: false });
      await page.waitForFunction(() => !document.querySelector('#dossierBewaar').disabled);
      assert.deepEqual(await page.locator('#dossierUit p').allTextContents(), d.text.split('\n'));
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), route + ' op ' + width);
    }
    assert.deepEqual(fouten, []);
  } finally { await ctx.close(); }
});
