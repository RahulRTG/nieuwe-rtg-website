/* RTG Werk OS in een echte browser: kiezen op naam in plaats van een id overtypen, een
   vraag die op het scherm antwoordt, iemand uit dienst zetten, en Rahul die u naar een
   formulier brengt dat pas bestaat als zijn module openstaat.
   Draai los: node --test test/werkhandelingen.e2e.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper');
const pw = laadPlaywright();
test('Werk OS: kiezen op naam, antwoord in beeld, uit dienst en de weg via Rahul', { skip: geenBrowser(pw) }, async () => {
  const srv = await startServer({ env: { SMTP_URL: '', RTG_AI_UIT: '1' } });
  const browser = await pw.chromium.launch(browserOpties(pw)), fouten = [];
  try {
    const api = (pad, body) => fetch(srv.base + '/api/bedrijf' + pad, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json());
    const w = await api('/werkruimte/maak', { naam: 'Alfa', land: 'NL' }), beheer = { werkruimte: w.werkruimte, beheerToken: w.beheerToken };
    const nieuw = async (naam, rollen) => { const l = await api('/lid/aanmeld', { werkruimte: w.werkruimte, naam });
      await api('/lid/besluit', { ...beheer, lidId: l.lidId, akkoord: true }); await api('/lid/rollen', { ...beheer, lidId: l.lidId, rollen }); return l; };
    const l = await nieuw('Dina', ['directie']), wim = await nieuw('Wim', ['medewerker']);
    const ik = { werkruimte: w.werkruimte, lidToken: l.lidToken };
    const p = (await api('/project/maak', { ...ik, naam: 'Uitrol Utrecht' })).project;
    await api('/ticket/maak', { ...ik, onderwerp: 'Kassa doet het niet', prioriteit: 'hoog' });
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', reducedMotion: 'reduce', locale: 'nl-NL' });
    await ctx.addInitScript(s => { localStorage.setItem('rtg_werk_sessie', s); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, JSON.stringify(ik));
    const page = await ctx.newPage(); letOpFouten(page, fouten); page.setDefaultTimeout(20000);

    /* De weg die Rahul, de Edge en de widgets gebruiken: de vaste naam van de handeling. */
    const schreef = []; page.on('request', r => { if (/\/project\/(risico|mijlpaal)$/.test(r.url())) schreef.push(r.url()); });
    await page.goto(srv.base + '/apps/werk.html#doe=werk.doe-project-risico', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'doe-project-risico');
    assert.deepEqual(schreef, [], 'hij brengt u erheen en drukt niet op de knop');

    const kaart = id => page.locator('.kaart', { has: page.locator('#' + id) }).last();
    await kaart('doe-project-risico').getByLabel('Project').selectOption({ label: 'Uitrol Utrecht · loopt · Dina' });
    await kaart('doe-project-risico').getByLabel('Welk risico').fill('Vergunning te laat');
    await kaart('doe-project-risico').getByLabel('Wat doen we eraan').fill('Vooroverleg met de gemeente');
    await Promise.all([page.waitForResponse('**/api/bedrijf/project/risico'), page.click('#doe-project-risico')]);
    await page.waitForFunction(() => /loopt/.test((document.querySelector('[id$="_projectId"][data-type="project"] option:nth-child(2)') || {}).textContent));
    await kaart('doe-project-waarom').getByLabel('Project').selectOption(p.id);
    await page.click('#doe-project-waarom');
    await kaart('doe-project-waarom').getByText('Risico: Vergunning te laat').waitFor();

    /* Een lange naam in een lijst duwt het formulier op de telefoon niet uit beeld. */
    const maat = await page.evaluate(() => ({ vak: document.getElementById('mActie').getBoundingClientRect().right, scherm: innerWidth,
      smalst: Math.min(...[...document.querySelectorAll('#mActie [data-kies]')].map(x => x.offsetWidth)) }));
    assert.ok(maat.vak <= maat.scherm && maat.smalst > 180, JSON.stringify(maat));

    /* Een lijst die een ander veld volgt: eerst de soort, dan welke. */
    await api('/besluit/maak', { ...ik, titel: 'Kassa vervangen', onderbouwing: 'Hij valt vaak uit' });
    await page.selectOption('#mKeuze', 'besluit');
    const raakt = kaart('doe-besluit-raakt');
    await raakt.getByLabel('Besluit').selectOption({ index: 1 });
    await raakt.getByLabel('Soort').selectOption('ticket');
    await raakt.getByLabel('Welke').selectOption({ label: 'Kassa doet het niet · open · hoog' });
    const [antwoord] = await Promise.all([page.waitForResponse('**/api/bedrijf/besluit/raakt'), page.click('#doe-besluit-raakt')]);
    assert.equal(antwoord.status(), 200);

    /* Uit dienst: het beheer staat in Dagelijks werk, bij Team. */
    await page.evaluate(s => { RTGWerk.bewaar(s); RTGWerk.poort(); RTGWerkStart.laad(); }, beheer);
    await page.evaluate(() => document.getElementById('tabStart').click());
    await page.locator('[data-pr-open="team"] > summary').click();
    await page.locator('[data-pr-team]').click();
    await page.locator('#prTeam summary', { hasText: 'Wim' }).click();
    const f = page.locator('[data-pr-uitdienst="' + wim.lidId + '"]');
    await f.getByLabel('Waarom eindigt dit').fill('Contract liep af');
    await f.getByLabel(/Ik weet zeker dat Wim/).check();
    await f.getByRole('button', { name: 'Uit dienst zetten' }).click();
    await page.locator('#prTeam summary', { hasText: 'Wim · uit dienst' }).waitFor();
    assert.match((await api('/start', { werkruimte: w.werkruimte, lidToken: wim.lidToken })).error, /uit dienst|lid-token/);
    assert.deepEqual(fouten, []);
  } finally { await browser.close(); stop(srv.child); }
});
