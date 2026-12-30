/* RTG School: het bestuur rekent een verandering door, op het scherm zelf.
   De directie ziet het in haar centrum, een medewerker met de bestuursrol in de
   eigen werkruimte, en een leraar nergens. De sommen staan in schoolwatals.test.js. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, stopNet, letOpFouten, laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const pw = laadPlaywright();
const F = '/api/foundation/school/';

test('directie en bestuur rekenen door; een leraar ziet het blok niet', { skip: geenBrowser(pw) }, async (t) => {
  const srv = await startServer({ env: { SMTP_URL: '' } }), browser = await pw.chromium.launch(browserOpties());
  t.after(async () => { await browser.close(); await stopNet(srv.child); });
  const post = (pad, body, tok) => fetch(srv.base + pad, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: JSON.stringify(body || {}) }).then(r => r.json());
  const sch = await post(F + 'school/maak', { naam: 'De Linde', plaats: 'Zwolle' });
  await post('/api/office/school/decide', { code: sch.schoolCode, action: 'goedkeuren' }, (await post('/api/office/login', { code: 'RTG-OFFICE' })).token);
  const dir = { schoolCode: sch.schoolCode, beheerToken: sch.beheerToken }, mens = {};
  for (const naam of ['Noor de Wit', 'Sem Bakker', 'Bo Bestuur']) {
    mens[naam] = await post(F + 'personeel/aanmeld', { schoolCode: sch.schoolCode, naam, rol: naam === 'Bo Bestuur' ? 'ondersteuning' : 'leraar' });
    await post(F + 'personeel/besluit', { ...dir, personeelId: mens[naam].personeelId, akkoord: true });
  }
  await post(F + 'personeel/rollen', { ...dir, personeelId: mens['Bo Bestuur'].personeelId, rollen: ['bestuur'] });
  const les = (dag, van, tot, vak, lokaal) => ({ dag, van, tot, vak, lokaal });
  for (const [wie, naam, rooster] of [['Noor de Wit', '3A', [les('ma', '08:30', '10:30', 'rekenen', '12'), les('di', '08:30', '10:00', 'taal', '12')]],
    ['Sem Bakker', '3B', [les('ma', '08:30', '09:30', 'gym', 'Zaal')]]]) {
    const ik = { schoolCode: sch.schoolCode, personeelToken: mens[wie].personeelToken };
    const k = await post(F + 'leraar/klas/maak', { ...ik, naam, trap: 'po', fase: 'po-g3' });
    await post(F + 'rooster/zet', { ...ik, klasCode: k.code, rooster });
    const g = await post('/api/foundation/gezin/maak', { gezinsnaam: 'Fam ' + naam, naam: 'Ouder', pin: '1234' });
    const kind = (await post('/api/foundation/gezin/profiel/maak', { code: g.code, token: g.token, naam: 'Kind ' + naam, rol: 'kind', groep: 'kind' })).profiel;
    const kindToken = (await post('/api/foundation/gezin/profiel/kies', { gezinscode: g.gezinscode, profielId: kind.id })).token;
    await post(F + 'koppel', { code: g.code, token: kindToken, klasCode: k.code });
  }
  await post(F + 'budget/zet', { ...dir, naam: 'Boeken', bedrag: 1000, besteding: 950 });

  const open = async (token, breed) => {
    const page = await (await browser.newContext({ viewport: { width: breed, height: 900 } })).newPage(), fouten = []; letOpFouten(page, fouten);
    await page.goto(srv.base + '/apps/schoolpartner.html');
    await page.fill('#inCode', sch.schoolCode); await page.fill('#inToken', token); await page.click('#inGa');
    return { page, fouten };
  };
  const reken = async (page) => { await page.click('#waReken'); await page.waitForSelector('#waUit .item'); return page.innerText('#waUit'); };

  for (const breed of [1280, 390]) {
    const { page, fouten } = await open(sch.beheerToken, breed);
    await page.waitForSelector('#waSoort');
    await page.selectOption('#waSoort', 'uitval');
    await page.check('label:has-text("Noor de Wit") >> [data-wakies]');
    let uit = await reken(page);
    assert.match(uit, /Klassen zonder docent\s+3A/); assert.match(uit, /3,5/); assert.match(uit, /1 les\b/);
    if (process.env.RTG_BEELD) await page.locator('#dpWatals').screenshot({ path: process.env.RTG_BEELD + breed + '-uitval.png' });
    await page.selectOption('#waSoort', 'lokaal');
    assert.equal(await page.locator('#waUit .item').count(), 0, 'een oude uitkomst hoort niet bij een nieuwe vraag');
    await page.check('label:has-text("12") >> [data-wakies]');
    uit = await reken(page);
    assert.match(uit, /naar Zaal/); assert.match(uit, /geen lokaal vrij/);
    await page.selectOption('#waSoort', 'budget'); await page.fill('#waProcent', '-10');
    assert.match(await reken(page), /50,00 te kort/);
    await page.selectOption('#waSoort', 'leerlingen'); await page.fill('#waProcent', '100');
    uit = await reken(page);
    assert.match(uit, /2 wordt 4/); assert.match(uit, /Zonder grootste klas/);
    if (process.env.RTG_BEELD) await page.locator('#dpWatals').screenshot({ path: process.env.RTG_BEELD + breed + '-leerlingen.png' });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'niets loopt buiten beeld op ' + breed);
    assert.deepEqual(fouten, []);
  }
  const bo = await open(mens['Bo Bestuur'].personeelToken, 390);
  await bo.page.waitForSelector('#puWatals #waSoort');
  await bo.page.fill('#waProcent', '5');
  assert.match(await reken(bo.page), /2 wordt 2/);
  assert.deepEqual(bo.fouten, []);
  const noor = await open(mens['Noor de Wit'].personeelToken, 390);
  await noor.page.waitForSelector('#vLeraar', { state: 'visible' });
  assert.equal(await noor.page.locator('#waSoort').count(), 0);
});
