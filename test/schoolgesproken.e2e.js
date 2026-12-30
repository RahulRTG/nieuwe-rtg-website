/* RTG School: gesproken feedback van begin tot eind, met een echte opname uit de
   nepcamera van Chromium. De leraar spreekt in, de leerling hoort niets tot het
   oordeel vastligt, en daarna staat er ook in woorden wat er gezegd wordt. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, stopNet, letOpFouten, laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const pw = laadPlaywright();
const F = '/api/foundation/school/', ZIN = 'Ik zeg dat je inleiding sterk is.';

test('de leraar spreekt feedback in en de leerling hoort hem na het oordeel', { skip: geenBrowser(pw) }, async (t) => {
  const srv = await startServer({ env: { SMTP_URL: '' } });
  const browser = await pw.chromium.launch(browserOpties(pw, { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] }));
  t.after(async () => { await browser.close(); await stopNet(srv.child); });
  const post = (pad, body, tok) => fetch(srv.base + pad, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: JSON.stringify(body) }).then(r => r.json());
  const sch = await post(F + 'school/maak', { naam: 'De Linde', plaats: 'Zwolle' });
  await post('/api/office/school/decide', { code: sch.schoolCode, action: 'goedkeuren' }, (await post('/api/office/login', { code: 'RTG-OFFICE' })).token);
  const juf = await post(F + 'personeel/aanmeld', { schoolCode: sch.schoolCode, naam: 'Noor de Wit', rol: 'leraar' });
  await post(F + 'personeel/besluit', { schoolCode: sch.schoolCode, beheerToken: sch.beheerToken, personeelId: juf.personeelId, akkoord: true });
  const ik = { schoolCode: sch.schoolCode, personeelToken: juf.personeelToken };
  const klas = await post(F + 'leraar/klas/maak', { ...ik, naam: '3A', trap: 'po', fase: 'po-g3' });
  const g = await post('/api/foundation/gezin/maak', { gezinsnaam: 'Fam Aya', naam: 'Ouder', pin: '1234' });
  const kind = (await post('/api/foundation/gezin/profiel/maak', { code: g.code, token: g.token, naam: 'Aya', rol: 'kind', groep: 'kind', geboortedatum: '2016-05-02' })).profiel;
  const token = (await post('/api/foundation/gezin/profiel/kies', { gezinscode: g.gezinscode, profielId: kind.id })).token;
  const leerling = { code: g.code, token, klasCode: klas.code };
  await post(F + 'koppel', leerling);

  const pagina = async (breed) => {
    const page = await (await browser.newContext({ viewport: { width: breed, height: 900 } })).newPage(), fouten = []; letOpFouten(page, fouten);
    return { page, fouten };
  };
  const past = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  const plaat = async (page, vak, naam) => { if (process.env.RTG_BEELD) await page.locator(vak).first().screenshot({ path: process.env.RTG_BEELD + naam + '.png' }); };

  for (const [breed, soort] of [[1280, 'geluid'], [390, 'video']]) {
    const { opdracht } = await post(F + 'opdracht/maak', { ...ik, klasCode: klas.code, titel: 'Werkstuk ' + breed, uitleg: 'Schrijf iets.' });
    await post(F + 'opdracht/inleveren', { ...leerling, opdrachtId: opdracht.id, tekst: 'Mijn werk over bijen.' });
    const { page, fouten } = await pagina(breed);
    await page.goto(srv.base + '/apps/schoolpartner.html');
    await page.evaluate(() => localStorage.setItem('rtg_cookieinfo_v1', '1'));
    await page.fill('#inCode', sch.schoolCode); await page.fill('#inToken', juf.personeelToken); await page.click('#inGa');
    await page.waitForSelector('#vLeraar', { state: 'visible' });
    await naarWerk(page, klas.code);
    await page.click('[data-owerk^="' + opdracht.id + '|"]');
    await page.waitForSelector('[data-gesproken]');
    await page.fill('#opdFeedback', 'Dit typte ik al.');
    await page.click('[data-spreek="' + soort + '"]');
    await page.click('text=Start de opname');
    await page.waitForFunction(() => /Neemt op: 0:0[2-9]/.test(document.querySelector('[data-spreekplek]').textContent), null, { timeout: 15000 });
    await page.click('text=Stop de opname');
    await page.waitForSelector('[data-spreekplek] textarea');
    await page.click('text=Zet klaar');
    assert.match(await page.innerText('[data-spreekuitleg]'), /Schrijf er eerst kort bij/);
    await page.fill('[data-spreekplek] textarea', ZIN);
    await plaat(page, '[data-gesproken]', breed + '-opname');
    await page.click('text=Zet klaar');
    await page.waitForSelector('[data-gesprokenlijst] [data-bijlees]');
    assert.match(await page.innerText('[data-gesprokenlijst]'), /inleiding sterk/);
    assert.equal(await page.inputValue('#opdFeedback'), 'Dit typte ik al.', 'getypte feedback blijft staan');
    await page.click('[data-gesprokenlijst] [data-bijlees]');
    await page.waitForFunction((s) => { const e = document.querySelector('[data-gesprokenlijst] ' + s); return e && e.readyState >= 1; }, soort === 'geluid' ? 'audio' : 'video');
    assert.ok(await past(page), 'niets loopt buiten beeld op ' + breed);
    await plaat(page, '[data-werkvak="' + opdracht.id + '"]', breed + '-leraar');

    const mijn = async () => (await post(F + 'opdracht/mijn', leerling)).opdrachten.find(o => o.id === opdracht.id);
    assert.deepEqual((await mijn()).gesproken, []);
    await page.click('#opdOordeel');
    await page.waitForSelector('[data-gesproken]', { state: 'detached' });
    assert.equal((await mijn()).gesproken.length, 1);
    assert.deepEqual(fouten, []);

    const kindzicht = await pagina(breed), kp = kindzicht.page;
    await kp.goto(srv.base + '/apps/foundation/school.html', { waitUntil: 'domcontentloaded' });
    await kp.evaluate((s) => { localStorage.setItem('rtf_sessie', JSON.stringify(s)); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); },
      { code: g.code, token, profiel: { id: kind.id, naam: 'Aya', beheerder: false, geboortedatum: '2016-05-02' } });
    kindzicht.fouten.length = 0;
    await kp.goto(srv.base + '/apps/foundation/school.html', { waitUntil: 'domcontentloaded' });
    const knop = kp.locator('[data-bijtoon^="' + klas.code + '|' + opdracht.id + '|"]');
    await knop.waitFor({ state: 'attached' });
    await knop.waitFor();
    assert.match(await kp.locator('div:has(> b:text("Je leraar zegt:"))').last().innerText(), /inleiding sterk/);
    await knop.click();
    await kp.waitForSelector(soort === 'geluid' ? '[data-bijbeeld] audio' : '[data-bijbeeld] video');
    assert.ok(await past(kp), 'leerling: niets loopt buiten beeld op ' + breed);
    await plaat(kp, 'div:has(> b:text("Je leraar zegt:"))', breed + '-leerling');
    assert.deepEqual(kindzicht.fouten, []);
  }
});

// de klas openen en dan het deel met de opdrachten
async function naarWerk(page, klas) {
  await page.click('[data-klas="' + klas + '"]');
  await page.waitForSelector('[data-owerk]', { state: 'attached' });
}
