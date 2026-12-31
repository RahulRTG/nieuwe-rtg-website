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
        Arabisch staat dir="rtl" zonder overloop;
     5. een antwoord dat te laat komt, komt nooit over de laatste keuze van het
        lid heen. De toets houdt het antwoord zelf vast (houdVast), dus de
        volgorde staat vast en hangt niet van de klok af;
     6. weet het scherm niet of iets gelukt is, dan zegt het dat, en maakt nog
        eens tikken nergens twee van.
   Zet RTG_DS_BEELDEN=<map> om de schermafbeeldingen te bewaren. */
'use strict';
const { edgeUit } = require('./lib/edge-uit');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, letOpFouten, maakBetaaldRtgTestaccount, volgVerzoeken, wachtOpRust } = require('./helper');
const { houdVast } = require('./lib/ds-toets');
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
  await volgVerzoeken(page);
  await page.goto(srv.base + '/apps/vluchten.html' + pad, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.ds-edge__balk [data-ds-edge="rahul"]', { state: 'attached' });
  await page.waitForSelector('#inhoud .ds-kaart, #inhoud .ds-status');
  await page.evaluate(() => document.fonts.ready);
  return { ctx, page, fouten };
}
/* Stil: er loopt geen verzoek meer en het scherm verandert niet meer. */
const rust = page => wachtOpRust(page, '#inhoud', { rondes: 2 });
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
  await edgeUit(page); await page.locator('[data-ds-edge="acties"]').click();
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
  const nu = Date.now(), over = n => new Date(nu + n * 86400000).toISOString().slice(0, 10);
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
  const nu = Date.now(), over = n => new Date(nu + n * 86400000).toISOString().slice(0, 10), E = { stoelen: 9, airline: 'Demo Lucht', terugDeel: 50 }, p = (label, m) => Object.assign({ label, lat: 45, lng: 5 }, m);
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
  const nu = Date.now(), over = n => new Date(nu + n * 86400000).toISOString().slice(0, 10), ids = [];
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
  await page.locator('#orAantal').selectOption('2');
  await page.locator('#orHeel').click();
  await page.waitForSelector('[data-heelreis]');
  assert.equal(await page.locator('#hrAantal').inputValue(), '2', 'wie met zijn tweeen koos, begint hier niet opnieuw met een');
  await page.locator('#hrVan').selectOption({ label: 'Sal de Mar' });
  await page.locator('#hrNaar').selectOption({ label: 'Aguamarina Ibiza' });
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
  await page.getByLabel(/^Nacht aan zee bij /).check(); await page.getByLabel(/^Garden kamer bij /).check();
  await page.locator('[data-ab-ja]').click();
  await page.waitForFunction(() => /gastenlijst/.test(document.querySelector('[data-aanbod]').textContent) && /Aangevraagd/.test(document.querySelector('[data-aanbod]').textContent));
  await page.locator('[data-aanbod]').scrollIntoViewIfNeeded(); await beeld(page, '390-aanbod');
  const vak = page.locator('[data-order]').filter({ hasText: 'RT991' });
  // de verzekeraar: koppelen, eerst zien wat er weggaat, dan pas sturen
  assert.match(await page.locator('[data-polissen]').textContent(), /Hij ziet wat u hem zelf voorlegt\. Daarna ziet hij ook welke van die vluchten u kiest, en dat uw reis is veranderd of geannuleerd\./);
  await page.locator('[data-pol-ja]').click();
  const reis = page.locator('[data-reis]').filter({ hasText: 'RT991' });
  await reis.locator('[data-pol-vraag]').click();
  await page.waitForSelector('[data-pol-stuur]');
  const mee = await reis.locator('[data-pol-lijst]').textContent();
  assert.match(mee, /Dit sturen we naar Segur Advies/); assert.doesNotMatch(mee, /Garden kamer/); assert.match(mee, /welke van deze vluchten u kiest/);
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
  await balie.waitForSelector('[data-rpv^="pv_"]', { state: 'attached' });   // de vraag van het lid; het koppelvak heeft een eigen naam
  if (!(await balie.locator('[data-rpv^="pv_"]').isVisible())) await balie.locator('[data-tab="polis"]').first().evaluate(b => b.click());
  await balie.locator('[data-rpv^="pv_"]').scrollIntoViewIfNeeded(); await beeld(balie, '1280-verzekeraar');
  const zeg = async () => { for (const d of ['vlucht', 'rit', 'verblijf']) await balie.locator('[data-rpd="' + d + '"]').check();
    await balie.locator('[data-rpm]').fill('60'); await balie.locator('[data-rpt]').fill('Extra kosten tot 60 euro.'); await balie.locator('[data-rpja]').click(); };
  // de airline verhoogt de prijs: het antwoord gaat niet door, en het lid vraagt het opnieuw
  await post('/api/lucht/verkoop/zet', { id: ids[1], stoelen: 6, prijs: 14900 }, lucht);
  await zeg(); await balie.waitForFunction(() => /niet meer actueel: de reis of de prijs is veranderd/.test(document.querySelector('[data-rpv^="pv_"]').textContent));
  await reis.getByRole('button', { name: 'Is er iets veranderd? Vraag het opnieuw' }).click(); await page.waitForSelector('[data-pol-stuur]');
  assert.match(await reis.locator('[data-pol-lijst]').textContent(), /Extra kosten €.100,00 \(vlucht €.100,00\).*komen uit de verkoop van de vlucht, de annuleervoorwaarden van de ritten en de kamerprijzen/s);
  await page.locator('[data-pol-stuur]').click(); await page.waitForFunction(() => /Uw vraag ligt bij de verzekeraar.*Extra kosten €.100,00/s.test(document.body.textContent) && !document.querySelector('[data-pol-stuur]'));
  await balie.reload({ waitUntil: 'domcontentloaded' }); await balie.waitForSelector('[data-rpja]', { state: 'attached' });
  if (!(await balie.locator('[data-rpja]').isVisible())) await balie.locator('[data-tab="polis"]').first().evaluate(b => b.click());
  await zeg(); await balie.waitForFunction(() => /beantwoord/.test(document.querySelector('[data-rpv^="pv_"]').textContent));
  assert.deepEqual(balieFouten, []); await zaak.close();
  await vak.locator('[data-or-naar]').selectOption(ids[1]);
  await vak.locator('[data-or-wens="verplaats"]').click();
  await page.waitForSelector('[data-gevolg="gaat-mee"]');
  const g = await page.locator('[data-gevolg="gaat-mee"]').textContent();
  assert.match(g, /Garden kamer/); assert.match(g, /Taxi/);
  assert.match(await page.locator('[data-gevolg="nakijken"]').textContent(), /De verzekeraar zegt € 60,00 toe; u betaalt zelf € 40,00\..*De verzekeraar schrijft: Extra kosten tot 60 euro\./, 'wat het lid zelf betaalt staat bij nakijken');
  await page.locator('[data-gevolg="gaat-mee"]').scrollIntoViewIfNeeded(); await beeld(page, '390-gevolgen');
  await page.locator('[data-or-ja]').click();
  await page.waitForFunction(() => /Aangevraagd/.test(document.querySelector('#melding').textContent));
  const kamers = (await post('/api/verblijf/mijn')).verblijven.filter(v => v.status === 'aangevraagd');
  assert.deepEqual(kamers.map(v => v.aankomst).sort(), [over(12), over(13)], 'de oude blijft tot de nieuwe bevestigd is');
  // beide partijen zien wat het lid koos, en de zaak ziet geen sleutel van RTG
  await page.waitForFunction(() => /U koos een voorgelegde vlucht.*Gekozen · Heen · RT992.*Vergoed €.60,00 · u betaalt zelf €.40,00/s.test(document.body.textContent));
  await page.locator('[data-polis-uit]').filter({ hasText: 'Gekozen' }).scrollIntoViewIfNeeded(); await beeld(page, '390-polisgekozen');
  const kant = await post('/api/supplier/reispolis', {}, segur); assert.deepEqual([kant.kpi.opgelost, kant.kpi.toegezegd, JSON.stringify(kant).includes(ids[1])], [1, 6000, false]);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'geen zijwaarts schuiven');
  assert.deepEqual(fouten, []);
  await ctx.close();
});

