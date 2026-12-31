/* RTG Werk OS in een echte browser: de leerlus van begin tot eind. Een storing wordt een les, de les
   een voorstel, het besluit een nieuwe versie van het artikel, en wie dat artikel later opent ziet
   waarom het zo is. Elke stap gaat langs het scherm en wordt daarna bij de server nagekeken.
   Draai los: node --test test/werkleren.e2e.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper');
const pw = laadPlaywright(), skip = geenBrowser(pw), fouten = [];
let srv, browser, page, ik, lidToken, storing;
const roep = (pad, body, tok) => fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json',
  ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: JSON.stringify(body || {}) }).then(r => r.json());
const api = (pad, body) => roep('/api/bedrijf' + pad, { ...ik, ...body }, lidToken);
const kaart = id => page.locator('.kaart', { has: page.locator('#' + id) }).last();
async function vul(id, velden) {
  const k = kaart(id);
  for (const [naam, waarde] of Object.entries(velden)) {
    const v = k.getByLabel(naam, { exact: true });
    if (await v.evaluate(e => e.tagName) !== 'SELECT') { await v.fill(waarde); continue; }
    await v.locator('option', { hasText: waarde }).first().waitFor({ state: 'attached' });
    await v.selectOption({ label: await v.locator('option', { hasText: waarde }).first().textContent() });
  }
}
async function druk(id, route) {
  const [r] = await Promise.all([page.waitForResponse('**' + route), page.click('#' + id)]);
  return { status: r.status(), body: await r.json() };
}
async function naar(module) { await page.selectOption('#mKeuze', module); await page.locator('#mActie button').first().waitFor(); }
const LES = '#doe-loop-incident-observe'.slice(1), INBOX = 'doe-api-loop-observation-inbox';

test.before(async () => {
  if (skip) return;
  srv = await startServer({ env: { SMTP_URL: '', RTG_AI_UIT: '1' } });
  const w = await roep('/api/bedrijf/werkruimte/maak', { naam: 'Bakkerij', land: 'NL' }), beheer = { werkruimte: w.werkruimte, beheerToken: w.beheerToken };
  const l = await roep('/api/bedrijf/lid/aanmeld', { werkruimte: w.werkruimte, naam: 'Dina' });
  await roep('/api/bedrijf/lid/besluit', { ...beheer, lidId: l.lidId, akkoord: true });
  await roep('/api/bedrijf/lid/rollen', { ...beheer, lidId: l.lidId, rollen: ['directie', 'service'] });
  lidToken = (await roep('/api/auth/register', { name: 'Dina', email: 'dina@x.nl', phone: '0612345649', password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' })).token;
  ik = { werkruimte: w.werkruimte, lidToken: l.lidToken };
  await api('/kennis/schrijf', { titel: 'Oven starten', tekst: 'Zet de oven aan.', soort: 'procedure' });
  await api('/kennis/schrijf', { titel: 'Bij stroomuitval', tekst: 'Bel de elektricien.', soort: 'runbook' });
  storing = (await api('/storing/meld', { wat: 'Oven viel uit', ernst: 'uitval' })).storing;
  browser = await pw.chromium.launch(browserOpties(pw));
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', reducedMotion: 'reduce', locale: 'nl-NL' });
  await ctx.addInitScript(o => { for (const k in o) localStorage.setItem(k, o[k]); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, { rtg_werk_sessie: JSON.stringify(ik), rtg_member_token: lidToken });
  page = await ctx.newPage(); letOpFouten(page, fouten); page.setDefaultTimeout(15000);
});
test.after(async () => { if (browser) await browser.close(); if (srv) stop(srv.child); });

test('zonder gekoppeld RTG-account zegt het scherm waarom, en blijft de werkruimte open', { skip }, async () => {
  await page.goto(srv.base + '/apps/werk.html#doe=werk.doe-api-loop-observation-inbox', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(id => document.activeElement && document.activeElement.id === id, INBOX);
  const verzoek = page.waitForRequest('**/api/loop/observation/inbox');
  await page.click('#' + INBOX);
  assert.equal(JSON.stringify((await verzoek).postDataJSON()).includes(ik.lidToken), false, 'de werkruimtesleutel gaat niet mee naar de lus');
  await page.locator('#melding', { hasText: /WorkOS/ }).waitFor();
  assert.ok(await page.locator('#inhoud').isVisible(), 'een weigering van de lus logt u niet uit');
  assert.ok((await api('/lid/koppel', {})).ok);
  await page.reload({ waitUntil: 'domcontentloaded' });
});

