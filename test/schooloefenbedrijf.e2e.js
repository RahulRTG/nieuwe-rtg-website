/* RTG School: het oefenbedrijf op het scherm, op een groot en een klein scherm.
   De leraar zet het klaar, een leerling speelt, rekent, raakt zonder geld en
   leent bij. De regels staan in schooloefenbedrijf.test.js. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, stopNet, letOpFouten, laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const pw = laadPlaywright();
const F = '/api/foundation/school/';

test('de leraar zet een oefenbedrijf klaar en de leerling runt het', { skip: geenBrowser(pw) }, async (t) => {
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
    const titel = 'Onze lunchroom ' + breed, krap = 'Krappe start ' + breed, ctx = () => browser.newContext({ viewport: { width: breed, height: 900 } });
    const page = await (await ctx()).newPage(), fouten = []; letOpFouten(page, fouten);
    await page.goto(srv.base + '/apps/schoolpartner.html');
    await page.evaluate(() => localStorage.setItem('rtg_cookieinfo_v1', '1'));
    await page.fill('#inCode', sch.schoolCode); await page.fill('#inToken', juf.personeelToken); await page.click('#inGa');
    await page.click('[data-klas="' + klas.code + '"]');
    await page.waitForSelector('#stSoort');
    page.setDefaultTimeout(12000);
    await page.waitForSelector('#obMaak', { state: 'attached' });
    await page.click('summary:text-is("Een oefenbedrijf klaarzetten")');
    await page.click('#obMaak');
    await page.waitForSelector(':text("Geef de oefening een titel")');
    await page.fill('#obTitel', titel); await page.fill('#obWeken', '2');
    await page.click('summary:text-is("Nieuws per week kiezen")');
    await page.selectOption('[data-obnieuws="2"]', 'regen');
    assert.equal(await page.locator('[data-obnieuws]').count(), 2, 'een regel per week');
    assert.ok(await past(page), 'leraar: het formulier past op ' + breed);
    await plaat(page, '#obVorm', breed + '-klaarzetten');
    await page.click('#obMaak');
    await page.waitForSelector('#obLijst :text-is("' + titel + '")');
    await page.selectOption('#obSoort', 'webwinkel'); assert.equal(await page.inputValue('#obStart'), '1500');
    await page.fill('#obTitel', krap); await page.fill('#obStart', '500');
    await page.click('#obMaak');
    await page.waitForSelector('#obLijst :text-is("' + krap + '")');
    assert.deepEqual(fouten, []);

    const kp = await (await ctx()).newPage(), kf = []; letOpFouten(kp, kf);
    await kp.goto(srv.base + '/apps/foundation/school.html', { waitUntil: 'domcontentloaded' });
    await kp.evaluate((s) => { localStorage.setItem('rtf_sessie', JSON.stringify(s)); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); },
      { code: g.code, token, profiel: { id: kind.id, naam: 'Aya', beheerder: false, geboortedatum: '2016-05-02' } });
    kf.length = 0;
    await kp.goto(srv.base + '/apps/foundation/school.html', { waitUntil: 'domcontentloaded' });
    kp.setDefaultTimeout(12000);
    const zaak = (naam) => '[data-oefening]:has(b:text-is("' + naam + '"))', vak = zaak(titel), arm = zaak(krap);
    const speel = async (v, week, inkoop, uren, reden) => {
      await kp.fill(v + ' [data-veld=inkoop]', inkoop); await kp.fill(v + ' [data-veld=uren]', uren); await kp.fill(v + ' [data-veld=waarom]', reden);
      await kp.click(v + ' button:text-is("Speel week ' + week + '")');
    };
    await kp.fill(vak + ' [data-veld=naam]', 'Broodje Zon');
    await plaat(kp, vak, breed + '-begin');
    await kp.click(vak + ' button:text-is("Begin je bedrijf")');
    await kp.waitForSelector(vak + ' [data-veld=prijs]');
    await kp.click(vak + ' button:text-is("Speel week 1")');
    await kp.waitForSelector(vak + ' [role=status]:has-text("Nul mag ook")');
    await kp.fill(vak + ' [data-veld=inkoop]', '300'); await kp.fill(vak + ' [data-veld=uren]', '30');
    assert.match(await kp.innerText(vak + ' [data-telling]'), /1\.400,00.*350,00 vaste kosten.*600,00 in de kas/);
    await plaat(kp, vak, breed + '-beslissen');
    await speel(vak, 1, '300', '30', 'Driehonderd klanten, dus driehonderd broodjes.');
    await kp.waitForSelector(vak + ' [data-veld=winst]');
    assert.equal(/251,38/.test(await kp.innerText(vak)), false, 'het antwoord staat er niet bij');
    await kp.fill(vak + ' [data-veld=winst]', '400');
    await kp.click(vak + ' button:text-is("Kijk na")');
    await kp.waitForSelector(vak + ' [role=status]:has-text("btw erbij")');
    await plaat(kp, vak, breed + '-rekenen');
    assert.ok(await past(kp), 'leerling: het rekenen past op ' + breed);
    await kp.fill(vak + ' [data-veld=winst]', '251,38');
    await kp.click(vak + ' button:text-is("Kijk na")');
    await kp.waitForSelector(vak + ' [role=status]:has-text("Goed gerekend")');
    assert.match(await kp.innerText(vak), /Week 2 van 2[\s\S]*Het regent[\s\S]*2\.251,38/);
    await speel(vak, 2, '236', '24', 'Het regent, dus ik koop minder in.');
    await kp.click(vak + ' button:text-is("Laat het antwoord zien")');
    await kp.fill(vak + ' [data-veld=terugblik]', 'Ik kijk eerst naar het nieuws.');
    await kp.click(vak + ' button:text-is("Bewaar je terugblik")');
    await kp.waitForSelector(vak + ' [role=status]:has-text("Bewaard")');
    await kp.click(vak + ' summary:text-is("Je vorige weken")');
    assert.ok(await past(kp), 'leerling: het einde past op ' + breed);
    await plaat(kp, vak, breed + '-klaar');

    await kp.fill(arm + ' [data-veld=naam]', 'Krap Textiel'); await kp.click(arm + ' button:text-is("Begin je bedrijf")');
    await kp.waitForSelector(arm + ' [data-veld=prijs]');
    await speel(arm, 1, '0', '17', 'Eerst kijken hoe het gaat.');
    await kp.click(arm + ' button:text-is("Laat het antwoord zien")');
    await kp.waitForSelector(arm + ' :text("die kan je bedrijf geld lenen")');
    assert.deepEqual(kf, []);

    await page.reload(); await page.click('[data-klas="' + klas.code + '"]').catch(() => {});
    await page.waitForSelector('[data-obleen]');
    const rij = page.locator('#obLijst .item', { hasText: 'Broodje Zon' }).first();
    await rij.locator('[data-oblees]').click();
    await page.waitForSelector('[data-obdossier] :text("Het regent, dus ik koop minder in.")');
    assert.match(await page.innerText('#obLijst'), /Terugblik\. Ik kijk eerst naar het nieuws/);
    assert.ok(await past(page), 'leraar: de lijst past op ' + breed);
    await plaat(page, '#obLijst', breed + '-lijst');
    await page.click('[data-obleen]');
    await page.waitForSelector('[data-obleen]', { state: 'detached' });
    await page.waitForSelector('#obLijst .item:has-text("Krap Textiel"):has-text("geleend")');
    assert.deepEqual(fouten, []);
  }
});
