/* RTG DEV IN EEN ECHTE BROWSER -- want dit is de bewering die alleen daar valt
   na te rekenen.

   Alles wat `rtg dev` belooft, hangt aan drie dingen die je met curl niet ziet:

     1. de app draait in een IFRAME met sandbox="allow-scripts" en dus op een
        NAAMLOZE herkomst -- geen cookies, geen opslag van de gastheer;
     2. de brugklant is geinjecteerd voordat de eigen code van de app draait, dus
        `RTG.roep()` bestaat zonder dat de app iets laadt;
     3. een weigering komt als OBJECT aan, niet als zin: `e.code`, `e.hoe`.

   Die derde is de reden dat dit bestand er is. Hij is met een nagebouwd venster
   al getoetst (test/brugklant.test.js, toets 8), maar postMessage door een
   sandbox-iframe is precies het stuk dat een nabouw niet bewijst.

   Geen browser? Dan slaat deze toets over -- dezelfde afspraak als de andere
   e2e-bestanden in dit huis (test/browser.js).

   Draai los: node --test test/rtg-dev.e2e.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper');
const rtg = require('../scripts/rtg');
const dev = require('../scripts/rtg-dev');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-dev-e2e-'));
const POORT = 4457;
const stil = (fn) => { const o = console.log; console.log = () => {}; try { return fn(); } finally { console.log = o; } };

let server = null;
function start() {
  const map = path.join(TMP, 'app');
  stil(() => rtg.opdrachtNew([map]));
  /* De app vraagt in het sjabloon alleen profiel.basis. Voor deze toets moet er
     ook iets zijn dat WEL wordt gevraagd maar straks kan worden ingetrokken --
     dat is de weg die we willen zien. */
  const mPad = path.join(map, 'manifest.json');
  const m = JSON.parse(fs.readFileSync(mPad, 'utf8'));
  m.machtigingen = [{ id: 'profiel.basis', doel: 'aanspreken' }];
  fs.writeFileSync(mPad, JSON.stringify(m, null, 2));
  server = stil(() => dev([map, '--poort', String(POORT)], { leesBundel: rtg.leesBundel, kleur: false }));
  return new Promise((klaar) => setTimeout(klaar, 400));
}