test('van storing naar les, en van les naar een voorstel', { skip }, async () => {
  await page.waitForFunction(id => document.activeElement && document.activeElement.id === id, INBOX);
  await vul(LES, { 'De les in één zin': 'Eerst de groep controleren' });
  await page.click('#' + LES);
  await page.locator('#melding', { hasText: 'Wanneer zag u dit?' }).waitFor();
  await vul(LES, { Storing: 'Oven viel uit', 'Wat gebeurde er en waarom': 'De groep was overbelast.', 'Wanneer zag u dit': new Date().toISOString().slice(0, 10), 'Bij draaiboek (optioneel)': 'Bij stroomuitval' });
  const r = await druk(LES, '/api/bedrijf/loop/incident/observe');
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.observation.subjectRef.id, storing.id);
  await page.locator('#mLijst', { hasText: 'Eerst de groep controleren' }).waitFor();
  for (const artikel of ['Oven starten', 'Bij stroomuitval']) {
    await druk(INBOX, '/api/loop/observation/inbox');
    const les = page.locator('[data-les]').first();
    await les.getByRole('button', { name: 'Voorstel indienen' }).click();
    await page.locator('#melding', { hasText: 'Schrijf op wat u ervan verwacht' }).waitFor();
    await les.locator('option', { hasText: artikel }).waitFor({ state: 'attached' });
    await les.getByLabel('Welk artikel moet anders').selectOption({ label: artikel + ' · versie 1' });
    await les.getByLabel('Wat verwacht u ervan').fill('Geen uitval meer bij ' + artikel); await les.getByLabel('Waaraan merkt u dat het werkt').fill('Een maand zonder uitval');
    await les.getByRole('button', { name: 'Voorstel indienen' }).click();
    await page.getByText('Het voorstel staat bij Besluiten').first().waitFor();
  }
});

test('pas na een aangenomen besluit krijgt het artikel een nieuwe versie', { skip }, async () => {
  const lijst = (await api('/besluiten')).besluiten;
  assert.equal(lijst.length, 2);
  assert.deepEqual(lijst.map(b => b.wijzigt.type).sort(), ['procedure', 'runbook']);
  await naar('leren');
  await kaart('doe-loop-procedure-change').getByText('nog niets vastgelegd').first().waitFor({ state: 'attached' });
  const over = new Date(Date.now() + 40 * 864e5).toISOString().slice(0, 10);
  for (const b of lijst) {
    await api('/besluit/stemronde', { besluitId: b.id }); await api('/besluit/stem', { besluitId: b.id, stem: 'voor' });
    assert.equal((await api('/besluit/sluit', { besluitId: b.id, evalueerOp: over })).besluit.status, 'aangenomen');
  }
  await naar('projecten'); await naar('leren');
  for (const [soort, titel] of [['procedure', 'Oven starten'], ['runbook', 'Bij stroomuitval']]) {
    const id = 'doe-loop-' + soort + '-change';
    await vul(id, { 'Aangenomen besluit': 'Naar aanleiding van', Titel: titel, 'De nieuwe tekst': 'Controleer eerst de groep.' });
    const r = await druk(id, '/api/bedrijf/loop/' + soort + '/change');
    assert.equal(r.status, 200, JSON.stringify(r.body));
    await page.locator('#melding', { hasText: 'gelukt' }).waitFor(); await naar('projecten'); await naar('leren');
  }
  const nu = (await api('/kennis/zoek', {})).artikelen;
  assert.deepEqual(nu.map(a => a.titel + ' v' + a.versie).sort(), ['Bij stroomuitval v2', 'Oven starten v2']);
});

test('wie het artikel later opent ziet de les, en zegt of die van nut is', { skip }, async () => {
  const id = 'doe-api-loop-recall-present';
  await vul(id, { Artikel: 'Oven starten' });
  assert.equal((await druk(id, '/api/loop/recall/present')).body.recall.candidates.length, 1);
  await kaart(id).getByText('Naar aanleiding van: Eerst de groep controleren').waitFor();
  const [r] = await Promise.all([page.waitForResponse('**/api/loop/recall/disposition'), kaart(id).getByRole('button', { name: 'Ik gebruik dit' }).click()]);
  assert.equal(r.status(), 200);
  await kaart(id).getByText('Uw oordeel is vastgelegd').waitFor();
  await druk('doe-api-loop-proof', '/api/loop/proof');
  await kaart('doe-api-loop-proof').getByText('compleet en ongewijzigd').waitFor();
  assert.equal(await kaart('doe-api-loop-proof').locator('.item').count(), 2);
});

test('nakijken of het hielp, en een les intrekken', { skip }, async () => {
  await vul(LES, { Storing: 'Oven viel uit', 'De les in één zin': 'Het hielp', 'Wat gebeurde er en waarom': 'Een maand zonder uitval.', 'Wanneer zag u dit': new Date().toISOString().slice(0, 10),
    'Controleert deze wijziging (optioneel)': 'Oven starten, versie 2', 'Hielp die wijziging (optioneel)': 'Ja' });
  const r = await druk(LES, '/api/bedrijf/loop/incident/observe');
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.observation.assessment, 'improved');
  await naar('projecten'); await naar('leren');
  const id = 'doe-loop-incident-lifecycle';
  await vul(id, { Les: 'Eerst de groep controleren', Hoe: 'Verwijderen', Waarom: 'Staat er dubbel in' });
  assert.equal((await druk(id, '/api/bedrijf/loop/incident/lifecycle')).status, 200);
  await page.waitForFunction(() => !document.getElementById('mLijst').textContent.includes('Eerst de groep controleren') && document.getElementById('mLijst').textContent.includes('Het hielp'));
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2), 'niets duwt het scherm open');
  assert.deepEqual(fouten.filter(f => !/40[0-9]/.test(f)), []);
});
