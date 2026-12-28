/* Scherm-test voor RTG Scanner: foto's kiezen (de weg die ook zonder camera
   werkt), de paginastrook, en bewaren als PDF die als gewoon bestand in de
   Bestanden-kluis belandt (map Scans). Camera-opname gebruikt een virtueel
   Chromium-apparaat; dit kwalificeert geen fysieke camera. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, stop, letOpFouten, laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const fs = require('fs');
const os = require('os');
const path = require('path');

const pw = laadPlaywright();
const {openActie,weergaven}=require('./lib/persoonlijk-ds');

const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==', 'base64');

test('Scanner: foto\'s kiezen, de strook vult zich en de PDF landt in de kluis',
  { skip: geenBrowser(pw) }, async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-scanner-e2e-'));
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  let browser;
  try {
    const u = Date.now().toString().slice(-8);
    const reg = await fetch(base + '/api/auth/register', { method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Scanlid', email: 'sc' + u + '@x.nl', phone: '06' + u,
        password: 'geheim123', geboortedatum: '1987-01-01', geslacht: 'm', tier: 'rtg', pasApp: 'rtg' }) }).then(r => r.json());

    browser = await pw.chromium.launch(browserOpties(pw, { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] }));
    const page = await browser.newPage({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});

    /* DE WEDLOOP WORDT HIER EXPRES GEWONNEN, NIET AFGEWACHT.

       Het zoeken van de map Scans kost twee verzoeken. Wie sneller klikt dan
       die twee, bewaarde vroeger met `map: null`: het bestand landde naast de
       map terwijl de melding wel "map Scans" zei. Op een rustige machine won
       de server die wedloop altijd en zag deze toets er niets van; op een
       belaste CI-runner viel hij om (job 95666993170, 18 augustus 2026) --
       precies de toets die alleen bij pech iets vindt.

       Deze vertraging maakt er een echte toets van: zonder de wachtende
       zoekMap() in apps/scanner/app.js zakt hij nu altijd. */
    await page.addInitScript(() => {
      const echt = window.fetch;
      window.fetch = function (p, o) {
        if (String(p).includes('/api/bestanden/mijn'))
          return new Promise(r => setTimeout(() => r(echt(p, o)), 1200));
        return echt(p, o);
      };
    });
    const fouten = [];
    letOpFouten(page, fouten);
    await page.goto(base + '/apps/scanner.html', { waitUntil: 'domcontentloaded' });
    await page.evaluate(t => {
      localStorage.setItem('rtg_member_token', t);
      localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1');
    }, reg.token);
    await page.goto(base + '/apps/scanner.html', { waitUntil: 'domcontentloaded' });

    await openActie(page,'Open de camera');
    await page.waitForFunction(()=>document.querySelector('#beeld').videoWidth>0);
    assert.equal(await page.locator('#beeldWrap').isVisible(),true);
    await openActie(page,'Leg deze pagina vast');
    await page.locator('#strook .pag').waitFor();
    await openActie(page,'Camera sluiten');
    assert.equal(await page.locator('#beeldWrap').isVisible(),false);
    assert.equal(await page.evaluate(()=>document.querySelector('#beeld').srcObject.getTracks().every(t=>t.readyState==='ended')),true);
    await openActie(page,'Pagina 1 weghalen');
    const keuze=page.waitForEvent('filechooser');
    await openActie(page,"Foto's kiezen");
    await keuze;

    /* twee foto's kiezen -> twee pagina's in de strook, bewaarknoppen zichtbaar */
    await page.setInputFiles('#kies', [
      { name: 'blz1.jpg', mimeType: 'image/jpeg', buffer: JPEG },
      { name: 'blz2.jpg', mimeType: 'image/jpeg', buffer: JPEG }
    ]);
    await page.waitForFunction(() => document.querySelectorAll('#strook .pag').length === 2, null, { timeout: 8000 });

    /* een pagina weghalen kan gewoon */
    await openActie(page,'Pagina 1 weghalen');
    await page.waitForFunction(() => document.querySelectorAll('#strook .pag').length === 1, null, { timeout: 8000 });

    await weergaven(page,'scanner');
    await page.route('**/api/bestanden/upload',r=>r.fulfill({status:503,contentType:'text/plain',body:'Niet beschikbaar'}));
    await openActie(page,'Bewaar als PDF');
    await page.locator('#melding').getByText(/Het resultaat is niet bevestigd/).waitFor();
    assert.equal(await page.locator('#strook .pag').count(),1,'een onbevestigde upload wist de lokale pagina niet');
    await page.unroute('**/api/bestanden/upload');

    /* bewaren als PDF -> de kluis heeft een scan-*.pdf in de map Scans */
    await openActie(page,'Bewaar als PDF');
    await page.waitForFunction(() => /bewaard in je kluis/.test(document.querySelector('#melding').textContent), null, { timeout: 8000 });
    const kluis = await fetch(base + '/api/bestanden/mijn', { method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + reg.token },
      body: '{}' }).then(r => r.json());
    const map = kluis.mappen.find(m => m.naam === 'Scans');
    const pdf = kluis.items.find(x => /^scan-.*\.pdf$/.test(x.naam));
    assert.ok(map && pdf && pdf.map === map.id, 'de PDF staat als gewoon bestand in de map Scans');
    assert.equal(pdf.mime, 'application/pdf');

    await page.reload({waitUntil:'networkidle'});
    assert.equal(await page.locator('#strook .pag').count(),0,'bewaarde pagina blijft niet in het lokale concept staan');
    assert.deepEqual(fouten, [], 'geen JS-fouten op de pagina');
  } finally {
    if (browser) try { await browser.close(); } catch (e) {}
    if (child) try { await stop(child); } catch (e) {}
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
  }
});

