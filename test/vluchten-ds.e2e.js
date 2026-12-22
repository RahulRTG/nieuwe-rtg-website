/* RTG Vluchten op het RTG Design System: het bewijs uit TRAVELOS-MIGRATIE.md
   par. 3, in een echte browser tegen een echte server.

   Wat deze toets eist, en waarom elk punt:
     1. er is geen stijlblad actief buiten /ds/ en /fonts/, ook niet in de
        stijlbundel; de ds-poort van de basis klopt en de Edge staat;
     2. de kernhandeling slaagt tegen de echte luchthavenkern: een lid met de
        paspoortstrook (de echte preconditie, test/reisagenda.test.js) kiest
        een vlucht van het bord, checkt in met een koffer en ziet de
        instapkaart als Detail met de eenmalige code; de server heeft de
        boeking ingecheckt;
     3. persoonlijk vliegen is een aanvraag: Operations bevestigt persoonlijk,
        dus de charter staat er niet als bevestigd;
     4. op 390, 820 en 1440 px loopt niets horizontaal over, en in het
        Arabisch staat dir="rtl" zonder overloop.
   Zet RTG_DS_BEELDEN=<map> om de schermafbeeldingen te bewaren. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, letOpFouten, maakBetaaldRtgTestaccount } = require('./helper');
const { decodeer, PAD } = require('../server/middleware/stijlbundel-rij');

const pw = laadPlaywright(), skip = geenBrowser(pw);
const BEELDEN = process.env.RTG_DS_BEELDEN || '';
let srv, browser, token, lucht, vluchtId, dataDir;

async function post(url, data, auth = token) {
  const r = await fetch(srv.base + url, { method: 'POST', headers: { 'Content-Type': 'application/json',
    ...(auth ? { Authorization: 'Bearer ' + auth } : {}) }, body: JSON.stringify(data || {}) });
  const body = await r.json(); assert.equal(r.status, 200, url + ': ' + JSON.stringify(body)); return body;
}
async function open(breedte, hoogte, taal = 'nl', pad = '') {
  const ctx = await browser.newContext({ viewport: { width: breedte, height: hoogte }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  await ctx.addInitScript(([t, l]) => { localStorage.setItem('rtg_lang', l); localStorage.setItem('rtg_cookieinfo_v1', '1');
    localStorage.setItem('rtg_member_token', t); }, [token, taal]);
  const page = await ctx.newPage();
  const fouten = letOpFouten(page, []);
  await page.goto(srv.base + '/apps/vluchten.html' + pad, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.ds-edge__balk [data-ds-edge="rahul"]');
  await page.waitForSelector('#inhoud .ds-kaart, #inhoud .ds-status');
  await page.evaluate(() => document.fonts.ready);
  return { ctx, page, fouten };
}
async function beeld(page, naam) {
  if (!BEELDEN) return;
  fs.mkdirSync(BEELDEN, { recursive: true });
  await page.screenshot({ path: path.join(BEELDEN, 'vluchten-' + naam + '.png') });
}
async function bladen(page) {
  const hrefs = await page.evaluate(() => [...document.styleSheets].map(s => s.href).filter(Boolean));
  const uit = [];
  for (const h of hrefs) {
    const u = new URL(h);
    if (u.pathname === PAD) uit.push(...decodeer(u.searchParams.get('f')));
    else uit.push(u.pathname);
  }
  return uit;
}

test.before(async () => {
  if (skip) return;
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-vluchten-ds-'));
  srv = await startServer({ env: { SMTP_URL: '', RTG_AI_UIT: '1', RTG_DATA_DIR: dataDir } });
  browser = await pw.chromium.launch(browserOpties(pw));
  const now = Date.now();
  token = (await post('/api/auth/register', { name: 'Vlucht Lid', email: 'vlucht-' + now + '@e.test',
    phone: '06' + String(now).slice(-8), password: 'geheim123', geboortedatum: '1980-01-01', tier: 'rtg', pasApp: 'rtg' }, null)).token;
  maakBetaaldRtgTestaccount(dataDir, 'vlucht-' + now + '@e.test');
  /* Een vlucht boeken eist de paspoortstrook (gegevenspoort, soort 'vlucht'). */
  await post('/api/onboarding/paspoort', { nummer: 'NX7654321', vervaldatum: '2033-01-01', nationaliteit: 'Nederlandse', geboortedatum: '1980-01-01' });
  const rooster = await post('/api/supplier/roster', { code: 'LUCHT' }, null);
  const manager = (rooster.staff || []).find(s => s.role === 'manager');
  lucht = (await post('/api/supplier/login', { code: 'LUCHT', staffId: manager && manager.id, pin: '1234' }, null)).token;
  const morgen = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  vluchtId = (await post('/api/lucht/vlucht/maak', { nummer: 'RT977', bestemming: 'Lissabon', datum: morgen, tijd: '10:40' }, lucht)).vlucht.id;
  await post('/api/lucht/vlucht/status', { id: vluchtId, status: 'inchecken' }, lucht);
});
test.after(async () => {
  try { if (browser) await browser.close(); }
  finally { if (srv) await stop(srv.child); if (dataDir) fs.rmSync(dataDir, { recursive: true, force: true }); }
});

