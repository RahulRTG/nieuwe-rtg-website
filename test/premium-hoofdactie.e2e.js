'use strict';
// Browser-componentproeven: echte DOM en productiecode, expliciete fixtures.
// Geen serverautorisatiebewijs; daarvoor blijven de rol- en domeinproeven nodig.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const pw = laadPlaywright();
const bron = p => fs.readFileSync('public/' + p, 'utf8');
const html = p => bron(p).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').replace(/<link\b[^>]*>/gi, '');

test('TravelOS: cover, taakwissel en terugkeer lekken geen oude hoofdactie', { skip: geenBrowser(pw) }, async () => {
  const browser = await pw.chromium.launch(browserOpties(pw));
  const page = await browser.newPage();
  try {
    await page.route('http://fixture.test/**', r => r.fulfill({ contentType: 'text/html', body: html('apps/reizen.html') }));
    await page.goto('http://fixture.test/');
    for (const p of ['shared/edge/blikveld-hoofdactie.js', 'apps/reizen-performance.js']) await page.addScriptTag({ content: bron(p) });
    const lees = () => page.evaluate(() => RTGEdgeBlikveldHoofdactie.lees(window));
    assert.equal((await lees()).label, 'Betreed TravelOS');
    await page.evaluate(() => RTGReizen.wisselBlad('taxi', false, { restore: true }));
    assert.deepEqual((await lees()).gebreken, [], 'herstelde taxitaak zonder hash heeft geen tweede coveractie');
    await page.evaluate(() => RTGReizen.wisselBlad('taxi'));
    assert.match((await lees()).label, /VRAAG EXECUTIVE/);
    assert.deepEqual((await lees()).gebreken, []);
    await page.evaluate(() => document.getElementById('boekRit').disabled = true);
    assert.equal((await lees()).label, null);
    await page.evaluate(() => RTGReizen.wisselBlad('samen'));
    assert.equal((await lees()).label, null, 'een collectie krijgt geen willekeurige hoofdactie');
  } finally { await browser.close(); }
});

test('Living World: collectie, werkplaats, formulier en sluiten lezen de actuele eigenaar', { skip: geenBrowser(pw) }, async () => {
  const browser = await pw.chromium.launch(browserOpties(pw));
  const page = await browser.newPage();
  try {
    await page.route('http://fixture.test/**', r => r.fulfill({ contentType: 'text/html', body: html('apps/living-world.html') }));
    await page.goto('http://fixture.test/');
    await page.evaluate(() => {
      localStorage.setItem('rtg_member_token', 'fixture-only');
      window.fetch = async () => ({ ok: true, json: async () => ({ asOf: new Date().toISOString(), context: { unavailable: [] }, places: [], plans: [], contributions: [], blueprints: [], createActions: [] }) });
    });
    for (const p of ['shared/edge/blikveld-hoofdactie.js', 'apps/living-world/forms.js', 'apps/living-world/details.js', 'apps/living-world/render.js', 'apps/living-world/client.js']) await page.addScriptTag({ content: bron(p) });
    const lees = () => page.evaluate(() => RTGEdgeBlikveldHoofdactie.lees(window));
    await page.waitForFunction(() => RTGEdgeBlikveldHoofdactie.lees(window).label === 'Vernieuwen');
    await page.locator('[data-lw-tab="studio"]').click();
    assert.equal((await lees()).label, 'Plek toevoegen');
    await page.locator('[data-lw-primary]').click();
    assert.equal((await lees()).label, 'Bekijk en bevestig');
    assert.deepEqual((await lees()).gebreken, []);
    await page.locator('#lwClose').click();
    assert.equal((await lees()).label, 'Plek toevoegen');
    await page.locator('[data-lw-tab="plans"]').click();
    assert.equal((await lees()).label, 'Vernieuwen');
  } finally { await browser.close(); }
});

test('DS-hoofdactie volgt verborgen toestand en modaliteit; legacy-verhuizing blijft leesbaar', { skip: geenBrowser(pw) }, async () => {
  const browser = await pw.chromium.launch(browserOpties(pw));
  const page = await browser.newPage();
  try {
    await page.setContent('<html data-ds="1"><body><section id="login"><button data-hoofdactie>Inloggen</button></section><dialog><button data-hoofdactie>Bevestigen</button></dialog></body></html>');
    await page.addScriptTag({ content: bron('shared/edge/blikveld-hoofdactie.js') });
    const lees = () => page.evaluate(() => RTGEdgeBlikveldHoofdactie.lees(window));
    assert.equal((await lees()).label, 'Inloggen');
    await page.evaluate(() => document.querySelector('#login').hidden = true);
    assert.equal((await lees()).label, null);
    await page.evaluate(() => { document.querySelector('#login').hidden = false; document.querySelector('dialog').showModal(); });
    assert.equal((await lees()).label, 'Bevestigen');
    assert.deepEqual((await lees()).gebreken, []);
    await page.evaluate(() => document.querySelector('dialog button').disabled = true);
    assert.equal((await lees()).label, null, 'geen achtergrondactie tijdens een lopende bevestiging');
    await page.evaluate(() => document.querySelector('dialog').close());
    assert.equal((await lees()).label, 'Inloggen');
    await page.evaluate(() => { document.querySelector('#login').hidden = true; document.documentElement.removeAttribute('data-ds'); document.querySelector('dialog').remove(); });
    assert.equal((await lees()).label, 'Inloggen', 'legacy kan de aangewezen knop naar zijn dichte blad verhuizen');
  } finally { await browser.close(); }
});