/* DE KEERZIJDE VAN HET ONTHOUDEN. Sinds het bewaren op EEN belofte wacht, kan
   die belofte ook mislukken -- en een onthouden mislukking zou het bewaren
   voorgoed dichtzetten, zonder dat er iets op het scherm verandert. Daarom
   vervalt de belofte bij een fout, en daarom staat die regel hier vast: eerste
   klik meldt de storing, tweede klik bewaart gewoon. */
test('een mislukte zoektocht naar de map Scans blokkeert het bewaren niet voorgoed',
  { skip: geenBrowser(pw) }, async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-scanner-hertry-'));
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  let browser;
  try {
    const u = Date.now().toString().slice(-8);
    const reg = await fetch(base + '/api/auth/register', { method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Scanlid', email: 'sr' + u + '@x.nl', phone: '06' + u,
        password: 'geheim123', geboortedatum: '1987-01-01', geslacht: 'm', tier: 'rtg', pasApp: 'rtg' }) }).then(r => r.json());

    browser = await pw.chromium.launch(browserOpties(pw, { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] }));
    const page = await browser.newPage({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
    /* De EERSTE zoektocht valt om, de tweede niet. Zo staat er een storing waar
       een mens overheen kan klikken, en geen dode knop. */
    await page.addInitScript(() => {
      let eerste = true;
      const echt = window.fetch;
      window.fetch = function (p, o) {
        if (String(p).includes('/api/bestanden/mijn') && eerste) {
          eerste = false;
          return new Promise((resolve,reject)=>{ window.scannerMapWeiger=()=>reject(new Error('kluis onbereikbaar')); });
        }
        return echt(p, o);
      };
    });
    await page.goto(base + '/apps/scanner.html', { waitUntil: 'domcontentloaded' });
    await page.evaluate(t => {
      localStorage.setItem('rtg_member_token', t);
      localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1');
    }, reg.token);
    await page.goto(base + '/apps/scanner.html', { waitUntil: 'domcontentloaded' });

    await page.setInputFiles('#kies', [{ name: 'blz1.jpg', mimeType: 'image/jpeg', buffer: JPEG }]);
    await page.waitForFunction(() => document.querySelectorAll('#strook .pag').length === 1, null, { timeout: 8000 });

    await openActie(page,'Bewaar als PDF');
    await page.evaluate(()=>window.scannerMapWeiger());
    await page.waitForFunction(() => /onbereikbaar/.test(document.querySelector('#melding').textContent),
      null, { timeout: 8000 });

    await openActie(page,'Bewaar als PDF');
    await page.waitForFunction(() => /bewaard in je kluis/.test(document.querySelector('#melding').textContent),
      null, { timeout: 8000 });

    const kluis = await fetch(base + '/api/bestanden/mijn', { method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + reg.token },
      body: '{}' }).then(r => r.json());
    const map = kluis.mappen.find(m => m.naam === 'Scans');
    const pdf = kluis.items.find(x => /^scan-.*\.pdf$/.test(x.naam));
    assert.ok(map && pdf && pdf.map === map.id, 'na de tweede poging staat de PDF gewoon in de map Scans');
  } finally {
    if (browser) try { await browser.close(); } catch (e) {}
    if (child) try { await stop(child); } catch (e) {}
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
  }
});