test('alleen het Design System: geen erfenisblad, de ds-poort klopt, de Edge staat', { skip }, async () => {
  const { ctx, page, fouten } = await open(390, 844);
  const lijst = await bladen(page);
  assert.ok(lijst.includes('/ds/rtg-ds.css'), 'het Design System is geladen');
  for (const b of lijst) assert.ok(/^\/(ds|fonts)\//.test(b), 'erfenisblad actief op een gemigreerd scherm: ' + b);
  const contract = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'public', 'ds', 'contract.json'), 'utf8'));
  const scripts = await page.evaluate(() => [...document.scripts].map(s => s.src && new URL(s.src).pathname).filter(Boolean));
  for (const dicht of contract.dsPoort['public/shared/basis.js']) {
    assert.ok(!scripts.includes(dicht) && !lijst.includes(dicht), dicht + ' laadt op een ds-scherm terwijl de ds-poort hem dicht noemt');
  }
  assert.equal(await page.locator('html[data-ds]').count(), 1);
  const edge = await page.locator('.ds-edge__balk > *').evaluateAll(x => x.map(e => e.textContent.trim() || e.getAttribute('aria-label')));
  assert.deepEqual(edge, ['Home', 'Werelden', 'Persoonlijk commandocentrum', 'Acties', 'Menu']);
  await page.locator('[data-ds-edge="acties"]').click();
  assert.match(await page.locator('#dsEdgeBlad').textContent(), /Mijn reizen/, 'Acties toont de handelingen van dit scherm');
  await page.keyboard.press('Escape');
  assert.deepEqual(fouten, []);
  await ctx.close();
});

test('een vlucht kiezen, inchecken en de instapkaart zien, tegen de echte luchthavenkern', { skip }, async () => {
  const { ctx, page, fouten } = await open(390, 844);
  /* Het datumveld staat op de eerste dag van het bord; leeg is: elke dag. */
  await page.locator('#vliegDatum').fill('');
  await page.locator('#vliegDatum').dispatchEvent('change');
  await page.locator('#vliegNaar').fill('rt977');
  await page.waitForFunction(() => document.querySelector('#vluchtAantal').textContent === '1 vlucht');
  await beeld(page, '390');
  await page.locator('[data-boek="' + vluchtId + '"]').click();
  await page.waitForFunction(() => /Inchecken kan zodra/.test(document.querySelector('#melding').textContent));
  const mijn = await fetch(srv.base + '/api/member/vluchten/mijn', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: '{}' }).then(r => r.json());
  assert.equal(mijn.boekingen.length, 1, 'de server heeft de boeking');
  await page.locator('[data-t="mijn"]').click();
  await page.waitForSelector('[data-in]');
  await page.locator('[data-kof]').selectOption('1');
  await page.locator('[data-in]').click();
  await page.waitForSelector('[data-instapkaart] [data-pass-code]');
  assert.equal(await page.locator('body').getAttribute('data-ds-schermtype'), 'detail', 'de instapkaart is een Detail');
  assert.equal(await page.locator('[data-instapkaart] .ds-detail__beeld').count(), 1, 'met groot beeld');
  assert.match(await page.locator('[data-instapkaart]').textContent(), /alleen in dit browsertabblad/);
  assert.ok(await page.locator('[data-intrek]').isVisible(), 'de code is in te trekken');
  await beeld(page, '390-instapkaart');
  const na = await fetch(srv.base + '/api/member/vluchten/mijn', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: '{}' }).then(r => r.json());
  assert.equal(na.boekingen[0].status, 'ingecheckt');
  assert.equal(na.boekingen[0].koffers.length, 1);
  assert.deepEqual(fouten, []);
  await ctx.close();
});

