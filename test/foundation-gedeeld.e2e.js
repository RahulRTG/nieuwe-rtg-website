/* TWEE SCHERMEN, ÉÉN MOTOR -- de foundationschermen die hun code zijn gaan delen.

   Arena en Sociëteit spelen op shared/duelzaal.js, de twee bibliotheken op
   foundation/biebkast.js en de twee kanten van de raadstafel op foundation/raadstafel.js.
   Hier loopt elk paar de hele weg af in een browser: een fout in de gedeelde code raakt
   er altijd twee. Draai los: node --test test/foundation-gedeeld.e2e.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stop, letOpFouten, laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const { haalSessies } = require('../scripts/lib/proefsessies');
const pw = laadPlaywright(), skip = geenBrowser(pw);
let srv, base, browser, A, B;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-gedeeld-'));

async function post(pad, body, tok) {
  const r = await fetch(base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: JSON.stringify(body || {}) });
  return r.json();
}
async function jong(naam) {
  const g = await post('/api/foundation/gezin/maak', { gezinsnaam: 'Huis ' + naam, naam: 'Hoofd', pin: '1234' });
  const p = await post('/api/foundation/gezin/profiel/maak', { code: g.code, token: g.token, naam, rol: 'gezinslid', groep: 'jong' });
  const k = await post('/api/foundation/gezin/profiel/kies', { gezinscode: g.gezinscode, profielId: p.profiel.id });
  return { code: g.code, token: k.token, profiel: k.profiel, gezinscode: g.gezinscode };
}
async function open(adres, opslag) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'nl-NL', serviceWorkers: 'block' });
  await ctx.addInitScript(o => { localStorage.setItem('rtg_cookieinfo_v1', '1'); for (const k in o) if (!localStorage.getItem(k)) localStorage.setItem(k, o[k]); }, opslag || {});
  const page = await ctx.newPage(), fouten = []; letOpFouten(page, fouten);
  await page.goto(base + '/apps/foundation/' + adres, { waitUntil: 'domcontentloaded' });
  return { ctx, page, klaar: async () => { assert.deepEqual(fouten, []); await ctx.close(); } };
}
const gezin = s => ({ rtf_sessie: JSON.stringify(s) });

test.before(async () => {
  if (skip) return;
  srv = await startServer({ env: { SMTP_URL: '', RTG_AI_UIT: '1', RTG_DATA_DIR: TMP } }); base = srv.base;
  A = await jong('Aa'); B = await jong('Bo');
  browser = await pw.chromium.launch(browserOpties(pw));
});
test.after(async () => { if (browser) await browser.close(); if (srv) stop(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('sociëteit: uitdagen op codenaam, meedoen en samen tot de uitslag', { skip }, async () => {
  const a = await open('societeit.html', gezin(A)), b = await open('societeit.html', gezin(B));
  await a.page.locator('[data-start="quiz"]').click();
  await a.page.locator('#bronRij button').first().waitFor();
  assert.equal(await a.page.locator('#kiesStart').isDisabled(), true, 'zonder tegenstander geen duel');
  await a.page.fill('#cnVeld', B.profiel.codenaam); await a.page.click('#cnVoeg');
  await a.page.fill('#cnVeld', B.profiel.codenaam); await a.page.click('#cnVoeg');
  assert.equal(await a.page.locator('.persoon.aan').count(), 1, 'dezelfde codenaam telt één keer');
  await a.page.click('#kiesStart'); await a.page.locator('#sWacht').waitFor();
  await b.page.locator('.uitnodiging button', { hasText: 'Doe mee' }).click({ timeout: 15000 });
  for (const { page } of [b, a]) {
    await page.locator('#sQuiz').waitFor({ timeout: 15000 });
    for (let i = 1; i <= 10; i++) {
      await page.locator('#quizNr', { hasText: 'Vraag ' + i + ' van 10' }).waitFor();
      await page.locator('#quizOpties button').first().click();
    }
  }
  for (const { page } of [a, b]) {
    await page.locator('#sUitslag').waitFor({ timeout: 15000 });
    assert.match(await page.innerText('#uitslagSub'), /Niets wordt bewaard\.$/);
    assert.equal(await page.locator('#uitslagStand .rij').count(), 2);
  }
  await a.klaar(); await b.klaar();
});

test('arena: solo telt mee, een duel opent vanuit een link en opgeven eindigt het', { skip }, async () => {
  const a = await open('arena.html', gezin(A));
  await a.page.locator('[data-start="flits-solo"]').click();
  for (let i = 1; i <= 10; i++) {
    await a.page.locator('#flitsNr', { hasText: 'Som ' + i + ' van 10' }).waitFor();
    await a.page.locator('#flitsToetsen [data-t="1"]').click(); await a.page.locator('#flitsToetsen [data-t="ok"]').click();
  }
  await a.page.locator('#sUitslag').waitFor();
  assert.match(await a.page.innerText('#uitslagSub'), /niets wordt bewaard/);
  const spel = (actie, body, s) => post('/api/rtf/spel/' + actie, Object.assign({ code: s.code, token: s.token }, body));
  const { id } = await spel('nieuw', { soort: 'flits', grootte: 2, codenamen: [A.profiel.codenaam] }, B);
  await spel('antwoord', { id, akkoord: true }, A);
  await a.page.goto(base + '/apps/foundation/arena.html?potje=' + id);
  await a.page.locator('#flitsNr', { hasText: 'Som 1 van 10' }).waitFor();
  assert.equal(await a.page.innerText('#kopInfo'), 'Flitsduel');
  await a.page.locator('#flitsToetsen [data-t="1"]').click(); await a.page.locator('#flitsToetsen [data-t="ok"]').click();
  await a.page.locator('#flitsNr', { hasText: 'Som 2 van 10' }).waitFor();
  await a.page.click('#terugMenu'); await a.page.locator('#sMenu').waitFor();
  assert.equal((await spel('staat', { id }, B)).potje.status, 'klaar');
  await a.klaar();
});

test('beide zalen zetten zonder gezinssessie de deur neer', { skip }, async () => {
  for (const zaal of ['arena.html', 'societeit.html']) {
    const p = await open(zaal);
    await p.page.locator('.rtgdeur, [data-rtgdeur], #rtgdeur').first().waitFor();
    assert.match(p.page.url(), new RegExp(zaal)); await p.klaar();
  }
});

for (const [naam, scherm, neem, filter] of [['apps', 'bieb.html', 'Installeer', '#bCat'], ['teksten', 'geloofbieb.html', 'In mijn kast', '#bTrad']]) {
  test('bibliotheek met ' + naam + ': filteren, bewaren, terugvinden en opruimen', { skip }, async () => {
    const { page, klaar } = await open(scherm, gezin(A));
    await page.locator('#bGrid .app').first().waitFor({ timeout: 20000 });
    await page.locator(filter + ' option').nth(1).waitFor({ state: 'attached' });
    const antwoord = page.waitForResponse(r => /catalogus/.test(r.url()) && JSON.parse(r.request().postData()).categorie);
    await page.selectOption(filter, { index: 1 }); assert.equal((await antwoord).status(), 200);
    await page.locator('#bGrid .bin', { hasText: neem }).first().click();
    await page.locator('#bGrid .bweg').first().waitFor();
    const titel = await page.locator('.app:has(.bweg) b').first().innerText();
    await page.click('#bMijn'); await page.locator('#bBlader:empty').waitFor({ state: 'attached' });
    await page.waitForFunction(t => { const titels = [...document.querySelectorAll('#bGrid .app b')].map(n => n.innerText); return titels.length === 1 && titels[0] === t; }, titel);
    assert.deepEqual(await page.locator('#bGrid .app b').allInnerTexts(), [titel]);
    await page.locator('#bGrid .bweg').click(); await page.locator('#bGrid .leeg').waitFor();
    if (naam === 'teksten') {
      await page.click('#bMijn'); await page.locator('#bGrid .blees').first().click();
      await page.locator('.lees-blad').waitFor(); await page.click('.lees-x'); await page.locator('.lees-blad').waitFor({ state: 'detached' });
    }
    await page.fill('#bibVraag', 'vrede'); await page.click('#bibGo');
    await page.locator('#bibUit', { hasText: 'geen modelantwoord' }).waitFor();
    await klaar();
  });
}

test('de stadspartner zonder account krijgt de accountdeur, geen kale fout', { skip }, async () => {
  const p = await open('partner.html');
  await p.page.fill('#code', 'RAAD-ABCDEF'); await p.page.click('#open');
  await p.page.locator('#accountDeur form').waitFor();
  assert.equal(await p.page.locator('#raad').isHidden(), true); await p.klaar();
});

test('raadstafel: de partner stelt voor en stemt, het kantoor ziet hetzelfde besluit', { skip }, async () => {
  const { sessies } = await haalSessies(base, ['lid', 'kantoor'], { betaaldeTestDatamap: TMP });
  const kantoor = sessies.kantoor;
  const lab = await post('/api/lab/project/maak', { titel: 'Schoon water', veld: 'water', voorWie: 'samen', doel: 'Betaalbare filters voor iedereen.' }, kantoor.waarde);
  await post('/api/lab/project/bevinding', { id: lab.project.id, titel: 'Filter werkt', tekst: 'Het filter haalt de vervuiling weg.' }, kantoor.waarde);
  const { partner } = await post('/api/rtfkantoor/stadsraad/partner-maak', { stad: 'Rotterdam', naam: 'Stichting Haven', soort: 'foundation' }, kantoor.waarde);
  const p = await open('partner.html', { rtf_raadcode: partner.code, [sessies.lid.sleutel]: sessies.lid.waarde });
  await p.page.locator('[data-voorstel]').click();
  await p.page.fill('#voorstelTekst', 'Eerst naar Zuid');
  await p.page.click('#voorstelVerstuur');
  await p.page.locator('[data-stem]').first().waitFor({ state: 'attached' });
  await p.page.locator('[data-stem][data-voor="1"]').click();
  await p.page.locator('#raad .kpi', { hasText: '✓' }).waitFor({ state: 'attached' });
  await p.klaar();
  const k = await open('kantoor.html', { [kantoor.sleutel]: kantoor.waarde });
  await k.page.locator('#raadIn', { hasText: 'Eerst naar Zuid' }).waitFor({ state: 'attached', timeout: 15000 });
  assert.equal(await k.page.locator('#raadIn [data-stem]').count(), 2);
  assert.match(await k.page.locator('#raadIn').textContent(), /✓ Stichting Haven/);
  await k.klaar();
});
