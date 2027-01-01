/* Scherm-test voor de RTG Werkruimte: stap 5 (werkruimtes bewaren en
   terughalen) en stap 6 (het commandopalet) uit WERKRUIMTE.md.

   Wat hier bewezen wordt is dat de kamer ECHT terugkomt -- niet dat er een
   knop staat. Een werkruimte die je kunt bewaren maar niet terugkrijgt is
   erger dan geen werkruimte: dan denk je dat je werk veilig staat.

   Draait alleen waar een browser beschikbaar is; anders overgeslagen.
   Draai: npm run e2e */
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, stopHard, letOpFouten, laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const fs = require('fs');
const os = require('os');
const path = require('path');

const pw = laadPlaywright();

test('Werkruimte: een kamer bewaren, leeghalen en met een klik terughalen',
  { skip: geenBrowser(pw) }, async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-wr-'));
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  let browser;
  try {
    browser = await pw.chromium.launch(browserOpties(pw));
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const fouten = [];
    letOpFouten(page, fouten);
    await page.goto(base + '/apps/werkruimte.html', { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => { try { localStorage.setItem('rtg_cookieinfo_v1', '1'); } catch (e) {} });
    await page.goto(base + '/apps/werkruimte.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.rtg-surface[data-actief]', { timeout: 15000 });
    await page.waitForSelector('.ds-edge__balk', { state: 'attached' });

    // de ruimte begint met twee surfaces
    const begin = await page.evaluate(() => RTGSchil.surfaces.map(s => s.id));
    assert.deepEqual(begin.sort(), ['agenda', 'reizen'], 'de tafel hoort niet leeg te beginnen');

    // De native werkvloer toont twee echte kaders; mobiel blijft één actief.
    const zichtbareVlakken = () => page.locator('.rtg-surface:visible');
    assert.equal(await zichtbareVlakken().count(), 2);
    async function binnenWerkvloer() {
      const m = await page.evaluate(() => {
        const v = document.querySelector('.rtg-werkruimte').getBoundingClientRect();
        return [...document.querySelectorAll('.rtg-surface:not([hidden])')].map(e => {
          const r=e.getBoundingClientRect(); return {breed:r.width,hoog:r.height,binnen:r.left>=v.left&&r.right<=v.right+1&&r.top>=v.top&&r.bottom<=v.bottom+1};
        });
      });
      assert.ok(m.every(v=>v.binnen&&v.hoog>=350&&v.breed>=280),JSON.stringify(m));
    }
    await binnenWerkvloer();
    await page.setViewportSize({width:390,height:844});
    await page.waitForFunction(()=>document.querySelectorAll('.rtg-surface:not([hidden])').length===1);
    await binnenWerkvloer();
    await page.setViewportSize({width:1440,height:900});
    await page.waitForFunction(()=>document.querySelectorAll('.rtg-surface:not([hidden])').length===2);
    await binnenWerkvloer();

    // er komt er een bij, en dan bewaren we de kamer
    await page.evaluate(() => RTGSchil.open('office', { naam: 'Documenten', url: '/apps/office.html', kort: 'Documenten' }));
    await page.evaluate(() => RTGSchil.bewaarRuimte('Mijn Directie'));
    const bewaard = await page.evaluate(() => RTGSchil.ruimtes);
    assert.deepEqual(bewaard, ['Mijn Directie']);

    // alles dicht: de kamer is nu echt weg van het scherm
    await page.evaluate(() => RTGSchil.surfaces.forEach(s => RTGSchil.sluit(s.id)));
    assert.equal(await page.evaluate(() => RTGSchil.surfaces.length), 0);

    /* EN NU TERUG. Dit is waar het om gaat: een klik en de hele kamer staat er,
       met dezelfde apps op dezelfde adressen. */
    await page.click('#zoek');
    await page.fill('#paletIn', 'Mijn Directie');
    assert.match(await page.locator('#paletLijst').textContent(), /Mijn Directie/);
    await page.keyboard.press('Escape');
    await page.click('[data-ruimte="Mijn Directie"]');
    await page.waitForFunction(() => RTGSchil.surfaces.length === 3, { timeout: 8000 });
    const terug = await page.evaluate(() => RTGSchil.surfaces.map(s => ({ id: s.id, url: s.url })));
    assert.deepEqual(terug.map(s => s.id).sort(), ['agenda', 'office', 'reizen']);
    assert.deepEqual(terug.find(s => s.id === 'office').url, '/apps/office.html',
      'een teruggehaalde surface hoort dezelfde app te openen, niet een lege doos');

    /* WAT ER NIET IN MAG. Een werkruimte is een meubelplan; zou er inhoud of
       een sessie in staan, dan was hij een tweede administratie en een
       sluiproute langs de rechten. */
    const opslag = await page.evaluate(() => localStorage.getItem('rtg_werkruimtes_v1'));
    const plan = JSON.parse(opslag);
    for (const s of plan['Mijn Directie']) {
      assert.deepEqual(Object.keys(s).filter(k => !['id', 'naam', 'url', 'zoom', 'vak'].includes(k)), [],
        'een bewaarde surface hoort alleen een meubelplan te zijn: ' + JSON.stringify(s));
    }

    // Hetzelfde palet opent een app, sluit met Enter en annuleert met Escape.
    await page.keyboard.press('Control+k');
    await page.waitForSelector('#palet:not([hidden])');
    await page.fill('#paletIn', 'Bestanden');
    assert.match(await page.locator('#paletLijst').textContent(), /Bestanden/);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => RTGSchil.surfaces.some(s => s.id === 'bestanden'));
    assert.equal(await page.locator('#palet').isVisible(), false);
    await page.keyboard.press('Control+k');
    await page.waitForSelector('#palet:not([hidden])');
    const voor = await page.evaluate(() => RTGSchil.surfaces.length);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#palet').isVisible(), false);
    assert.equal(await page.evaluate(() => RTGSchil.surfaces.length), voor);
    // De bestaande gebeurtenis blijft dezelfde zoekingang aanroepen.
    await page.evaluate(() => document.querySelector('[data-dock-zoek]').click());
    await page.waitForSelector('#palet:not([hidden])');
    await page.keyboard.press('Escape');

    assert.deepEqual(fouten, [], 'de werkruimte hoort zonder consolefouten te draaien');
  } finally {
    if (browser) await browser.close().catch(() => {});
    /* Eerst wachten tot de server echt weg is. Alleen child.kill() verstuurt
       het signaal; onder runnerdruk schreef het proces daarna nog in TMP en
       verloor rmSync de race met ENOTEMPTY. */
    await stopHard(child);
    fs.rmSync(TMP, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});
