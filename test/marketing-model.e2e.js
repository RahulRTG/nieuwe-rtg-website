/* DOORWERKEN OP DE BALIE TERWIJL HET EIGEN MODEL NOG SCHRIJFT, door een echte browser tegen
   een echte server met een traag (nagemaakt) model op de loopback.

   Wat hier vast moet staan: u ziet de voorstellen meteen en niet pas als het model klaar is;
   wat u intussen bewaart blijft van u, en het scherm zegt dat het model daar van afbleef; en
   wat u net typt op de kaart die het model herschrijft blijft in het veld staan, met de tekst
   van het model eronder. Keurt u goed, dan krijgt de gast wat u typte. En omdat de lijst nu
   ook ververst terwijl u bezig bent: een kaart waarover net besloten wordt blijft stil, en een
   lijst die laat aankomt zet geen oude stand terug. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper');
const pw = laadPlaywright(), skip = geenBrowser(pw);
const VAN_MODEL = 'Dank voor uw vraag. Wij zoeken het voor u uit.', VAN_U = 'Ja, onze taart bevat noten. Neem de sorbet.';
let srv, browser, manager, model, dataDir, door;
const gasten = [];
let rem = new Promise((r) => { door = r; });

async function post(pad, body, auth) {
  const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json',
    ...(auth ? { Authorization: 'Bearer ' + auth } : {}) }, body: JSON.stringify(body || {}) });
  return { status: r.status, body: await r.json() };
}

test.before(async () => {
  if (skip) return;
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-marketing-model-e2e-'));
  model = await require('./lib/modelserver')({ antwoord: () => VAN_MODEL, denkt: () => rem });
  srv = await startServer({ env: { NODE_ENV: 'test', RTG_DEMO: '1', SMTP_URL: '', RTG_DATA_DIR: dataDir, ...model.omgeving } });
  browser = await pw.chromium.launch(browserOpties(pw));
  const team = (await post('/api/supplier/roster', { code: 'KIKUNOI' })).body.staff;
  manager = (await post('/api/supplier/login', { code: 'KIKUNOI', staffId: team.find((s) => s.role === 'manager').id, pin: '1234' })).body.token;
  assert.equal((await post('/api/supplier/marketing/dossier/zet', { versie: 0, voice: { aanspreekvorm: 'u' }, uitgangen: ['salon'] }, manager)).status, 200);
  for (const tier of ['rtg', 'lifestyle']) {
    const gast = (await post('/api/login', { tier, pasApp: tier })).body.token;
    assert.equal((await post('/api/partner/chat/send', { supplierCode: 'KIKUNOI', dept: 'Team', text: 'Zitten er noten in de taart?' }, gast)).status, 200);
    gasten.push(gast);
  }
});
test.after(async () => {
  door();
  try { if (browser) await browser.close(); }
  finally { if (srv) await stop(srv.child); if (model) model.stop(); if (dataDir) fs.rmSync(dataDir, { recursive: true, force: true }); }
});

const balie = async () => (await post('/api/supplier/marketing/balie', {}, manager)).body.voorstellen;
async function open() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  await ctx.addInitScript((t) => { localStorage.setItem('rtg_sup_token', t); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, manager);
  const page = await ctx.newPage(), fouten = letOpFouten(page, []);
  await page.goto(srv.base + '/apps/leverancier-marketing.html', { waitUntil: 'domcontentloaded' });
  return { ctx, page, fouten, kaart: (id) => page.locator('[data-voorstel="' + id + '"]') };
}

test('u werkt door terwijl het model schrijft, en uw tekst gaat voor', { skip }, async () => {
  const { ctx, page, fouten, kaart } = await open();
  const stand = (re) => page.waitForFunction(([s]) => new RegExp(s).test(document.querySelector('#supStand').textContent), [re]);
  try {
    await page.waitForFunction(() => /0 voorstellen/.test(document.querySelector('#balieStand').textContent));
    await page.locator('#supAntwoord').click();

    /* 1. het model denkt nog; de voorstellen staan er al, met hun opzet */
    await stand('Nog bezig');
    const [eerst, tweede] = await balie();
    assert.equal(await page.locator('#balie > [data-voorstel]').count(), 2);
    assert.equal(model.verzoeken.length, 1, 'het model is met het eerste bezig');

    /* 2. de ene bewaart u; op de andere bent u nog aan het typen als het model klaar is */
    await kaart(tweede.id).locator('.concept').fill('Bel ons gerust: 030.');
    await kaart(tweede.id).getByRole('button', { name: 'Aanpassing bewaren' }).click();
    await page.waitForFunction(() => /De aanpassing is bewaard/.test(document.querySelector('#balieUitslag').textContent));
    await kaart(eerst.id).locator('.concept').fill('');
    await kaart(eerst.id).locator('.concept').pressSequentially(VAN_U);
    door(); rem = null;

    /* 3. het scherm telt wat van u bleef, en uw tekst en cursor staan er nog */
    await stand('model herschreef er 1; .* 1 was intussen al aangepast of behandeld; daar bleef het model van af');
    await page.waitForFunction((t) => document.querySelector('#balie').textContent.includes('schreef het lokale model: ' + t), VAN_MODEL);
    assert.equal(await kaart(eerst.id).locator('.concept').inputValue(), VAN_U);
    assert.match(await kaart(eerst.id).textContent(), /Uw wijziging is nog niet bewaard/);
    assert.deepEqual(await page.evaluate(() => { const v = document.activeElement; return [v.className.includes('concept'), v.closest('[data-voorstel]').dataset.voorstel, v.selectionStart]; }), [true, eerst.id, VAN_U.length]);
    assert.equal(await kaart(tweede.id).locator('.concept').inputValue(), 'Bel ons gerust: 030.');
    assert.equal(model.verzoeken.length, 1, 'voor de bewaarde kaart is het model niet meer gevraagd');
    if (process.env.KIEK) await page.screenshot({ path: process.env.KIEK, fullPage: true });

    /* 4. goedkeuren stuurt wat u typte; het model kwam er niet tussen */
    await kaart(eerst.id).getByRole('button', { name: 'Goedkeuren' }).click();
    await page.waitForFunction(() => /^Goedgekeurd/.test(document.querySelector('#balieUitslag').textContent));
    const na = (await balie()).find((v) => v.id === eerst.id);
    assert.deepEqual([na.concept, na.status, na.uitgevoerd], [VAN_U, 'goedgekeurd', true]);
    const gelezen = await Promise.all(gasten.map((g) => post('/api/state', {}, g)));
    const alles = JSON.stringify(gelezen.map((g) => g.body));
    assert.equal(alles.includes(VAN_MODEL), false, 'de tekst van het model ging niet naar de gast');
    assert.deepEqual(fouten, []);
  } finally { await ctx.close(); }
});

