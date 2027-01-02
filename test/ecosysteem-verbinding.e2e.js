/* DE VERBINDING ALS GEHEEL (EDGE.md par. 16.5): een mens die van widget naar app, naar
   een andere app en terug gaat. Wat u typte blijft staan, wat u bewaarde ziet elke
   ingang, u komt terug waar u was, en een verlopen sessie geldt overal. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper');
const pw = laadPlaywright(), skip = geenBrowser(pw);

async function wereld(werk) {
  const srv = await startServer({ env: { SMTP_URL: '', RTG_AI_UIT: '1' } });
  const browser = await pw.chromium.launch(browserOpties(pw)), fouten = [];
  try {
    const post = async (pad, body, token) => { const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
    const { token } = (await post('/api/auth/register', { name: 'Verbonden Proef', email: 'vb-' + Date.now() + '@voorbeeld.test', password: 'geheim12345', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' })).body;
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1050 }, serviceWorkers: 'block', reducedMotion: 'reduce', locale: 'nl-NL' });
    await ctx.addInitScript(t => { if (!sessionStorage.getItem('proef')) { sessionStorage.setItem('proef', '1'); localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); } }, token);
    const page = await ctx.newPage(); letOpFouten(page, fouten); page.setDefaultTimeout(20000);
    await werk({ srv, page, post, token }); assert.deepEqual(fouten, []);
  } finally { await browser.close(); stop(srv.child); }
}

test('context blijft staan, de stand is overal gelijk en u komt terug waar u was', { skip }, () => wereld(async ({ srv, page, post, token }) => {
  await page.goto(srv.base + '/apps/wereld.html', { waitUntil: 'domcontentloaded' });
  const notities = page.locator('.wd-favorites [data-widget="notities"]'), agenda = page.locator('.wd-favorites [data-widget="agenda"]');
  await notities.locator('.wd-widget-content[data-state="ready"]').waitFor(); await agenda.locator('.wd-widget-content[data-state="ready"]').waitFor();
  await notities.locator('.wd-widget-open').click();
  const nt = page.frameLocator('iframe[src*="notities.html"]');
  await nt.locator('[data-daily-target="nieuwNotitie"]:visible').first().click();
  await nt.locator('#ntTitel').fill('Overleg met de bakker');

  /* Halverwege naar een andere app, en terug: het vlak bewaart wat u typte. */
  await agenda.locator('.wd-widget-open').click();
  await page.locator('iframe[src*="agenda.html"]:visible').waitFor();
  await notities.locator('.wd-widget-open').click();
  assert.equal(await nt.locator('#ntTitel').inputValue(), 'Overleg met de bakker', 'context: het concept staat er nog');

  /* Bewaren met een datum maakt ook een afspraak: beide widgets lezen dat. */
  const vandaag = await page.evaluate(() => new Intl.DateTimeFormat('sv-SE').format(new Date()));
  await nt.locator('#ntDatum').fill(vandaag); await nt.locator('#ntTijd').fill('23:45'); await nt.locator('#ntBewaar').click();
  await nt.locator('#ntScrim').waitFor({ state: 'hidden' });
  await page.evaluate(() => window.RTGDesktopFrame.collapse());
  await notities.getByText('Overleg met de bakker').first().waitFor();
  await agenda.getByText('Overleg met de bakker').first().waitFor();
  const bron = await post('/api/notities/mijn', {}, token);
  assert.match(JSON.stringify(bron.body), /Overleg met de bakker/, 'dezelfde bron als de widgets');

  /* Terug via een handeling: de focus staat weer op de widget en niet nergens. */
  const doen = agenda.locator('details', { hasText: 'Wat u hier kunt doen' });
  await doen.locator('summary').click(); await doen.locator('[data-rtg-handeling]').first().click();
  await page.locator('iframe[src*="agenda.html"]:visible').waitFor();
  await page.evaluate(() => window.RTGDesktopFrame.collapse());
  assert.equal(await page.evaluate(() => document.activeElement.closest('[data-widget]')?.dataset.widget), 'agenda');
}));