test('een order maken, reisvragen lezen, een voorstel zien en pas daarna wijzigen', { skip }, async () => {
  const over = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  const ids = [];
  for (const [nummer, n, prijs] of [['RT981', 9, 12900], ['RT982', 10, 14900]]) {
    const v = (await post('/api/lucht/vlucht/maak', { nummer, bestemming: 'Porto', datum: over(n), tijd: '08:15' }, lucht)).vlucht;
    await post('/api/lucht/verkoop/zet', { id: v.id, stoelen: 6, prijs }, lucht);
    ids.push(v.id);
  }
  const { ctx, page, fouten } = await open(390, 844);
  await page.locator('[data-boek="' + ids[0] + '"]').evaluate(b => b.click());
  await page.locator('#orAantal').selectOption('2');
  assert.match(await page.locator('#orTotaal').textContent(), /258,00/);
  assert.match(await page.locator('#inhoud').textContent(), /niets afgerekend/);
  await beeld(page, '390-order');
  await page.locator('#orMaak').click();
  await page.waitForSelector('[data-order]');
  assert.match(await page.locator('[data-order]').textContent(), /2 reizigers/);
  assert.match(await page.locator('#inhoud').textContent(), /reiziger 2/, 'de tweede boeking is herkenbaar');
  await page.locator('[data-info]').filter({ hasText: 'RT981' }).click();
  await page.waitForSelector('[data-reisinfo]');
  assert.equal(await page.locator('[data-reisinfo] article').count(), 6);
  assert.match(await page.locator('[data-reisinfo]').textContent(), /Weten we nog niet/);
  await beeld(page, '390-reisinfo');
  await page.locator('#infoTerug').click();
  await page.locator('[data-or-wens="verplaats"]').click();
  await page.waitForSelector('[data-or-ja]');
  const voorstel = await page.locator('[data-order]').textContent();
  assert.match(voorstel, /nog niets gewijzigd/); assert.match(voorstel, /298,00/);
  await beeld(page, '390-voorstel');
  assert.equal((await post('/api/member/vluchten/orders', {}, token)).orders[0].versie, 1);
  await page.locator('[data-or-ja]').click();
  await page.waitForFunction(() => /RT982/.test((document.querySelector('[data-order]') || {}).textContent || ''));
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'geen zijwaarts schuiven');
  await beeld(page, '390-orders');
  assert.deepEqual(fouten, []);
  await ctx.close();
});

