/* RTG School: een praktijkcasus schrijven in het formulier van de leraar en hem
   spelen als leerling, op een groot en een klein scherm. De regels staan in
   schoolcasus.test.js. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, stopNet, letOpFouten, laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const pw = laadPlaywright();
const F = '/api/foundation/school/';

test('de leraar schrijft een casus en de leerling speelt hem uit', { skip: geenBrowser(pw) }, async (t) => {
  const srv = await startServer({ env: { SMTP_URL: '' } }), browser = await pw.chromium.launch(browserOpties());
  t.after(async () => { await browser.close(); await stopNet(srv.child); });
  const post = (pad, body, tok) => fetch(srv.base + pad, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: JSON.stringify(body) }).then(r => r.json());
  const sch = await post(F + 'school/maak', { naam: 'De Linde', plaats: 'Zwolle' });
  await post('/api/office/school/decide', { code: sch.schoolCode, action: 'goedkeuren' }, (await post('/api/office/login', { code: 'RTG-OFFICE' })).token);
  const juf = await post(F + 'personeel/aanmeld', { schoolCode: sch.schoolCode, naam: 'Noor de Wit', rol: 'leraar' });
  await post(F + 'personeel/besluit', { schoolCode: sch.schoolCode, beheerToken: sch.beheerToken, personeelId: juf.personeelId, akkoord: true });
  const klas = await post(F + 'leraar/klas/maak', { schoolCode: sch.schoolCode, personeelToken: juf.personeelToken, naam: '3A', trap: 'po', fase: 'po-g3' });
  const g = await post('/api/foundation/gezin/maak', { gezinsnaam: 'Fam Aya', naam: 'Ouder', pin: '1234' });
  const kind = (await post('/api/foundation/gezin/profiel/maak', { code: g.code, token: g.token, naam: 'Aya', rol: 'kind', groep: 'kind', geboortedatum: '2016-05-02' })).profiel;
  const token = (await post('/api/foundation/gezin/profiel/kies', { gezinscode: g.gezinscode, profielId: kind.id })).token;
  await post(F + 'koppel', { code: g.code, token, klasCode: klas.code });
  const past = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  const plaat = async (page, vak, naam) => { if (process.env.RTG_BEELD) await page.locator(vak).first().screenshot({ path: process.env.RTG_BEELD + naam + '.png' }); };

  for (const breed of [1280, 390]) {
    const titel = 'Klacht aan de balie ' + breed, ctx = () => browser.newContext({ viewport: { width: breed, height: 900 } });
    const page = await (await ctx()).newPage(), fouten = []; letOpFouten(page, fouten);
    await page.goto(srv.base + '/apps/schoolpartner.html');
    await page.evaluate(() => localStorage.setItem('rtg_cookieinfo_v1', '1'));
    await page.fill('#inCode', sch.schoolCode); await page.fill('#inToken', juf.personeelToken); await page.click('#inGa');
    await page.click('[data-klas="' + klas.code + '"]');
    await page.waitForSelector('#stSoort');
    await page.fill('#modTitel', titel); await page.check('#modZicht');
    await page.selectOption('#stSoort', 'casus');
    await page.fill('#stTitel', 'Een boze gast ' + breed);
    await page.fill('[data-casusbegin]', 'Je staat achter de balie. Een gast komt boos binnen.');
    const veld = (i, j, wat) => '[data-stap="' + i + '"]' + (j == null ? ':not([data-keuze])' : '[data-keuze="' + j + '"]') + '[data-veld="' + wat + '"]';
    const stap = async (i, vraag, keuzes, goed) => {
      await page.fill(veld(i, null, 'vraag'), vraag);
      for (const [j, [tekst, gevolg]] of keuzes.entries()) { await page.fill(veld(i, j, 'tekst'), tekst); await page.fill(veld(i, j, 'gevolg'), gevolg); }
      if (goed != null) await page.check(veld(i, goed, 'goed'));
    };
    await stap(0, 'Wat doe je eerst?', [['Ik loop weg.', 'De gast wordt nog bozer.'], ['Ik luister.', 'De gast vertelt wat er mis is.']]);
    await page.click('#stBij');
    assert.equal(await page.locator('#modStukken [data-casus]').count(), 0, 'zonder goede keuze komt hij er niet in');
    await page.check(veld(0, 1, 'goed'));
    await page.click('[data-stapbij]');
    assert.equal(await page.inputValue(veld(0, 1, 'tekst')), 'Ik luister.', 'een stap erbij wist niets');
    await stap(1, 'De kamer is niet klaar.', [['Ik zoek het uit.', 'De gast gaat rustig zitten.'], ['Niet mijn schuld.', 'De gast vraagt naar je baas.']], 0);
    await page.click('[data-keuzebij="1"]');
    await page.locator('[data-keuzeweg="1|2"]').click();
    assert.ok(await past(page), 'leraar: niets loopt buiten beeld op ' + breed);
    await plaat(page, '#stInhoud', breed + '-schrijf');
    await page.click('#stBij');
    await page.click('#modStukken [data-casus]');
    assert.equal(await page.inputValue(veld(1, 0, 'gevolg')), 'De gast gaat rustig zitten.', 'aanpassen begint met wat er stond');
    await page.fill(veld(1, 0, 'gevolg'), 'De gast bedankt je.');
    await page.click('#stBij');
    assert.equal(await page.locator('#modStukken [data-casus]').count(), 1, 'aanpassen maakt geen tweede');
    await plaat(page, '#modStukken', breed + '-les');
    await page.click('#modBewaar');
    await page.waitForSelector('#modLijst .item:has-text("' + titel + '")');
    assert.deepEqual(fouten, []);

    const kp = await (await ctx()).newPage(), kf = []; letOpFouten(kp, kf);
    await kp.goto(srv.base + '/apps/foundation/school.html', { waitUntil: 'domcontentloaded' });
    await kp.evaluate((s) => { localStorage.setItem('rtf_sessie', JSON.stringify(s)); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); },
      { code: g.code, token, profiel: { id: kind.id, naam: 'Aya', beheerder: false, geboortedatum: '2016-05-02' } });
    kf.length = 0;
    await kp.goto(srv.base + '/apps/foundation/school.html', { waitUntil: 'domcontentloaded' });
    const les = '[data-les]:has(summary:has-text("' + titel + '"))';
    await kp.click(les + ' > summary');
    const kies = async (tekst) => { await kp.click(les + ' button:text-is("' + tekst + '")'); };
    await kies('Ik loop weg.');
    await kp.waitForSelector(les + ' [role=status]:has-text("nog bozer. Kies opnieuw.")');
    assert.ok(await kp.locator(les + ' button:text-is("Ik loop weg.")').isDisabled());
    await plaat(kp, les, breed + '-fout');
    await kies('Ik luister.');
    await kp.waitForSelector(les + ' :text("Stap 2 van 2")');
    await kies('Ik zoek het uit.');
    await kp.waitForSelector(les + ' :text("Je hebt deze casus uitgespeeld")');
    assert.match(await kp.innerText(les), /De gast bedankt je/);
    assert.ok(await past(kp), 'leerling: niets loopt buiten beeld op ' + breed);
    await plaat(kp, les, breed + '-klaar');
    await kies('Speel nog een keer');
    await kp.waitForSelector(les + ' :text("Stap 1 van 2")');
    assert.deepEqual(kf, []);
  }
});