test('snel wisselen, een laat antwoord en een reiziger minder: het scherm blijft kloppen', { skip }, async () => {
  const nu = Date.now(), over = n => new Date(nu + n * 86400000).toISOString().slice(0, 10);
  const v = (await post('/api/lucht/vlucht/maak', { nummer: 'RT995', bestemming: 'Bergen', datum: over(15), tijd: '09:00' }, lucht)).vlucht;
  await post('/api/lucht/verkoop/zet', { id: v.id, stoelen: 6, prijs: 7000 }, lucht);
  const { kenmerk } = (await post('/api/member/vluchten/bord', {})).vluchten.find(x => x.id === v.id).verkoop;
  await post('/api/member/vluchten/order/maak', { id: v.id, aantal: 3, prijs: 7000, kenmerk, idem: 'wissel-1' });
  const { ctx, page, fouten } = await open(390, 844), orders = await houdVast(page, '/api/member/vluchten/orders'), overzicht = await houdVast(page, '/api/member/reisoverzicht');
  const naar = t => page.locator('[data-t="' + t + '"]').click(), bord = async () => { await naar('bord'); await page.waitForSelector('#rzStart'); };
  const leeg = async wat => { await rust(page); assert.equal(await page.locator('[data-order], [data-reis], [data-best]').count(), 0, wat); };
  /* van Mijn reizen meteen terug naar het bord: daar komt niets van Mijn reizen bij, ook niet als alleen het overzicht nog onderweg was */
  await naar('mijn'); let laat = await orders.volgende(); await bord(); await laat.continue(); await leeg('geen orders op het bord');
  await naar('mijn'); await (await orders.volgende()).continue(); laat = await overzicht.volgende(); await bord(); await laat.continue(); await leeg('geen reizen op het bord');
  /* twee keer op Mijn reizen: elke order een keer, ook als het eerste antwoord het laatst komt */
  await naar('mijn'); laat = await orders.volgende(); await naar('mijn'); await (await orders.volgende()).continue(); await (await overzicht.volgende()).continue(); await laat.continue(); await rust(page);
  const kaart = page.locator('[data-order]').filter({ hasText: 'RT995' }); await kaart.waitFor(); await page.waitForSelector('[data-reis]'); assert.equal(await kaart.count(), 1);
  const dubbel = () => page.evaluate(() => { const ids = [...document.querySelectorAll('[id]')].map(x => x.id); return ids.filter((x, i) => ids.indexOf(x) !== i); }); assert.deepEqual(await dubbel(), []);
  /* de knoppen werken al terwijl het overzicht nog laadt */
  await bord(); await naar('mijn'); await (await orders.volgende()).continue(); await kaart.waitFor(); laat = await overzicht.volgende();
  assert.equal(await page.locator('[data-reis]').count(), 0, 'het overzicht is er nog niet'); await kaart.locator('[data-or-nr]').selectOption('2'); await kaart.locator('[data-or-wens="reiziger-weg"]').click();
  await page.waitForSelector('[data-or-ja]'); orders.los(); overzicht.los(); await page.locator('[data-or-ja]').click(); await page.waitForFunction(() => /De reiziger is afgemeld\./.test(document.querySelector('#melding').textContent));
  await laat.continue(); await rust(page); assert.equal(await page.locator('[data-reis]').filter({ hasText: 'RT995' }).count(), 1, 'het late overzicht komt er niet nog eens bij');
  assert.equal((await post('/api/member/vluchten/mijn')).boekingen.filter(b => b.vlucht.nummer === 'RT995').length, 2, 'wie is afgemeld, heeft ook geen instapkaart meer');
  assert.deepEqual(fouten, []); await ctx.close();
});