test('een retour met overstap zoeken, kiezen op een aanbeveling en in een keer boeken', { skip }, async () => {
  const over = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10), E = { stoelen: 9, airline: 'Demo Lucht', terugDeel: 50 }, p = (label, m) => Object.assign({ label, lat: 45, lng: 5 }, m);
  const bord = async (b, z) => { const v = (await post('/api/lucht/vlucht/maak', b, lucht)).vlucht; await post('/api/lucht/verkoop/zet', { ...E, ...z, id: v.id }, lucht); };
  await bord({ nummer: 'RO1', bestemming: 'Parijs', datum: over(20), tijd: '09:00' }, { prijs: 8000, aankomst: p('Charles de Gaulle', { minuten: 90 }) });
  await bord({ nummer: 'RO9', bestemming: 'Oslo', datum: over(20), tijd: '10:00' }, { prijs: 40000, aankomst: p('Gardermoen', { minuten: 180 }) });
  await bord({ nummer: 'RO4', soort: 'aankomst', bestemming: 'RTG Airport', datum: over(24), tijd: '18:00' }, { prijs: 11000, vertrek: p('Gardermoen', { plaats: 'Oslo', minuten: 180 }) });
  const been = (nummer, d, tijd, vanaf, airline) => post('/api/lucht/elders/maak', { ...E, airline, nummer, bestemming: 'Oslo', datum: over(d), tijd, prijs: 9000, vertrek: p(vanaf, { plaats: 'Parijs' }), aankomst: p('Gardermoen', { minuten: 120 }) }, lucht);
  await been('RO2', 20, '12:30', 'Charles de Gaulle', 'Demo Lucht'); await been('RO3', 21, '09:00', 'Orly', 'Andere Demo');
  const { ctx, page, fouten } = await open(390, 844);
  await page.locator('#rzStart').click(); await page.waitForSelector('#rzZoek');
  await page.locator('#rzNaar').selectOption('Oslo'); await page.locator('#rzHeen').fill(over(20)); await page.locator('#rzTerug').fill(over(24)); await page.locator('#rzAantal').selectOption('2');
  await page.locator('#rzZoek').click(); await page.waitForSelector('[data-route]');
  assert.match(await page.locator('#rzUit').textContent(), /Goedkoopst/); assert.match(await page.locator('#rzUit').textContent(), /Snelst/);
  const goedkoop = page.locator('[data-route]').filter({ hasText: 'Goedkoopst' }); await goedkoop.locator('summary').click();
  assert.match(await goedkoop.textContent(), /Overstap in Parijs.*Beschermd.*koffer gaat meestal door/); await goedkoop.scrollIntoViewIfNeeded(); await beeld(page, '390-routes');
  await goedkoop.locator('[data-rz-kies]').click(); await page.waitForSelector('[data-rz-kant="terug"]');
  // de terugreis is opnieuw gezocht bij deze heenreis, en terug naar de heenreis kan altijd
  assert.equal(await page.locator('[data-rz-enkel]').count(), 1); await page.locator('[data-rz-heen]').click(); await page.waitForSelector('[data-rz-kant="heen"]');
  await page.locator('[data-route]').filter({ hasText: 'Goedkoopst' }).locator('[data-rz-kies]').click(); await page.waitForSelector('[data-rz-kant="terug"]');
  await page.locator('[data-route] [data-rz-kies]').first().click(); await page.waitForSelector('[data-geheel]');
  assert.equal(await page.locator('#rzHeel').count(), 0, 'de hele reis kan nog niet met een terugreis erbij');
  assert.match(await page.locator('[data-geheel]').textContent(), /560,00/); await beeld(page, '390-geheel');
  await page.locator('#rzBoek').click(); const vak = page.locator('[data-order]').filter({ hasText: 'Oslo en terug' }); await vak.waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'geen zijwaarts schuiven'); await vak.scrollIntoViewIfNeeded(); await beeld(page, '390-retour');
  assert.match(await page.locator('[data-reis]').filter({ hasText: 'RO1' }).textContent(), /Terug met RO4/);
  await vak.locator('[data-or-wens="terug-weg"]').click(); await page.waitForSelector('[data-or-ja]');
  assert.match(await page.locator('[data-order]').filter({ hasText: 'Voorstel' }).textContent(), /krijgt u . 110,00 terug; niet terug: . 110,00/); await beeld(page, '390-terugweg');
  await page.locator('[data-or-nee]').click(); await page.waitForSelector('[data-order]');
  assert.deepEqual(fouten, []); await ctx.close();
});

