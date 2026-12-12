'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { startServer, stopHard, laadPlaywright, browserOpties, geenBrowser, keurLidGoed, letOpFouten } = require('./helper');
const { registreerGratis } = require('../scripts/lib/gratisaccount');
const { post } = require('./lib/foundation-kind-browser');
const pw = laadPlaywright(), skip = geenBrowser(pw);
let srv, browser, gezin;
test.before(async () => {
  if (skip) return;
  srv = await startServer({ env: { RTG_DEMO: '1', RTG_AI_UIT: '1', RTG_EXTERNE_AI_UIT: '1', SMTP_URL: '' } });
  const ouder = await registreerGratis(srv.base); assert.ok(ouder);
  await keurLidGoed(srv.base, ouder.token, ouder.codenaam, '1985-05-05');
  gezin = await post(srv.base, '/api/rtf/eigen-gezin/maak', { gezinsnaam: 'Dossierproef', naam: 'Ouder', bevoegdGezin: true, privacyAkkoord: true }, ouder.token);
  browser = await pw.chromium.launch(browserOpties(pw));
});
test.after(async () => { if (browser) await browser.close(); if (srv) await stopHard(srv.child); });
for (const width of [390, 1440]) test('Foundation dossier ' + width + ': echte uitvoer, bestand, herstel, invoerwissel en afmelden', { skip, timeout: 120000 }, async () => {
  const ctx = await browser.newContext({ viewport: { width, height: 1000 }, reducedMotion: 'reduce', serviceWorkers: 'block' }); let vrij = () => {};
  await ctx.addInitScript(s => {
    if (!sessionStorage.getItem('dossierTestIngang')) {
      localStorage.setItem('rtf_sessie', JSON.stringify(s)); sessionStorage.setItem('dossierTestIngang', '1');
      localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1');
    }
  }, { code: gezin.code, token: gezin.token, profiel: gezin.profiel });
  try {
    const page = await ctx.newPage(), fouten = []; letOpFouten(page, fouten);
    await page.setViewportSize({ width, height: 1000 });
    await page.goto(srv.base + '/apps/foundation/studie.html', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => !document.documentElement.classList.contains('rtf-toegang-dicht'));
    await page.locator('#coachDossier summary').click();
    const waarneming = 'Ik las twee pagina’s.\n<img src=x onerror=alert(1)>', vraag = 'Welke vraag wil ik bespreken?';
    await page.locator('#dossierWaarnemingen').fill(waarneming); await page.locator('#dossierVragen').fill(vraag);
    await page.locator('#dossierStap').fill('Ik kies een gesprek.');
    const maak = async () => {
      const antwoord = page.waitForResponse(r => r.url().endsWith('/hulp/ai'));
      await page.locator('#dossierMaak').click(); const r = await antwoord; assert.equal(r.status(), 200);
      assert.equal(r.request().postDataJSON().opdracht, 'gespreksdossier');
      const d = await r.json(); assert.equal(d.handmatig, false); assert.equal(d.ai, false);
      await page.waitForFunction(() => !document.querySelector('#dossierBewaar').disabled);
      assert.deepEqual(await page.locator('#dossierUit p').allTextContents(), d.text.split('\n')); return d;
    };
    const eerste = await maak(); assert.deepEqual(eerste.controles, { waarnemingen: 2, vragen: 1, eigenStapIngevuld: true });
    assert.equal(await page.locator('#dossierUit img').count(), 0);
    assert.equal(await page.locator('#dossierUit').getAttribute('translate'), 'no');
    assert.equal(await page.locator('#dossierUit').getAttribute('data-user-content'), '');
    const wachtDownload = page.waitForEvent('download'); await page.locator('#dossierBewaar').click(); const download = await wachtDownload;
    assert.equal(download.suggestedFilename(), 'mijn-gespreksdossier.txt');
    const chunks = [];
    for await (const chunk of await download.createReadStream()) chunks.push(chunk);
    assert.equal(Buffer.concat(chunks).toString('utf8'), eerste.text);
    assert.equal(await page.locator('#chat .ik').count(), 0, 'dossier is geen verzonnen coachbeurt');
    await page.route('**/api/foundation/hulp/ai', r => r.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"Tijdelijk niet bereikbaar"}' }), { times: 1 });
    await page.locator('#dossierMaak').click();
    await page.waitForFunction(() => document.querySelector('#dossierStatus').textContent.includes('probeer opnieuw'));
    assert.equal(await page.locator('#dossierWaarnemingen').inputValue(), waarneming);
    assert.equal(await page.locator('#dossierBewaar').isDisabled(), true); await maak();
    let begonnen; const bezig = new Promise(r => { begonnen = r; }), wacht = new Promise(r => { vrij = r; });
    await page.route('**/api/foundation/hulp/ai', async route => { const response = await route.fetch(); begonnen(); await wacht; await route.fulfill({ response }); }, { times: 1 });
    await page.locator('#dossierMaak').click(); await bezig;
    await page.locator('#dossierWaarnemingen').fill('Mijn nieuwere opgave.');
    const oud = page.waitForResponse(r => r.url().endsWith('/hulp/ai')); vrij(); await (await oud).finished();
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    assert.equal(await page.locator('#dossierUit').textContent(), ''); assert.equal(await page.locator('#dossierBewaar').isDisabled(), true);
    const nieuw = await maak(); assert.deepEqual(nieuw.waarnemingen, ['Mijn nieuwere opgave.']);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1));
    const gewist = await page.evaluate(() => {
      Sessie.zet(null);
      return { invoer: document.querySelector('#dossierWaarnemingen').value, uitvoer: document.querySelector('#dossierUit').textContent,
        exportDicht: document.querySelector('#dossierBewaar').disabled, maakDicht: document.querySelector('#dossierMaak').disabled };
    });
    assert.deepEqual(gewist, { invoer: '', uitvoer: '', exportDicht: true, maakDicht: true });
    await page.waitForFunction(() => !window.Sessie?.actief() && document.documentElement.classList.contains('rtf-toegang-dicht'));
    assert.equal(await page.locator('#dossierUit').count(), 0); assert.deepEqual(fouten, []);
  } finally { vrij(); await ctx.close(); }
});
test('dossier-API weigert anonieme en gekruiste gezinssessies en gemengde vrije vragen', { skip, timeout: 30000 }, async () => {
  const body = { opdracht: 'gespreksdossier', kind: 'studie', waarnemingen: ['Eigen opgave.'], vragen: [], eigenStap: '' };
  const call = async extra => {
    const r = await fetch(srv.base + '/api/foundation/hulp/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, ...extra }) });
    return { status: r.status, body: await r.json() };
  };
  assert.equal((await call({})).status, 404);
  assert.equal((await call({ code: gezin.code, token: 'GZ.' + '0'.repeat(32) })).status, 403);
  assert.equal((await call({ code: 'ANDER-GEZIN', token: gezin.token })).status, 404);
  assert.equal((await call({ code: gezin.code, token: gezin.token, messages: [] })).status, 400);
  const gast = await post(srv.base, '/api/foundation/gezin/profiel/maak', { code: gezin.code, token: gezin.token, naam: 'Oppas', rol: 'gast' });
  const gastSessie = await post(srv.base, '/api/foundation/gezin/profiel/kies', { code: gezin.code, token: gezin.token, profielId: gast.profiel.id });
  assert.ok(gastSessie.token); assert.equal((await call({ code: gezin.code, token: gastSessie.token })).status, 403);
  const ander = await registreerGratis(srv.base); assert.ok(ander);
  await keurLidGoed(srv.base, ander.token, ander.codenaam, '1986-05-05');
  const vreemd = await post(srv.base, '/api/rtf/eigen-gezin/maak', { gezinsnaam: 'Ander dossiergezin', naam: 'Andere ouder', bevoegdGezin: true, privacyAkkoord: true }, ander.token);
  assert.notEqual(vreemd.code, gezin.code);
  assert.equal((await call({ code: gezin.code, token: vreemd.token })).status, 403);
  assert.equal((await call({ code: vreemd.code, token: gezin.token })).status, 403);
  const d = await call({ code: gezin.code, token: gezin.token }); assert.equal(d.status, 200);
  assert.deepEqual(d.body.waarnemingen, body.waarnemingen); assert.equal(d.body.handmatig, false);
});