test('kiest u snel iets anders, dan telt uw laatste keuze; bij een losse terugreis en een onbekende tijdzone staat het erbij', { skip }, async () => {
  const nu = Date.now(), over = n => new Date(nu + n * 86400000).toISOString().slice(0, 10), E = { stoelen: 9, terugDeel: 50 }, haven = m => ({ label: 'Malmo Sturup', lat: 45, lng: 5, minuten: 90, ...m });
  const bord = async (b, z) => { const v = (await post('/api/lucht/vlucht/maak', b, lucht)).vlucht; await post('/api/lucht/verkoop/zet', { ...E, ...z, id: v.id }, lucht); return v.id; };
  const terug = (nummer, tijd, airline, prijs) => bord({ nummer, soort: 'aankomst', bestemming: 'RTG Airport', datum: over(34), tijd }, { prijs, airline, vertrek: haven({ plaats: 'Malmo' }) });
  await bord({ nummer: 'KO1', bestemming: 'Malmo', datum: over(30), tijd: '08:00' }, { prijs: 9000, airline: 'Demo Lucht', aankomst: haven() }); await bord({ nummer: 'KO2', bestemming: 'Malmo', datum: over(30), tijd: '15:00' }, { prijs: 25000, airline: 'Demo Lucht', aankomst: haven() });
  await terug('KO4', '18:00', 'Demo Lucht', 11000); const los = await terug('KO5', '20:00', 'Andere Demo', 12000);
  const { ctx, page, fouten } = await open(390, 844); await page.locator('#rzStart').click(); await page.waitForSelector('#rzZoek');
  await page.locator('#rzNaar').selectOption('Malmo'); await page.locator('#rzHeen').fill(over(30)); await page.locator('#rzTerug').fill(over(34)); await page.locator('#rzZoek').click(); await page.waitForSelector('[data-route]');
  /* het antwoord op de eerste keuze komt het laatst: dat komt niet meer over de tweede heen */
  const zoek = await houdVast(page, '/api/member/vluchten/zoek');
  const kies = async nr => { const b = page.locator('[data-rz-kies][aria-label*="' + nr + '"]'); if (!(await b.isVisible())) await page.locator('#rzUit details > summary.ds-kaart__titel').click(); await b.click(); };
  const heen = async () => (await page.locator('#rzUit').textContent()).match(/Uw heenreis: [^€]*€\s?([\d,]+)/)[1];
  await kies('KO1'); const laat = await zoek.volgende(); await kies('KO2'); await (await zoek.volgende()).continue(); await page.waitForSelector('[data-rz-kant="terug"]'); assert.equal(await heen(), '250,00');
  await laat.continue(); await rust(page); assert.equal(await heen(), '250,00', 'het late antwoord hoort bij een keuze die u niet meer heeft'); zoek.los();
  /* bij elke route staat of hij bij de heenreis hoort */
  const route = nr => page.locator('[data-route]').filter({ has: page.locator('[data-rz-kies][aria-label*="' + nr + '"]') }), LOS = /Hoort niet bij uw heenreis\. Mist u deze terugreis doordat u te laat landt, dan betaalt u zelf een nieuwe\./;
  assert.match(await route('KO5').textContent(), LOS); assert.doesNotMatch(await route('KO4').textContent(), LOS); assert.match(await route('KO4').textContent(), /\(NL-tijd\)/); await beeld(page, '390-losse-terugreis');
  await kies('KO4'); await page.waitForSelector('[data-geheel]'); assert.doesNotMatch(await page.locator('[data-geheel]').textContent(), /betaalt u zelf een nieuwe/); await page.locator('#rzBoek').click();
  const vak = page.locator('[data-order]').filter({ hasText: 'Malmo en terug' }); await vak.waitFor(); assert.match(await vak.textContent(), /15:00 · 1 reiziger/, 'van RTG Airport kennen we de tijd wel');
  /* een andere terugreis: eerst leest u wat er verandert, en dat hij los is */
  await vak.locator('[data-or-naar="terug"]').selectOption(los); await vak.locator('[data-or-wens="verplaats"][data-richting="terug"]').click(); await page.waitForSelector('[data-or-ja]');
  const voorstel = page.locator('[data-order]').filter({ hasText: 'Voorstel' }); assert.match(await voorstel.textContent(), /KO5 op [^.]* om 18:30 \(NL-tijd\)/); assert.match(await voorstel.textContent(), /Uw heenreis en deze terugreis horen niet bij elkaar/); assert.match(await voorstel.textContent(), /krijgt u voor deze terugreis volgens de voorwaarden zeker €\s?60,00 terug; nu is dat €\s?55,00\./, 'het bedrag gaat alleen over de terugreis');
  assert.equal(await page.evaluate(() => document.activeElement.classList.contains('ds-kaart__titel') && !!document.activeElement.closest('[data-order]')), true, 'het lezen begint bij het voorstel en niet bij de knop'); await voorstel.scrollIntoViewIfNeeded(); await beeld(page, '390-voorstel-los');
  assert.deepEqual(fouten, []); await ctx.close();
});

test('een plan voor de hele reis dat nog laadt, hoort niet meer bij een ander aantal reizigers of een andere reis', { skip }, async () => {
  const dag = new Date(Date.now() + 33 * 86400000).toISOString().slice(0, 10), id = (await post('/api/lucht/vlucht/maak', { nummer: 'PI1', bestemming: 'Ibiza', datum: dag, tijd: '13:00' }, lucht)).vlucht.id;
  await post('/api/lucht/verkoop/zet', { id, stoelen: 9, prijs: 9900, aankomst: { label: 'Luchthaven Ibiza', lat: 38.873, lng: 1.373, minuten: 90 } }, lucht);
  const { ctx, page, fouten } = await open(390, 844), heel = async () => { await page.locator('#rzStart').click(); await page.waitForSelector('#rzZoek'); await page.locator('#rzNaar').selectOption('Ibiza'); await page.locator('#rzHeen').fill(dag); await page.locator('#rzZoek').click(); await page.locator('[data-rz-kies][aria-label*="PI1"]').click(); await page.locator('#rzHeel').click(); await page.waitForSelector('[data-heelreis]'); };
  await heel(); await page.locator('#hrVan').selectOption({ label: 'Sal de Mar' }); await page.locator('#hrNaar').selectOption({ label: 'Aguamarina Ibiza' });
  const plan = await houdVast(page, '/api/mob/heelreis/plan'), boek = await houdVast(page, '/api/mob/heelreis/boek'), vraag = async () => { await page.locator('#hrPlan').click(); return plan.volgende(); };
  let laat = await vraag(); await page.locator('#hrAantal').selectOption('3'); await laat.continue(); await rust(page);
  assert.equal(await page.locator('#hrBoek').count(), 0, 'geen plan voor een reiziger onder drie reizigers'); await (await vraag()).continue(); await page.waitForSelector('#hrBoek'); assert.match(await page.locator('#hrUit').textContent(), /3 × €\s?99,00/, 'drie keer de vlucht');
  /* een boeking die mislukt terwijl er al een ander plan staat: die fout hoort niet onder het nieuwe plan */
  await page.locator('#hrBoek').click(); laat = await boek.volgende(); await page.locator('#hrTerug').click(); await heel(); await page.locator('#hrVan').selectOption({ label: 'Sal de Mar' }); await (await vraag()).continue(); await page.waitForSelector('#hrBoek');
  await laat.fulfill({ status: 409, json: { error: 'Op die vlucht is geen plaats meer voor iedereen.' } }); await page.waitForFunction(() => /geen plaats meer/.test(document.querySelector('#melding').textContent)); await rust(page);
  assert.match(await page.locator('#hrBetaal').textContent(), /oefenversie/); assert.doesNotMatch(await page.locator('#hrBetaal').textContent(), /geen plaats meer/, 'de uitleg over betalen van het nieuwe plan blijft staan');
  /* weggaan terwijl het laadt: geen fout, en niets over het nieuwe scherm heen */
  laat = await vraag(); await page.locator('[data-t="mijn"]').click(); await laat.continue(); await rust(page); assert.equal(await page.locator('[data-heelreis]').count(), 0);
  assert.deepEqual(fouten, []); await ctx.close();
});