test('rtg dev in een echte browser', async (t) => {
  const pw = laadPlaywright();
  if (geenBrowser(pw)) { t.skip(geenBrowser(pw)); return; }
  await start();
  const browser = await pw.chromium.launch(browserOpties(pw));
  let geefScriptVrij;
  try {
    const pagina = await browser.newPage();
    const scriptWacht = new Promise(resolve => { geefScriptVrij = resolve; });
    await pagina.route('**/cel/app.js', async route => { await scriptWacht; await route.continue(); });
    const consolefouten = [];
    pagina.on('console', (m) => { if (m.type() === 'error') consolefouten.push(m.text()); });
    await pagina.goto('http://localhost:' + POORT + '/', { waitUntil: 'domcontentloaded' });

    // 1 -- het kader draagt precies een sandbox-vlag en geen apparaatrechten
    const kader = pagina.locator('#cel');
    assert.equal(await kader.getAttribute('sandbox'), 'allow-scripts',
      'elke vlag erbij geeft de cel iets terug wat hij niet hoort te hebben');
    assert.equal(await kader.getAttribute('allow'), '', 'geen camera, geen microfoon');

    // 2 -- RTG.roep() bestaat in de cel zonder dat de app iets laadt
    const cel = pagina.frameLocator('#cel');
    await cel.locator('#knop').waitFor();
    assert.equal(await cel.locator('#knop').isDisabled(), true, 'De app neemt geen klik aan voordat haar bediening klaar is.');
    geefScriptVrij();
    await cel.locator('#knop').click();
    await pagina.waitForFunction(() => {
      const f = document.querySelector('#cel');
      return f && f.contentWindow;
    });
    await cel.locator('#uit').filter({ hasText: 'Havik' }).waitFor();
    const gelukt = await cel.locator('#uit').textContent();
    assert.match(gelukt, /Havik/, 'de codenaam van het synthetische lid hoort terug te komen');
    assert.match(gelukt, /lifestyle/);
    assert.doesNotMatch(gelukt, /undefined/);

    // 3 -- de machtiging intrekken, en dan komt de weigering MET velden aan
    await pagina.locator('input[data-id="profiel.basis"]').uncheck();
    await cel.locator('#knop').click();
    await cel.locator('#uit').filter({ hasText: 'RTG_MACHTIGING_NIET_VERLEEND' }).waitFor();
    const geweigerd = await cel.locator('#uit').textContent();
    assert.match(geweigerd, /RTG_MACHTIGING_NIET_VERLEEND/,
      'de code hoort in de cel aan te komen en niet alleen de zin');
    assert.match(geweigerd, /Alleen het lid kan dit aanzetten/,
      'en `hoe` ook -- dat is het veld waar een uitgever werkelijk iets aan heeft');

    // 4 -- de gastheer laat zien wat er over de brug ging
    const log = await pagina.locator('#log').textContent();
    assert.match(log, /profiel\.wieBenIk/);
    assert.match(log, /RTG_MACHTIGING_NIET_VERLEEND/);

    /* 5 -- en er is onderweg niets stukgegaan in de console.

       "Failed to load resource ... 403" hoort er WEL bij en is geen defect: een
       browser meldt elke niet-2xx als consolefout, en die 403 is precies de
       weigering die deze toets zelf uitlokt. Wat overblijft zijn echte
       scriptfouten -- en die horen er niet te zijn. */
    const echt = consolefouten.filter(t2 => !/favicon/i.test(t2) && !/Failed to load resource/i.test(t2));
    assert.deepEqual(echt, [], 'de cel hoort zonder scriptfouten te draaien');
    assert.ok(consolefouten.some(t2 => /403/.test(t2)),
      'en de opzettelijke weigering hoort wel degelijk een 403 te zijn geweest');
  } finally {
    if (geefScriptVrij) geefScriptVrij();
    await browser.close();
  }
});

test.after(() => {
  if (server) server.close();
  fs.rmSync(TMP, { recursive: true, force: true });
});