test('de hele reis in een keer, regelen op de bestemming, en een dag later met een akkoord', { skip }, async () => {
  const over = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10), ids = [];
  const inlog = async code => { const m = (await post('/api/supplier/roster', { code }, null)).staff.find(x => x.role === 'manager'); return (await post('/api/supplier/login', { code, staffId: m.id, pin: '1234' }, null)).token; };
  const club = await inlog('NACHT');
  const e = (await post('/api/supplier/event', { action: 'add', event: { name: 'Nacht aan zee', date: over(13), time: '23:00', capacity: 40 } }, club)).events[0];
  await post('/api/supplier/event', { action: 'publish', id: e.id }, club);
  for (const [nummer, n] of [['RT991', 12], ['RT992', 13]]) {
    const v = (await post('/api/lucht/vlucht/maak', { nummer, bestemming: 'Ibiza', datum: over(n), tijd: '13:00' }, lucht)).vlucht;
    await post('/api/lucht/verkoop/zet', { id: v.id, stoelen: 6, prijs: 9900, aankomst: { label: 'Luchthaven Ibiza', lat: 38.873, lng: 1.373, minuten: 90 } }, lucht);
    ids.push(v.id);
  }
  const segur = await inlog('SEGUR'), codenaam = (await post('/api/state')).state.user.codename;
  await post('/api/supplier/reispolis/uitnodigen', { codenaam, van: over(0), tot: over(60) }, segur);
  const { ctx, page, fouten } = await open(390, 844);
  await page.locator('[data-boek="' + ids[0] + '"]').evaluate(b => b.click());
  await page.locator('#orHeel').click();
  await page.waitForSelector('[data-heelreis]');
  await page.locator('#hrVan').selectOption({ label: 'Sal de Mar' });
  await page.locator('#hrNaar').selectOption({ label: 'Aguamarina Ibiza' });
  await page.locator('#hrAantal').selectOption('2');
  await page.locator('#hrPlan').click();
  await page.waitForSelector('#hrBoek');
  await page.locator('[data-hr="voor"]').selectOption('taxi'); await page.locator('[data-hr="na"]').selectOption('taxi');
  await page.locator('#hrTotaal').scrollIntoViewIfNeeded(); await beeld(page, '390-heelreis');
  await page.locator('#hrBoek').click();
  await page.waitForSelector('[data-heel]');
  assert.match(await page.locator('[data-heel]').textContent(), /wacht op een chauffeur/);
  await page.locator('[data-heel]').scrollIntoViewIfNeeded(); await beeld(page, '390-heelreis-mijn');
  const best = page.locator('[data-best]').filter({ hasText: 'Ibiza' });
  await best.locator('[data-best-ja]').click();
  await page.waitForSelector('[data-aanbod]');
  const tekst = await page.locator('[data-aanbod]').textContent();
  assert.match(tekst, /Nacht aan zee/); assert.match(tekst, /Garden kamer/); assert.match(tekst, /Vip-shopping.*Stylingafspraak/, 'de winkel biedt het zelf aan'); assert.doesNotMatch(tekst, /Sunset Session(?!s)|Cabine/, 'geen voorbeeldavond en geen spa-cabine als slaapkamer');
  await page.getByLabel('Nacht aan zee', { exact: true }).check(); await page.getByLabel('Garden kamer', { exact: true }).check();
  await page.locator('[data-ab-ja]').click();
  await page.waitForFunction(() => /gastenlijst/.test(document.querySelector('[data-aanbod]').textContent) && /Aangevraagd/.test(document.querySelector('[data-aanbod]').textContent));
  await page.locator('[data-aanbod]').scrollIntoViewIfNeeded(); await beeld(page, '390-aanbod');
  const vak = page.locator('[data-order]').filter({ hasText: 'RT991' });
  // de verzekeraar: koppelen, eerst zien wat er weggaat, dan pas sturen
  await page.locator('[data-pol-ja]').click();
  const reis = page.locator('[data-reis]').filter({ hasText: 'RT991' });
  await reis.locator('[data-pol-vraag]').click();
  await page.waitForSelector('[data-pol-stuur]');
  const mee = await reis.locator('[data-pol-lijst]').textContent();
  assert.match(mee, /Dit sturen we naar Segur Advies/); assert.doesNotMatch(mee, /Garden kamer/);
  assert.match(await reis.textContent(), /Reisnummer RTG-R-[0-9A-F]{10}.*wacht op bevestiging.*Garden kamer/s);
  await reis.scrollIntoViewIfNeeded(); await beeld(page, '390-reisoverzicht');
  await page.locator('[data-pol-stuur]').scrollIntoViewIfNeeded(); await beeld(page, '390-polisvraag');
  await page.locator('[data-pol-stuur]').click();
  await page.waitForFunction(() => /Uw vraag ligt bij de verzekeraar/.test(document.body.textContent));
  // op het scherm van de verzekeraar antwoordt een medewerker
  const zaak = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
  await zaak.addInitScript(k => { localStorage.setItem('rtg_sup_token', k); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, segur);
  const balie = await zaak.newPage(), balieFouten = letOpFouten(balie, []);
  await balie.goto(srv.base + '/apps/leverancier.html', { waitUntil: 'domcontentloaded' });
  await balie.waitForSelector('[data-rpv]', { state: 'attached' });
  if (!(await balie.locator('[data-rpv]').isVisible())) await balie.locator('[data-tab="polis"]').first().evaluate(b => b.click());
  await balie.locator('[data-rpv]').scrollIntoViewIfNeeded(); await beeld(balie, '1280-verzekeraar');
  for (const d of ['vlucht', 'rit', 'verblijf']) await balie.locator('[data-rpd="' + d + '"]').check();
  await balie.locator('[data-rpm]').fill('200'); await balie.locator('[data-rpt]').fill('Extra kosten tot 200 euro.');
  await balie.locator('[data-rpja]').click();
  await balie.waitForFunction(() => /beantwoord/.test(document.querySelector('[data-rpv]').textContent));
  assert.deepEqual(balieFouten, []); await zaak.close();
  await vak.locator('[data-or-naar]').selectOption(ids[1]);
  await vak.locator('[data-or-wens="verplaats"]').click();
  await page.waitForSelector('[data-gevolg="gaat-mee"]');
  const g = await page.locator('[data-gevolg="gaat-mee"]').textContent();
  assert.match(g, /Garden kamer/); assert.match(g, /Taxi/);
  assert.match(await page.locator('body').textContent(), /De verzekeraar zegt € [0-9,]+ toe; u betaalt zelf/);
  await page.locator('[data-gevolg="gaat-mee"]').scrollIntoViewIfNeeded(); await beeld(page, '390-gevolgen');
  await page.locator('[data-or-ja]').click();
  await page.waitForFunction(() => /Aangevraagd/.test(document.querySelector('#melding').textContent));
  const kamers = (await post('/api/verblijf/mijn')).verblijven.filter(v => v.status === 'aangevraagd');
  assert.deepEqual(kamers.map(v => v.aankomst).sort(), [over(12), over(13)], 'de oude blijft tot de nieuwe bevestigd is');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'geen zijwaarts schuiven');
  assert.deepEqual(fouten, []);
  await ctx.close();
});