test('een laat antwoord komt nooit over uw laatste keuze heen: voorstel, reisvraag, bord en aanbod', { skip }, async () => {
  const nu = Date.now(), over = n => new Date(nu + n * 86400000).toISOString().slice(0, 10), ids = [];
  for (const [nummer, n] of [['LA1', 17], ['LA2', 18]]) { ids.push((await post('/api/lucht/vlucht/maak', { nummer, bestemming: 'Trondheim', datum: over(n), tijd: '09:00' }, lucht)).vlucht.id); await post('/api/lucht/verkoop/zet', { id: ids.at(-1), stoelen: 9, prijs: 7000 }, lucht); }
  const { kenmerk } = (await post('/api/member/vluchten/bord', {})).vluchten.find(x => x.id === ids[0]).verkoop; await post('/api/member/vluchten/order/maak', { id: ids[0], aantal: 2, prijs: 7000, kenmerk, idem: 'laat-1' });
  const { ctx, page, fouten } = await open(390, 844, 'nl', '?view=mijn'), kaart = page.locator('[data-order]').filter({ hasText: 'LA1' }), wens = s => kaart.locator('[data-or-wens="' + s + '"]').click();
  const voorstel = await houdVast(page, '/api/member/vluchten/order/voorstel'), info = await houdVast(page, '/api/member/vluchten/reisinfo');
  const staat = async wat => { await rust(page); assert.deepEqual(await page.locator('[data-order]:has([data-or-ja]) .ds-kaart__titel').first().textContent(), 'De hele order annuleren', wat); };
  /* eerst een andere vlucht bekijken, daarna toch annuleren: u gaat akkoord met wat er staat */
  await kaart.waitFor(); await wens('verplaats'); let laat = await voorstel.volgende(); await wens('annuleer'); await (await voorstel.volgende()).continue(); await page.waitForSelector('[data-or-ja]'); await laat.continue(); await staat('het voorstel van uw laatste keuze');
  /* eerst een reisvraag openen, daarna annuleren */
  await page.locator('[data-or-nee]').click(); await kaart.waitFor(); await page.locator('[data-info]').filter({ hasText: 'LA1' }).click(); laat = await info.volgende(); await wens('annuleer'); await (await voorstel.volgende()).continue(); await page.waitForSelector('[data-or-ja]');
  await laat.continue(); await staat('de reisvraag komt er niet overheen'); assert.equal(await page.locator('[data-reisinfo]').count(), 0); voorstel.los(); info.los();
  /* wat u op de bestemming aanvinkte, hoort bij de lijst waarin het stond */
  const tafel = (code, titel) => ({ soort: 'tafel', code, titel, zaak: 'Zaak ' + code, datum: over(17), tijden: ['19:00'], regel: 'vraag', prijs: 0, link: '' }), lijsten = [[tafel('EEN', 'Tafel een'), tafel('TWEE', 'Tafel twee')], [tafel('DRIE', 'Tafel drie'), tafel('VIER', 'Tafel vier')]], gevraagd = [];
  await page.route('**/api/mob/heelreis/aanbod', r => r.fulfill({ json: { soorten: [{ label: 'Tafels', items: lijsten.shift() }], stil: [] } })); const reserveer = await houdVast(page, '/api/reserveer');
  await page.locator('[data-or-nee]').click(); await rust(page); const best = page.locator('[data-best]').filter({ hasText: 'Trondheim' }), door = async () => { const r = await reserveer.volgende(); gevraagd.push(r.request().postDataJSON().supplierCode); return r; };
  await best.locator('[data-best-ja]').click(); await page.getByLabel('Tafel een bij Zaak EEN').check(); await page.getByLabel('Tafel twee bij Zaak TWEE').check(); await page.locator('[data-ab-ja]').click(); laat = await door();
  await best.locator('[data-best-ja]').click(); await page.getByLabel('Tafel drie bij Zaak DRIE').waitFor(); await laat.fulfill({ json: { ok: true } }); await (await door()).fulfill({ status: 409, json: { error: 'Er is geen plaats.' } });
  await page.waitForFunction(() => /Zaak EEN: Aangevraagd.*Zaak TWEE: Niet gelukt: Er is geen plaats\./.test(document.querySelector('#melding').textContent)); await rust(page);
  assert.deepEqual(gevraagd, ['EEN', 'TWEE'], 'precies wat u aanvinkte'); assert.deepEqual(await page.locator('[data-abs]').allTextContents(), ['', ''], 'de nieuwe lijst zegt niets over de oude');
  /* het bord ververst terwijl u al een vlucht koos en reizigers invult */
  await page.locator('[data-t="bord"]').click(); await page.waitForSelector('#rzStart'); const bord = await houdVast(page, '/api/member/vluchten/bord'); await page.locator('[data-t="bord"]').click(); laat = await bord.volgende();
  await page.locator('[data-boek="' + ids[1] + '"]').evaluate(b => b.click()); await page.locator('#orAantal').selectOption('3'); await laat.continue(); await rust(page); assert.match(await page.locator('#orTotaal').textContent(), /210,00/, 'uw keuze en uw aantal blijven staan');
  assert.deepEqual(fouten, []); await ctx.close();
});