test('beide werkvloeren publiceren de inlog alleen vóór de dienst en na afmelden', { skip: geenBrowser(pw) }, async () => {
  const browser = await pw.chromium.launch(browserOpties(pw));
  try {
    for (const naam of ['luchthaven', 'marechaussee']) {
      const page = await browser.newPage();
      await page.route('http://fixture.test/**', r => r.fulfill({ contentType: 'text/html', body: html('apps/' + naam + '.html') }));
      await page.goto('http://fixture.test/');
      await page.evaluate(() => {
        window.fetch = async pad => ({ ok: true, status: 200, json: async () => pad.endsWith('/roster') ? { staff: [{ id: 1, name: 'Fixture', role: 'ops' }] } : { token: 'fixture-only' } });
      });
      await page.addScriptTag({ content: bron('shared/edge/blikveld-hoofdactie.js') });
      await page.addScriptTag({ content: bron('apps/werkvloer.js') });
      await page.evaluate(() => RTGWerk.dienst({ code: 'FIXTURE', start() { window.started = true; } }));
      const label = () => page.evaluate(() => RTGEdgeBlikveldHoofdactie.lees(window).label);
      assert.equal(await label(), 'Inloggen');
      await page.locator('#pin').fill('1234');
      await page.locator('#loginGo').click();
      await page.waitForFunction(() => window.started);
      assert.equal(await label(), null);
      await page.locator('#wissel').click();
      assert.equal(await label(), 'Inloggen');
      await page.close();
    }
  } finally { await browser.close(); }
});

test('Reisboek: toegang, lege reis, documenten en volgende stap hebben eigen hoofdactie', { skip: geenBrowser(pw) }, async () => {
  const browser = await pw.chromium.launch(browserOpties(pw));
  const page = await browser.newPage();
  try {
    await page.setContent('<html data-ds="1"><body><main id="main"><nav class="ds-tabs"></nav><div id="inhoud"></div></main></body></html>');
    await page.addScriptTag({ content: bron('shared/edge/blikveld-hoofdactie.js') });
    await page.addScriptTag({ content: bron('apps/reisboek-documenten.js') });
    await page.addScriptTag({ content: bron('apps/reisboek-momenten.js') });
    await page.evaluate(() => {
      window.fetch = async () => ({ ok: true, json: async () => ({ gids: { wat: 'Reisboek: fixture' } }) });
      window.c = { $: s => document.querySelector(s), $$: s => [...document.querySelectorAll(s)], esc: x => String(x || ''),
        boek: () => ({ reizen: [] }), actieveReis: () => null, actieveBoekreis: () => null,
        tijdlijn: () => [], volgende: () => null, bindBeheer() {}, periode: () => '', korteDatum: () => '' };
    });
    const toon = async stand => { await page.evaluate(s => RTGReisboekMomenten[s](window.c), stand); return page.evaluate(() => RTGEdgeBlikveldHoofdactie.lees(window)); };
    assert.equal((await toon('inlog')).label, 'Naar de app');
    assert.equal((await toon('deur')).label, 'Lees de toegangsregels in Het Huis');
    await page.waitForFunction(() => document.querySelector('#inhoud h2').textContent === 'Reisboek');
    assert.equal((await page.evaluate(() => RTGEdgeBlikveldHoofdactie.lees(window))).label, 'Lees de toegangsregels in Het Huis');
    assert.equal((await toon('vandaag')).label, 'Voeg een reis toe');
    assert.equal((await toon('documenten')).label, 'Voeg een document toe');
    await page.evaluate(() => { c.actieveReis = () => ({ bestemming: 'Fixture' }); c.volgende = () => ({ link: '/apps/hotels.html', actie: 'mijn verblijf', titel: 'Verblijf' }); });
    const result = await toon('vandaag');
    assert.equal(result.label, 'Open mijn verblijf');
    assert.deepEqual(result.gebreken, []);
  } finally { await browser.close(); }
});