test('rtg new --samen draait dezelfde bevestigingslus en de echte machtigingsgrens', async t => {
  const pw = laadPlaywright();
  if (geenBrowser(pw)) { t.skip(geenBrowser(pw)); return; }
  const map = path.join(TMP, 'samen-proef'); stil(() => rtg.opdrachtNew([map, '--samen']));
  const dienst = stil(() => dev([map, '--poort=4458'], { leesBundel: rtg.leesBundel, kleur: false, stil: true }));
  if (!dienst.listening) await new Promise(resolve => dienst.once('listening', resolve));
  const browser = await pw.chromium.launch(browserOpties(pw));
  try {
    const pagina = await browser.newPage(), fouten = [];
    letOpFouten(pagina, fouten);
    await pagina.goto('http://localhost:4458/'); const cel = pagina.frameLocator('#cel');
    await cel.locator('#tekst').fill('Mijn lokale gedeelde idee');
    pagina.once('dialog', d => d.dismiss()); await cel.locator('#deel button').click();
    await cel.locator('#status').filter({ hasText: 'Niet gedeeld' }).waitFor();
    pagina.once('dialog', d => d.accept()); await cel.locator('#deel button').click();
    await cel.locator('#status').filter({ hasText: 'Gedeeld na jouw bevestiging' }).waitFor();
    await cel.locator('#bijdragen').filter({ hasText: 'Mijn lokale gedeelde idee' }).waitFor();
    await cel.locator('summary').click();
    pagina.once('dialog', d => { assert.match(d.message(), /Mijn lokale gedeelde idee/); return d.accept(); });
    await cel.getByRole('button', { name: 'Definitief wissen' }).click();
    await cel.locator('#bijdragen').filter({ hasText: 'geen zichtbare bijdragen' }).waitFor();
    const foto = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAADHRFWHRHUFMANTIuMSw0LjMwjiV2AAAAFUlEQVR4nGOokNP4D8IMJxZE/QdhAEXMCP2u5XZBAAAAAElFTkSuQmCC', 'base64');
    // A wordt tijdens het lezen geannuleerd. Een late echte FileReader van A
    // mag de inmiddels geopende vraag B niet vrijgeven voor een derde vraag.
    await pagina.evaluate(() => {
      window.echteFotoLezer = FileReader;
      window.FileReader = class extends FileReader {
        readAsDataURL(f) { window.laatFotoALezen = () => {
          this.addEventListener('loadend', () => { window.fotoALaatGelezen = true; }); super.readAsDataURL(f);
        }; }
      };
      window.fotoVraagA = RTGAppstoreMedia.kies().catch(e => e.message);
    });
    await pagina.locator('dialog input[type=file]').setInputFiles({ name: 'traag.png', mimeType: 'image/png', buffer: foto });
    await pagina.locator('dialog textarea').fill('Vertraagde foto A');
    await pagina.getByRole('button', { name: 'Bewaren in deze app' }).click();
    await pagina.getByRole('button', { name: 'Annuleren', exact: true }).click();
    assert.match(await pagina.evaluate(() => window.fotoVraagA), /geen foto gekozen/);
    await pagina.evaluate(() => {
      window.FileReader = window.echteFotoLezer;
      window.fotoVraagB = RTGAppstoreMedia.kies().catch(e => e.message); window.laatFotoALezen();
    });
    await pagina.waitForFunction(() => window.fotoALaatGelezen === true);
    await pagina.evaluate(() => {
      window.derdeFotoVraag = null;
      RTGAppstoreMedia.kies().then(() => { window.derdeFotoVraag = 'derde vraag uitgevoerd'; }, e => { window.derdeFotoVraag = e.message; });
    });
    await pagina.waitForFunction(() => window.derdeFotoVraag !== null);
    const derde = await pagina.evaluate(() => window.derdeFotoVraag);
    assert.match(derde, /Rond eerst de open RTG-vraag af/);
    assert.equal(await pagina.locator('dialog[open]').count(), 1);
    await pagina.getByRole('button', { name: 'Annuleren', exact: true }).click();
    assert.match(await pagina.evaluate(() => window.fotoVraagB), /geen foto gekozen/);
    const kiesFoto = cel.getByRole('button', { name: 'Foto kiezen via RTG' });
    await kiesFoto.hover();
    await kiesFoto.click();
    await pagina.locator('dialog input[type=file]').setInputFiles({ name: 'lokaal.png', mimeType: 'image/png', buffer: foto });
    await pagina.locator('dialog textarea').fill('Mijn lokale foto'); await pagina.getByRole('button', { name: 'Bewaren in deze app' }).click();
    await cel.locator('#fotostand').filter({ hasText: 'klaar' }).waitFor();
    await cel.locator('#tekst').fill('Mijn lokale fotobijdrage'); await cel.locator('#deel button').click();
    await pagina.locator('dialog img').waitFor(); await pagina.getByRole('button', { name: 'Deze tekst en foto delen' }).click();
    await cel.locator('#bijdragen').filter({ hasText: 'Mijn lokale fotobijdrage' }).waitFor();
    await pagina.locator('input[data-id="samen.deelnemen"]').uncheck();
    await cel.locator('#ververs').click();
    await cel.locator('#status').filter({ hasText: 'niet verleend' }).waitFor();
    assert.deepEqual(fouten, []);
  } finally { await browser.close(); await new Promise(resolve => dienst.close(resolve)); }
});