test('wordt er iets bewaard, dan blijft staan wat u intussen opende; en een scherm dat nog laadt laat niets ouds staan om op te tikken', { skip }, async () => {
  const nu = Date.now(), over = n => new Date(nu + n * 86400000).toISOString().slice(0, 10), ids = [], BORD = '/api/member/vluchten/bord';
  for (const [nummer, n] of [['WB1', 23], ['WB2', 24]]) { ids.push((await post('/api/lucht/vlucht/maak', { nummer, bestemming: 'Alesund', datum: over(n), tijd: '09:00' }, lucht)).vlucht.id); await post('/api/lucht/verkoop/zet', { id: ids.at(-1), stoelen: 9, prijs: 7000 }, lucht); }
  const { kenmerk } = (await post(BORD, {})).vluchten.find(x => x.id === ids[0]).verkoop; await post('/api/member/vluchten/order/maak', { id: ids[0], aantal: 1, prijs: 7000, kenmerk, idem: 'open-1' });
  const { ctx, page, fouten } = await open(390, 844, 'nl', '?view=mijn'), kaart = page.locator('[data-order]').filter({ hasText: 'WB1' }), tab = t => page.locator('[data-t="' + t + '"]').click(), meld = re => page.waitForFunction(x => new RegExp(x).test(document.querySelector('#melding').textContent), re);
  const kies = async () => { await page.waitForSelector('[data-boek="' + ids[1] + '"]', { state: 'attached' }); await page.locator('[data-boek="' + ids[1] + '"]').evaluate(b => b.click()); await page.locator('#orAantal').selectOption('3'); }, staat = async wat => { await rust(page); assert.match(await page.locator('#orTotaal').textContent(), /210,00/, wat); };
  /* een reisvraag die traag is, en daarna "Kijk wat er is": dat laatste blijft staan */
  await kaart.waitFor(); await page.route('**/api/mob/heelreis/aanbod', r => r.fulfill({ json: { soorten: [{ label: 'Tafels', items: [{ soort: 'tafel', code: 'EEN', titel: 'Tafel een', zaak: 'Zaak EEN', datum: over(23), tijden: ['19:00'], regel: 'vraag', prijs: 0, link: '' }] }], stil: [], personen: 1 } })); const info = await houdVast(page, '/api/member/vluchten/reisinfo');
  await page.locator('[data-info]').filter({ hasText: 'WB1' }).click(); let laat = await info.volgende(); const best = page.locator('[data-best]').filter({ hasText: 'Alesund' }); await best.locator('[data-best-ja]').click(); await best.locator('[data-aanbod]').waitFor();
  await laat.continue(); await rust(page); assert.deepEqual([await page.locator('[data-reisinfo]').count(), await best.locator('[data-aanbod]').count()], [0, 1]); info.los();
  /* een akkoord dat nog loopt, en intussen een andere vlucht gekozen */
  const wijzig = await houdVast(page, '/api/member/vluchten/order/wijzig'); await kaart.locator('[data-or-wens="annuleer"]').click(); await page.locator('[data-or-ja]').click(); laat = await wijzig.volgende();
  await tab('bord'); await kies(); await laat.continue(); await meld('Uw order is geannuleerd'); await staat('uw keuze blijft staan als het akkoord binnenkomt'); wijzig.los();
  /* hetzelfde bij een aanvraag voor persoonlijk vliegen */
  const charter = await houdVast(page, '/api/member/vluchten/charter'); await tab('charter'); await page.locator('#chBest').fill('Texel'); await page.locator('#chVraag').click(); laat = await charter.volgende();
  await tab('bord'); await kies(); await laat.continue(); await meld('Aangevraagd'); await staat('en bij een aanvraag'); charter.los();
  /* en bij een boeking: wie blijft kijken gaat naar Mijn reizen, wie al verder is blijft waar hij is */
  const maak = await houdVast(page, '/api/member/vluchten/order/maak'); await page.locator('#orMaak').click(); laat = await maak.volgende(); await tab('charter'); await page.locator('#chBest').fill('Vlieland'); await laat.continue(); await meld('Uw order staat klaar'); await rust(page);
  assert.equal(await page.locator('#chBest').inputValue(), 'Vlieland', 'en bij een boeking'); maak.los(); await tab('bord'); await kies();
  /* twee keer op Terug: alleen het laatste antwoord telt, en wat u daarna kiest blijft staan */
  const bord = await houdVast(page, BORD); for (let i = 0; i < 2; i++) await page.locator('#orTerug').click(); const [een, twee] = [await bord.volgende(), await bord.volgende()];
  const [eerste] = await Promise.all([page.waitForResponse(r => r.url().endsWith(BORD)), een.continue()]); await eerste.finished(); await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  assert.equal(await page.locator('#rzStart').count(), 0, 'nog geen bord dat zo weer wordt vervangen'); await twee.continue(); await kies(); await staat('na het laatste antwoord'); bord.los();
  /* een ander tabblad dat laadt: het oude bord is weg, dus er valt niets op te tikken */
  const mijn = await houdVast(page, '/api/member/vluchten/mijn'); await tab('bord'); await page.waitForSelector('#rzStart'); await tab('mijn'); laat = await mijn.volgende();
  assert.deepEqual([await page.locator('#rzStart').count(), (await page.locator('#inhoud').textContent()).trim()], [0, 'Laden…']); await laat.continue(); await kaart.first().waitFor(); mijn.los();
  assert.deepEqual(fouten, []); await ctx.close();
});

test('op Terug getikt en dan toch nog op het formulier dat er nog stond: het bord blijft staan, en er valt niets om', { skip }, async () => {
  const nu = Date.now(), over = n => new Date(nu + n * 86400000).toISOString().slice(0, 10), haven = { label: 'Luchthaven Ibiza', lat: 38.873, lng: 1.373, minuten: 90 }, E = { stoelen: 9, airline: 'Demo Lucht' };
  const maak = async (b, z) => { const { id } = (await post('/api/lucht/vlucht/maak', b, lucht)).vlucht; await post('/api/lucht/verkoop/zet', { ...E, ...z, id }, lucht); };
  await maak({ nummer: 'TT1', bestemming: 'Ibiza', datum: over(40), tijd: '13:00' }, { prijs: 9900, aankomst: haven }); await maak({ nummer: 'TT2', soort: 'aankomst', bestemming: 'RTG Airport', datum: over(43), tijd: '18:00' }, { prijs: 9900, vertrek: { ...haven, plaats: 'Ibiza' } });
  const { ctx, page, fouten } = await open(390, 844), kies = page.locator('[data-rz-kies][aria-label*="TT1"]');
  const vul = async terug => { await page.locator('#rzStart').click(); await page.waitForSelector('#rzZoek'); await page.locator('#rzNaar').selectOption('Ibiza'); await page.locator('#rzHeen').fill(over(40)); if (terug) await page.locator('#rzTerug').fill(over(43)); };
  /* eerst komt het bord binnen, daarna pas het antwoord op de laatste tik: daar is dan geen formulier meer voor */
  const toch = async (weg, tik, pad) => { const bord = await houdVast(page, '/api/member/vluchten/bord'), vraag = await houdVast(page, pad); await page.locator(weg).click(); const b = await bord.volgende(); await tik.click(); const laat = await vraag.volgende();
    await b.continue(); await page.waitForSelector('#rzStart'); await laat.continue(); await rust(page); assert.deepEqual([await page.locator('#vliegNaar').count(), fouten], [1, []], weg + ' en daarna ' + pad); bord.los(); vraag.los(); };
  await vul(); await toch('#rzWeg', page.locator('#rzZoek'), '/api/member/vluchten/zoek');
  await vul(true); await page.locator('#rzZoek').click(); await kies.waitFor(); await toch('#rzWeg', kies, '/api/member/vluchten/zoek');
  await vul(); await page.locator('#rzZoek').click(); await kies.click(); await page.locator('#rzHeel').click(); await page.waitForSelector('[data-heelreis]'); await toch('#hrTerug', page.locator('#hrPlan'), '/api/mob/heelreis/plan');
  await ctx.close();
});