test('de lijst ververst terwijl u besluit: die kaart blijft stil, en een late lijst zet niets terug', { skip }, async () => {
  const { ctx, page, fouten, kaart } = await open();
  const laat = () => { let los; const op = new Promise((r) => { los = r; }); return { op, los }; };
  try {
    const nieuw = await post('/api/supplier/marketing/balie/voorstel', { soort: 'post', uitgang: 'salon', agent: 'eigen', concept: 'De winterkaart is er.' }, manager);
    assert.equal(nieuw.status, 200, JSON.stringify(nieuw.body));
    const id = nieuw.body.voorstel.id;
    await page.reload({ waitUntil: 'domcontentloaded' });
    await kaart(id).locator('.concept').fill('De winterkaart ligt klaar.');

    /* 1. het bewaren is onderweg en de lijst ververst: de kaart blijft op slot, met uw tekst */
    const besluit = laat();
    await page.route('**/marketing/balie/beslis', async (r) => { await besluit.op; await r.continue(); });
    await kaart(id).getByRole('button', { name: 'Aanpassing bewaren' }).click();
    await page.evaluate(() => laadBalie());
    assert.equal(await kaart(id).getAttribute('aria-busy'), 'true');
    assert.equal(await kaart(id).locator('.concept').isDisabled(), true);
    assert.equal(await kaart(id).getByRole('button', { name: 'Goedkeuren' }).isDisabled(), true);
    besluit.los();
    await page.waitForFunction(() => /De aanpassing is bewaard/.test(document.querySelector('#balieUitslag').textContent));
    assert.equal(await kaart(id).locator('.concept').isDisabled(), false);
    assert.equal(await kaart(id).locator('.concept').inputValue(), 'De winterkaart ligt klaar.');

    /* 2. een lijst van eerder komt na die van nu binnen: het scherm houdt de stand van nu */
    const oud = laat(), binnen = laat(); let nr = 0;
    await page.route('**/api/supplier/marketing/balie', async (r) => {
      if (nr++) return r.continue();
      const antwoord = await r.fetch(); binnen.los(); await oud.op; await r.fulfill({ response: antwoord });
    });
    await page.evaluate(() => { window.eerste = laadBalie(); });
    await binnen.op; // de server heeft de oude lijst gegeven, het scherm heeft haar nog niet
    const versie = (await balie()).find((v) => v.id === id).versie;
    assert.equal((await post('/api/supplier/marketing/balie/beslis', { id, actie: 'aanpassen', versie, concept: 'De versie van een collega.' }, manager)).status, 200);
    await page.evaluate(() => laadBalie());
    assert.equal(await kaart(id).locator('.concept').inputValue(), 'De versie van een collega.');
    oud.los();
    await page.evaluate(() => window.eerste);
    assert.equal(await kaart(id).locator('.concept').inputValue(), 'De versie van een collega.');
    assert.deepEqual(fouten, []);
  } finally { await ctx.close(); }
});