test('persoonlijk vliegen is een aanvraag die Operations bevestigt', { skip }, async () => {
  const { ctx, page, fouten } = await open(390, 844, 'nl', '?view=charter');
  await page.waitForSelector('#chVraag');
  assert.equal(await page.locator('body').getAttribute('data-ds-schermtype'), 'taak');
  await page.locator('[name="chSoort"][value="helikopter"]').check();
  await page.locator('#chBest').fill('Texel');
  await beeld(page, '390-charter');
  await page.locator('#chVraag').click();
  await page.waitForFunction(() => /Operations bevestigt persoonlijk/.test(document.querySelector('#melding').textContent));
  await page.waitForSelector('#inhoud .ds-lijst__rij');
  assert.doesNotMatch(await page.locator('#inhoud .ds-lijst').textContent(), /bevestigd/, 'een aanvraag is geen bevestiging');
  assert.deepEqual(fouten, []);
  await ctx.close();
});

for (const [naam, w, h, taal] of [['820', 820, 1180, 'nl'], ['1440', 1440, 900, 'nl'], ['390-ar', 390, 844, 'ar']]) {
  test('geen horizontale overloop op ' + naam, { skip }, async () => {
    const { ctx, page, fouten } = await open(w, h, taal);
    if (taal === 'ar') await page.waitForFunction(() => document.documentElement.dir === 'rtl');
    const maat = await page.evaluate(() => ({ breed: document.documentElement.scrollWidth, venster: innerWidth }));
    assert.ok(maat.breed <= maat.venster, 'scrollWidth ' + maat.breed + ' > ' + maat.venster);
    await beeld(page, naam);
    assert.deepEqual(fouten, []);
    await ctx.close();
  });
}