test('valt het antwoord weg terwijl het al vastligt, dan vraagt het scherm het zelf nog eens en telt het een keer', { skip }, async () => {
  const dag = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10), ids = {};
  for (const [nummer, n] of [['WG1', 41], ['WG2', 42]]) { ids[nummer] = (await post('/api/lucht/vlucht/maak', { nummer, bestemming: 'Ibiza', datum: dag(n), tijd: '11:00' }, lucht)).vlucht.id;
    await post('/api/lucht/verkoop/zet', { id: ids[nummer], stoelen: 9, prijs: 9900, airline: 'Demo Lucht', terugDeel: 100, aankomst: { label: 'Luchthaven Ibiza', lat: 38.873, lng: 1.373, minuten: 90 } }, lucht); }
  const { ctx, page, fouten } = await open(390, 844), zegt = t => page.waitForFunction(x => document.querySelector('#melding').textContent.includes(x), t);
  /* De server doet zijn werk, maar het eerste antwoord komt niet aan of zegt dat de opslag botste. */
  const verlies = async (pad, { botst, keer = 1 } = {}) => { const sleutels = []; await page.route('**' + pad, async r => { sleutels.push(r.request().postDataJSON().idem); if (sleutels.length > keer) return r.continue();
    assert.equal((await r.fetch()).status(), 200, pad + ' ligt vast'); return botst ? r.fulfill({ status: 409, json: { error: 'Deze gegevens zijn intussen gewijzigd; laad opnieuw en probeer nogmaals.', reden: 'opslag-botsing' } }) : r.abort(); });
    return () => { assert.equal(sleutels.length, keer + 1, pad); assert.ok(sleutels[0]); assert.equal(new Set(sleutels).size, 1, 'dezelfde sleutel'); }; };
  const kies = async () => { await page.locator('#rzStart').click(); await page.waitForSelector('#rzZoek'); await page.locator('#rzNaar').selectOption('Ibiza'); await page.locator('#rzHeen').fill(dag(41)); await page.locator('#rzZoek').click(); await page.locator('[data-rz-kies][aria-label*="WG1"]').click(); };
  const boek = await verlies('/api/member/vluchten/order/maak'), kaart = page.locator('[data-order]').filter({ hasText: 'WG1' });
  await kies(); await page.locator('#rzBoek').click(); await zegt('Uw hele reis staat klaar.'); await kaart.waitFor(); boek();
  const wijzig = await verlies('/api/member/vluchten/order/wijzig', { botst: true }); await kaart.locator('[data-or-naar="heen"]').selectOption(ids.WG2); await kaart.locator('[data-or-wens="verplaats"]').click(); await page.locator('[data-or-ja]').click();
  await zegt('Uw vlucht is gewijzigd.'); wijzig();
  const heel = await verlies('/api/mob/heelreis/boek'); await page.locator('[data-t="bord"]').click(); await kies(); await page.locator('#rzHeel').click(); await page.waitForSelector('[data-heelreis]');
  await page.locator('#hrVan').selectOption({ label: 'Sal de Mar' }); await page.locator('#hrNaar').selectOption({ label: 'Aguamarina Ibiza' }); await page.locator('#hrPlan').click(); await page.waitForSelector('#hrBoek');
  await page.locator('[data-hr="voor"]').selectOption('taxi'); await page.locator('[data-hr="na"]').selectOption('taxi'); await page.locator('#hrBoek').click(); await zegt('Uw hele reis staat in RTG.'); heel();
  /* blijft het haperen, dan zeggen we dat we het niet weten; tikt u zelf nog eens, dan is dat nog steeds dezelfde aanvraag */
  const charter = await verlies('/api/member/vluchten/charter', { keer: 3 }); await page.locator('[data-t="charter"]').click(); await page.locator('#chBest').fill('Vlieland'); await page.locator('#chVraag').click(); await zegt('Kijk eerst of het gelukt is'); await page.locator('#chVraag').click(); await zegt('Aangevraagd ('); charter();
  /* en op de server: twee orders, waarvan een verzet, een hele reis en een aanvraag */
  const orders = (await post('/api/member/vluchten/orders')).orders.filter(o => /^WG/.test(o.vlucht.nummer)); assert.deepEqual(orders.map(o => [o.vlucht.nummer, o.versie, o.status]).sort(), [['WG1', 1, 'actief'], ['WG2', 2, 'actief']]);
  assert.equal((await post('/api/member/reisoverzicht')).reizen.filter(r => r.heel && r.datum === dag(41)).length, 1); assert.equal((await post('/api/member/vluchten/mijn')).charters.filter(c => c.bestemming === 'Vlieland').length, 1);
  assert.deepEqual(fouten, []); await ctx.close();
});

test('viel het antwoord op een aanvraag op uw bestemming weg, dan staat er niet dat het mislukte; nog eens tikken vraagt geen tweede aan en zegt niet dat hij nu is aangevraagd', { skip }, async () => {
  const dag = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10), v = (await post('/api/lucht/vlucht/maak', { nummer: 'AV1', bestemming: 'Ibiza', datum: dag(46), tijd: '11:00' }, lucht)).vlucht;
  await post('/api/lucht/verkoop/zet', { id: v.id, stoelen: 9, prijs: 9900, aankomst: { label: 'Luchthaven Ibiza', lat: 38.873, lng: 1.373, minuten: 90 } }, lucht); const { kenmerk } = (await post('/api/member/vluchten/bord')).vluchten.find(x => x.id === v.id).verkoop, { id } = (await post('/api/member/vluchten/order/maak', { id: v.id, aantal: 2, prijs: 9900, kenmerk, idem: 'av-1' })).order;
  const { ctx, page, fouten } = await open(390, 844, 'nl', '?view=mijn'), best = page.locator('[data-best="' + id + '"]'), lijst = best.locator('[data-aanbod]'), stand = async () => (await lijst.locator('[data-abs]').allTextContents()).filter(Boolean), ja = lijst.locator('[data-ab-ja]');
  await best.locator('[data-best-ja]').click(); await lijst.waitFor(); await lijst.getByLabel(/^Garden kamer bij /).check(); await lijst.getByLabel(/^Tafel voor 2 bij Sal de Mar/).first().check();
  /* De zaken krijgen de aanvraag, maar van de kamer komt het antwoord niet aan; de tafel is net weg. */
  const kamer = [], tafel = [], nu = async () => (await post('/api/verblijf/mijn')).verblijven.filter(x => x.aankomst === dag(46)); await page.route('**/api/verblijf', async r => { kamer.push(r.request().postDataJSON().idem); if (kamer.length > 1) return r.continue(); assert.equal((await r.fetch()).status(), 200); return r.abort(); });
  await page.route('**/api/reserveer', r => { tafel.push(r.request().postDataJSON().idem); return tafel.length > 1 ? r.continue() : r.fulfill({ status: 409, json: { error: 'Er is geen plaats.' } }); });
  const tik = async () => { await ja.click(); await page.waitForFunction(x => !document.querySelector('[data-best="' + x + '"] [data-ab-ja]').disabled, id); return stand(); };
  assert.deepEqual((await tik()).sort(), ['Er kwam geen antwoord. Misschien is het toch gelukt: kijk eerst bij Mijn reizen voordat u iets anders aanvraagt.', 'Niet gelukt: Er is geen plaats.'], 'we weten het niet, of het is echt een nee');
  /* De kamer loopt intussen niet meer. Nog eens tikken zegt dan niet dat hij is aangevraagd. */
  const [eerste, ...rest] = await nu(); assert.deepEqual([eerste.status, rest], ['aangevraagd', []]); await post('/api/verblijf/annuleer', { id: eerste.id });
  assert.deepEqual((await tik()).sort(), ['Aangevraagd; de zaak bevestigt.', 'Deze aanvraag deed u al. Kijk bij Mijn reizen hoe het ervoor staat.']); assert.deepEqual([kamer.length, new Set(kamer).size, tafel.length, new Set(tafel).size], [2, 1, 2, 2], 'dezelfde kamer houdt zijn sleutel; na een nee is het een nieuwe vraag');
  assert.deepEqual((await nu()).map(x => x.status), ['geannuleerd'], 'geen tweede kamer');
  await best.locator('[data-best-ja]').click(); await lijst.locator('[data-ab]:checked').first().waitFor({ state: 'detached' }); await lijst.getByLabel(/^Garden kamer bij /).check(); assert.deepEqual(await tik(), ['Aangevraagd; de zaak bevestigt.']); assert.deepEqual((await nu()).map(x => x.status).sort(), ['aangevraagd', 'geannuleerd'], 'wie hem opnieuw vraagt, krijgt een nieuwe aanvraag');
  assert.deepEqual(fouten, []); await ctx.close();
});