test('Rahul haalt u niet stil weg bij iets wat nog niet bewaard is, en terug kan altijd', { skip }, () => wereld(async ({ srv, page }) => {
  await page.goto(srv.base + '/apps/notities.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.RTGRahulBrengen);
  await page.locator('[data-daily-target="nieuwNotitie"]:visible').first().click(); await page.locator('#ntTitel').pressSequentially('Nog niet klaar');
  const ga = () => page.evaluate(async () => { const j = await (await fetch('/shared/handelingindex.json')).json(); return window.RTGRahulBrengen.handeling(window, window.RTGRahulBrengen.opNaam(j, 'pay.gZet')); });
  let vraag = ''; page.once('dialog', d => { vraag = d.message(); d.dismiss(); });
  assert.equal(await ga(), false); assert.match(vraag, /nog niet bewaard/);
  assert.equal(await page.locator('#ntTitel').inputValue(), 'Nog niet klaar'); assert.match(page.url(), /notities\.html/);
  page.once('dialog', d => d.accept()); await ga().catch(() => null);
  await page.locator('#gZet:focus').waitFor();
  /* Een traag scherm opent zijn begintabblad pas na de aankomst: dan komt u alsnog aan. Kiest u daarna zelf, dan blijft hij van uw scherm af. */
  /* Het deelmenu komt ongeveer 120 ms na de stand van het scherm, en na elke hertekening opnieuw. Zolang het er
     niet is, valt er niets te kiezen: daarom wacht elke keuze erop, niet alleen de eerste. */
  const weg = () => page.waitForFunction(() => {
    const ander = [...document.querySelectorAll('h3.sec,.kaart')].find(e => e.closest('.rtgdeel-weg'));
    if (!ander || !window.RTGDeel) return false;
    window.RTGDeel.toon(ander); return true;
  });
  await weg(); await page.locator('#gZet:focus').waitFor();
  await page.keyboard.press('Shift'); await weg(); await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  /* Oordeel in een keer, op een moment dat het menu er staat: midden in een hertekening is alles even zichtbaar. */
  const zichtbaar = await page.waitForFunction(() => document.querySelector('.rtgdeel-weg') && { ja: !!document.querySelector('#gZet').getClientRects().length });
  assert.equal((await zichtbaar.jsonValue()).ja, false, 'uw eigen keuze wint');
  await page.goBack(); await page.waitForURL(/notities\.html/);
}));

test('ook op een scherm dat traag laadt brengt Rahul u bij de knop', { skip }, () => wereld(async ({ srv, page }) => {
  /* RTG Pay krijgt zijn gegevens pas nadat het scherm een paar keer bewoog. Dat bewegen mag geen herkansing kosten:
     er viel nog niets te openen, en daarna stond u voor een dichte knop. */
  let los; const geladen = new Promise(r => { los = r; });
  await page.route('**/api/pay/**', async r => { await geladen; await r.continue().catch(() => null); });
  await page.goto(srv.base + '/apps/notities.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.RTGRahulBrengen);
  await page.evaluate(async () => { const B = window.RTGRahulBrengen, j = await (await fetch('/shared/handelingindex.json')).json(); return B.handeling(window, B.opNaam(j, 'pay.gZet')); }).catch(() => null);
  await page.waitForURL(/pay\.html/); await page.waitForFunction(() => !!window.RTGRahulBrengen && document.readyState === 'complete');
  await page.evaluate(async () => { for (let i = 0; i < 5; i++) { document.body.classList.toggle('proef-beweegt'); await new Promise(r => requestAnimationFrame(r)); } });
  assert.equal(await page.locator('#gZet').isVisible(), false, 'het scherm laadt nog');
  /* Oordeel pas als het menu er staat: dat zet het scherm op zijn eerste deel en verbergt daarmee de knop. */
  los(); await page.waitForFunction(() => document.querySelector('.rtgdeel-weg') && document.activeElement.id === 'gZet' && document.activeElement.getClientRects().length > 0);
}));

test('een ingetrokken sessie geldt voor elke ingang: app, widget en Rahul', { skip }, () => wereld(async ({ srv, page, post, token }) => {
  for (const [pad, body] of [['/api/notities/mijn', {}], ['/api/agenda/bereik', { van: '2027-01-01', tot: '2027-01-07' }], ['/api/fluister', { q: 'Wat staat er in mijn agenda?' }]]) {
    assert.notEqual((await post(pad, body, token)).status, 401, pad + ' werkt met een geldige sessie');
    assert.equal((await post(pad, body, 'verzonnen')).status, 401, pad + ' weigert een onbekende sessie');
    assert.equal((await post(pad, body)).status, 401, pad + ' weigert zonder sessie');
  }
  await page.goto(srv.base + '/apps/wereld.html', { waitUntil: 'domcontentloaded' });
  const agenda = page.locator('.wd-favorites [data-widget="agenda"] .wd-widget-content'); await page.locator('.wd-favorites [data-widget="agenda"] [data-rtg-handeling]').first().waitFor({ state: 'attached' });
  /* Kantoorhandelingen staan er voor een lid niet, en zelfs met een verzonnen sleutel
     beslist de server: die laat niets los. */
  assert.deepEqual(await page.evaluate(async () => { const B = window.RTGRahulBrengen; return (await B.vanScherm(window, '/apps/kantoor-geld.html')).length; }), 0);
  assert.ok([401, 403].includes((await post('/api/office/rahul', { q: 'Wat vraagt nu aandacht?' }, token)).status), 'een ledensessie opent het kantoor niet');
  await page.evaluate(() => localStorage.setItem('rtg_member_token', 'verlopen')); await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('.wd-favorites [data-widget="agenda"] .wd-widget-content[data-state="guest"]').waitFor();
  assert.equal(await agenda.locator('[data-rtg-handeling]').count(), 0, 'een dichte widget biedt niets aan');
}));