test('er is iets klaar terwijl een ander voorstel op uw akkoord wacht of u een nieuwe aanvraag invult: dat blijft staan', { skip }, async () => {
  const dag = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10), { ctx, page, fouten } = await open(390, 844), tab = x => page.locator('[data-t="' + x + '"]').click(), zegt = x => page.waitForFunction(y => document.querySelector('#melding').textContent.includes(y), x);
  for (const [nummer, n] of [['KL1', 47], ['KL2', 48]]) { const { id } = (await post('/api/lucht/vlucht/maak', { nummer, bestemming: 'Bodo', datum: dag(n), tijd: '09:00' }, lucht)).vlucht; await post('/api/lucht/verkoop/zet', { id, stoelen: 9, prijs: 7000 }, lucht);
    const { kenmerk } = (await post('/api/member/vluchten/bord')).vluchten.find(x => x.id === id).verkoop; await post('/api/member/vluchten/order/maak', { id, aantal: 2, prijs: 7000, kenmerk, idem: 'kl-' + n }); }
  await tab('mijn'); const kaart = nummer => page.locator('[data-order]').filter({ hasText: nummer }), alle = page.locator('[data-order]'); await kaart('KL1').waitFor(); await rust(page); const plek = await alle.evaluateAll(x => x.findIndex(k => /KL1/.test(k.textContent))), eerste = alle.nth(plek);
  const wijzig = await houdVast(page, '/api/member/vluchten/order/wijzig'); await eerste.locator('[data-or-wens="reiziger-weg"]').click(); await eerste.locator('[data-or-ja]').click(); const laat = await wijzig.volgende();
  await kaart('KL2').locator('[data-or-wens="annuleer"]').click(); const open2 = page.locator('[data-order]:has([data-or-ja]:not([disabled]))'); await open2.waitFor(); await laat.continue(); await zegt('De reiziger is afgemeld.'); await rust(page);
  assert.equal(await open2.locator('.ds-kaart__titel').first().textContent(), 'De hele order annuleren', 'uw voorstel staat er nog'); assert.deepEqual([(await eerste.textContent()).trim(), await page.locator('[data-or-ja]').count()], ['De reiziger is afgemeld.', 1], 'en het eerste is voorbij'); wijzig.los();
  await open2.locator('[data-or-nee]').click(); await kaart('KL1').waitFor(); assert.match(await kaart('KL1').textContent(), /1 reiziger ·/, 'daarna klopt alles weer');
  /* een aanvraag loopt nog; u ging even weg en vult de volgende al in */
  const charter = await houdVast(page, '/api/member/vluchten/charter'); await tab('charter'); await page.locator('#chBest').fill('Texel'); await page.locator('#chVraag').click(); const straks = await charter.volgende();
  await tab('bord'); await page.waitForSelector('#rzStart'); await tab('charter'); await page.waitForSelector('#chVraag'); await page.locator('#chBest').fill('Schiermonnikoog'); await straks.continue(); await zegt('Aangevraagd ('); await rust(page); assert.equal(await page.locator('#chBest').inputValue(), 'Schiermonnikoog'); charter.los();
  assert.deepEqual(fouten, []); await ctx.close();
});

test('vervoer dat bleef staan werkt u bij en een boeking die bleef hangen rondt u af; een laat antwoord laat staan wat u intussen opende', { skip }, async () => {
  const { ctx, page, fouten } = await open(390, 844), zegt = t => page.waitForFunction(x => document.querySelector('#melding').textContent.includes(x), t), tab = t => page.locator('[data-t="' + t + '"]').click(), dag = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  await post('/api/lucht/verkoop/zet', { id: (await post('/api/lucht/vlucht/maak', { nummer: 'VL1', bestemming: 'Porto', datum: dag(44), tijd: '09:00' }, lucht)).vlucht.id, stoelen: 9, prijs: 7000 }, lucht);   // anders valt er niets te zoeken
  const wat = { reizen: [{ orderId: 'or1', reisnummer: 'RTG-R-1', bestemming: 'Bergen', datum: dag(9), tel: { letOp: 1, wacht: 0, zelf: 0, vast: 0 }, bedrag: 0, betaald: 0, zonderBedrag: 0, heel: null, diensten: [{ signaal: 'let-op', soort: 'verblijf', titel: 'Kamer', stand: 'geweigerd', personen: 1, anders: [{ titel: 'Andere kamer', totaal: 9000, keuze: 'HUIS:k1', van: dag(9), tot: dag(10) }] }] }], stil: [],
    open: [{ id: 'hr1', titel: 'Reis naar Porto', uitleg: 'U annuleerde deze vlucht, maar uw vervoer staat er nog. Werk het bij; u ziet eerst wat dat kost.', pastNiet: true }, { id: 'hr2', titel: 'Reis naar Ibiza', uitleg: 'Deze boeking bleef hangen.', pastNiet: false }] };
  await page.route('**/api/member/reisoverzicht', r => r.fulfill({ json: wat }));
  await page.route('**/api/member/reispolis', r => r.fulfill({ json: { vragen: [], polissen: [{ id: 'p1', verzekeraar: 'Segur Advies', van: dag(0), tot: dag(60), status: 'gekoppeld' }, { id: 'p2', verzekeraar: 'Andere Polis', van: dag(0), tot: dag(60), status: 'uitgenodigd' }] } }));
  const gevolgen = { regels: [{ soort: 'rit', titel: 'Taxi', van: new Date(Date.now() + 86400000).toISOString(), uitkomst: 'gaat-mee', kosten: 1521, uitleg: 'RTG annuleert deze rit.' }], bijkomend: 1521 }, gevraagd = [];
  await page.route('**/api/mob/heelreis/bijwerken', r => { const b = r.request().postDataJSON(); gevraagd.push(b); return b.akkoord === undefined ? r.fulfill({ json: { ok: true, gevolgen } }) : r.fallback(); });
  await page.route('**/api/member/reispolis/vraag', r => (r.request().postDataJSON().akkoord ? r.fallback() : r.fulfill({ json: { ok: true, verzekeraar: 'Segur Advies', deelt: 'Uw codenaam.', reden: 'eigen-wens', waarde: 9000, waardeBron: 'uw reis', waardeMist: [], vorige: false, versie: 1, controle: 'c', opties: [] } })));
  const porto = page.locator('[data-heel="hr1"]'), ibiza = page.locator('[data-heel="hr2"]'), bergen = page.locator('[data-reis="or1"]');
  await tab('mijn'); await porto.waitFor(); assert.deepEqual([await porto.locator('[data-heel-los]').count(), await ibiza.locator('[data-heel-bij]').count()], [0, 0], 'elk zijn eigen knop'); await porto.scrollIntoViewIfNeeded(); await beeld(page, '390-openstaand');
  await porto.locator('[data-heel-bij]').click(); await porto.locator('[data-heel-ja]').waitFor(); assert.match(await porto.textContent(), /15,21/, 'eerst wat het kost'); assert.deepEqual(gevraagd, [{ id: 'hr1' }]);
  /* Het antwoord komt pas als u al iets anders opende: u leest het, en dat andere blijft staan. */
  const laat = async (pad, eerst, tik, json, tekst) => { await tab('mijn'); await porto.waitFor(); await rust(page); await eerst(); await tik.waitFor(); const vast = await houdVast(page, pad); await tik.click(); const r = await vast.volgende(), vraag = r.request().postDataJSON();
    await tab('bord'); await page.locator('#rzStart').click(); await page.waitForSelector('#rzZoek'); await r.fulfill({ json }); await zegt(tekst); await rust(page); assert.equal(await page.locator('#rzZoek').count(), 1, tekst); vast.los(); return vraag; };
  const blijft = 'De rest is losgelaten, uw vlucht niet. Voor deze vlucht is al ingecheckt.';
  assert.deepEqual(await laat('/api/mob/heelreis/bijwerken', () => porto.locator('[data-heel-bij]').click(), porto.locator('[data-heel-ja]'), { ok: true, verzet: 1, mislukt: [] }, 'Uw vervoer is bijgewerkt.'), { id: 'hr1', akkoord: 1521 });
  const niets = async () => {}; await laat('/api/mob/heelreis/loslaten', niets, ibiza.locator('[data-heel-los]'), { ok: true, id: 'hr2', blijft }, blijft);
  await laat('/api/verblijf', niets, bergen.locator('[data-anders]'), { ok: true }, 'Aangevraagd; de zaak bevestigt.');
  await laat('/api/verblijf', niets, bergen.locator('[data-anders]'), { ok: true, herhaald: true }, 'Deze aanvraag deed u al. Kijk bij Mijn reizen hoe het ervoor staat.');
  await laat('/api/member/reispolis/koppel', niets, page.locator('[data-pol-ja="p2"]'), { ok: true }, 'Uw reisverzekering is gekoppeld.');
  await laat('/api/member/reispolis/vraag', () => bergen.locator('[data-pol-vraag]').click(), bergen.locator('[data-pol-stuur]'), { ok: true }, 'Uw vraag is verstuurd.');
  await laat('/api/member/reispolis/vraag', niets, bergen.locator('[data-pol-vraag]'), { ok: true, vraag: { stand: 'open' } }, 'Er is niets veranderd sinds uw vraag.');
  /* Komt er geen antwoord, dan leest u dat, en daarna hoe het nu staat: het scherm haalt het opnieuw op. */
  const kwijt = async (pad, eerst, tik) => { await tab('mijn'); await porto.waitFor(); await rust(page); await eerst(); await tik.waitFor(); const vast = await houdVast(page, pad); await tik.click(); const r = await vast.volgende(); await Promise.all([page.waitForResponse(x => x.url().endsWith('/api/member/reisoverzicht')), r.abort()]); await zegt('Er kwam geen antwoord.'); await rust(page); vast.los(); };
  await kwijt('/api/mob/heelreis/bijwerken', () => porto.locator('[data-heel-bij]').click(), porto.locator('[data-heel-ja]')); assert.deepEqual([await page.locator('[data-heel-ja]').count(), await porto.locator('[data-heel-bij]').count()], [0, 1], 'het oude voorstel is weg');
  await kwijt('/api/verblijf', niets, bergen.locator('[data-anders]')); assert.equal(await bergen.locator('[data-anders]').isEnabled(), true);
  assert.deepEqual(fouten, []); await ctx.close();
});

test('het bord zegt hoeveel er later nog komt, en telt een vlucht maar een keer', { skip }, async () => {
  const { ctx, page, fouten } = await open(390, 844);
  await page.route('**/api/member/vluchten/bord', async r => { const uit = await r.fetch(), d = await uit.json(); d.meer = 12; await r.fulfill({ response: uit, json: d }); });
  await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForSelector('#vluchtAantal');
  assert.match(await page.locator('#vluchtAantal').textContent(), /^\d+ op het bord en 12 later$/); assert.match(await page.locator('#inhoud').textContent(), /Later weg\? Dat vindt u met Zoek een reis\./);
  const kaarten = page.locator('[data-boek]'), namen = await kaarten.evaluateAll(x => x.map(b => b.getAttribute('aria-label'))); assert.ok(namen.length > 1); assert.equal(new Set(namen).size, namen.length, 'elke knop zegt welke vlucht: ' + namen);
  assert.deepEqual(fouten, []); await ctx.close();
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
