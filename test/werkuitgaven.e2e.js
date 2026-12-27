/* ============================================================================
   HET WERK OS: DE MODULE UITGAVEN, IN EEN ECHTE BROWSER.

   De routes van een uitgave zijn beproefd in test/bedrijfuitgave.test.js. Deze
   toets gaat over de knoppen: kan een mens op het scherm een uitgave indienen,
   ziet hij waarom hij hem zelf niet goedkeurt, en kan een ANDER hem daarna
   goedkeuren en als betaald noteren -- zonder dat hij een route hoeft te kennen.

   En hij houdt vast dat het scherm de zin van de server voluit toont: een
   weigering van de grendel ("u diende deze uitgave in") hoort de mens te lezen,
   niet een algemene fout. Die zinnen zijn het halve product.

   De tweede toets legt de keten van werkruimte naar zaak op de SCHERMEN: Concern
   (entiteit, onderneming, zaak) en daarna Werk OS (entiteit kiezen, de zaak laten
   meelezen). De routes daarvoor bestonden al een tijd, maar geen scherm riep ze
   aan; toetsen langs de routes (test/marketing-werkos-keten.test.js) zagen dat niet.

   Draait alleen waar een browser is.
   ========================================================================== */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, letOpFouten, laadPlaywright, browserOpties, geenBrowser, wachtOpTekst } = require('./helper');

const pw = laadPlaywright();
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-werkuitgaven-'));

test('een uitgave gaat op het scherm van indienen via een ander naar betaald', { skip: geenBrowser(pw) }, async () => {
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  let browser;
  try {
    const api = (pad, body) => fetch(base + '/api/bedrijf' + pad, { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json());
    const w = await api('/werkruimte/maak', { naam: 'Uitgavebedrijf', land: 'NL' });
    const LIDID = {};
    async function lid(naam, rollen) {
      const a = await api('/lid/aanmeld', { werkruimte: w.werkruimte, naam });
      await api('/lid/besluit', { werkruimte: w.werkruimte, beheerToken: w.beheerToken, lidId: a.lidId, akkoord: true });
      await api('/lid/rollen', { werkruimte: w.werkruimte, beheerToken: w.beheerToken, lidId: a.lidId, rollen });
      LIDID[a.lidToken] = a.lidId;
      return { werkruimte: w.werkruimte, lidToken: a.lidToken };
    }
    const FIN = await lid('Fenna', ['financieel']);
    const CFO = await lid('Chris', ['directie']);

    browser = await pw.chromium.launch(browserOpties(pw));
    const page = await (await browser.newContext({ serviceWorkers: 'block' })).newPage();
    const fouten = [];
    letOpFouten(page, fouten);

    async function als(sessie) {
      await page.goto(base + '/apps/werk.html', { waitUntil: 'domcontentloaded' });
      await page.evaluate(s => { localStorage.setItem('rtg_cookieinfo_v1', '1'); localStorage.setItem('rtg_werk_sessie', JSON.stringify(s)); }, sessie);
      await page.goto(base + '/apps/werk.html', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.RTGWerkModules && window.RTGWerkModules.MODULES.uitgaven &&
        !document.getElementById('inhoud').hidden, null, { timeout: 15000 });
      await page.evaluate(() => {
        document.getElementById('tabModules').click();
        const k = document.getElementById('mKeuze'); k.value = 'uitgaven';
        k.dispatchEvent(new Event('change'));
      });
      await page.waitForFunction(() => [...document.querySelectorAll('#mActie .kop')]
        .some(el => el.textContent.includes('Uitgave indienen')), null, { timeout: 15000 });
    }
    const vul = (id, waarde) => page.evaluate(([i, v]) => { document.getElementById(i).value = v; }, [id, waarde]);
    async function druk(nr, verwacht) {
      await page.evaluate(() => { document.getElementById('melding').textContent = ''; });
      await page.click('#mActie [data-doe="' + nr + '"]');
      await wachtOpTekst(page, verwacht, { in: '#melding' });
    }
    const lijst = () => page.evaluate(() => document.getElementById('mLijst').innerText.replace(/\s+/g, ' '));

    /* ---- de keuzelijst kent de module, en de betaalwijze staat erbij ---- */
    await als(FIN);
    assert.ok(await page.evaluate(() => [...document.querySelectorAll('#mKeuze option')].some(o => o.value === 'uitgaven')),
      'Uitgaven staat in de keuzelijst');
    await wachtOpTekst(page, /Betaalwijze/, { in: '#mExtra' });
    assert.match(await page.evaluate(() => document.getElementById('mExtra').innerText), /extern/, 'standaard buiten RTG');
    assert.match(await page.evaluate(() => document.getElementById('mExtra').innerText), /Tekenwijze[\s\S]*niet aan een entiteit gekoppeld/i,
      'de tekenwijze staat erbij, en zegt dat hij zonder koppeling niets doet');

    /* ---- indienen ---- */
    await vul('a_h0_omschrijving', 'Bureaustoelen');
    await vul('a_h0_begunstigde', 'Meubel BV');
    await vul('a_h0_bedrag', '420');
    await druk(0, /Ingediend/);
    await wachtOpTekst(page, /Bureaustoelen/, { in: '#mLijst' });
    const rij = await lijst();
    assert.match(rij, /wacht op goedkeuring/, 'de stand is berekend: ' + rij);
    assert.match(rij, /420\.00/);
    const id = await page.evaluate(() => (document.getElementById('mLijst').innerText.match(/id (\w+)/) || [])[1]);
    assert.ok(id, 'het id staat zichtbaar in de lijst, zodat een ander hem kan goedkeuren');

    /* ---- wie het recht niet draagt, leest waarom en blijft ingelogd ---- */
    await vul('a_h1_id', id);
    await druk(1, /recht "geld\.goedkeuren" niet/);
    assert.equal(await page.evaluate(() => !document.getElementById('inhoud').hidden && !!localStorage.getItem('rtg_werk_sessie')),
      true, 'een weigering op een recht is geen verkeerde sleutel: de sessie blijft');

    /* ---- een ander keurt goed en noteert betaald ---- */
    await als(CFO);
    await vul('a_h1_id', id);
    await druk(1, /./);
    await wachtOpTekst(page, /goedgekeurd/, { in: '#mLijst' });
    await vul('a_h2_id', id);
    await vul('a_h2_kenmerk', 'BANK-77');
    await druk(2, /Genoteerd als betaald/);
    await wachtOpTekst(page, /betaald \(extern, BANK-77\)/, { in: '#mLijst' });

    /* ---- de indiener keurt zijn eigen uitgave niet goed ---- */
    await vul('a_h0_omschrijving', 'Taxi');
    await vul('a_h0_begunstigde', 'Rit BV');
    await vul('a_h0_bedrag', '30');
    await druk(0, /Ingediend/);
    await wachtOpTekst(page, /Taxi/, { in: '#mLijst' });
    const eigen = await page.evaluate(() => (document.getElementById('mLijst').innerText.match(/Taxi[\s\S]*?id (\w+)/) || [])[1]);
    await vul('a_h1_id', eigen);
    await druk(1, /diende deze uitgave in/);

    /* ---- RTG Rekening staat standaard uit, en het scherm zegt dat ---- */
    await page.selectOption('#a_h4_wijze', 'rekening');
    await druk(4, /niet aangezet/);
    await page.selectOption('#a_h4_wijze', 'entiteit');
    await druk(4, /die een RTG-rekening heeft/);

    /* ---- betalen vanaf de entiteit kan alleen met die betaalwijze ---- */
    await vul('a_h3_id', id);
    await druk(3, /betaalt niet vanaf een entiteit|al betaald/);

    /* ---- de eigen tekengrens zet een ander ---- */
    await vul('a_h7_lidId', LIDID[CFO.lidToken]);
    await vul('a_h7_bedrag', '1');
    await druk(7, /eigen tekengrens zet een ander/);

    /* ---- de tekenwijze vraagt eerst een gekoppelde entiteit, en zegt dat ---- */
    await page.selectOption('#a_h5_wijze', 'bestuur');
    await druk(5, /niet aan een entiteit/);

    assert.deepEqual(fouten, [], 'geen scriptfouten: ' + fouten.join(' | '));
  } finally {
    if (browser) await browser.close();
    child.kill();
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
  }
});

test('de eigenaar legt de keten van werkruimte naar zaak op de schermen, en een klik zonder keuze zet niets terug', { skip: geenBrowser(pw) }, async () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-werkketen-'));
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: map, DEMO_SUPPLIER: 'KIKUNOI' } });
  let browser;
  try {
    const goed = async (pad, body, token) => {
      const r = await fetch(base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
      const uit = await r.json(); assert.equal(r.status, 200, pad + ' ' + JSON.stringify(uit).slice(0, 300)); return uit;
    };
    /* Opzet langs de routes: een ondernemer die beheerder is van een bestaande zaak, met een
       onderneming en een werkruimte. In productie hangt zijn lidmaatschap vanzelf aan zijn account. */
    const login = 'keten-' + Date.now() + '@example.test', password = 'Test-werkgever-123!';
    const lid = (await goed('/api/auth/register', { name: 'Ondernemer', email: login, password, phone: '0612345678', geboortedatum: '1985-01-01', tier: 'rtg', pasApp: 'rtg' })).token;
    const zaak = (await goed('/api/supplier/login', { username: 'rahul', password: 'Imran' })).token;
    const uitnodiging = await goed('/api/supplier/staff/invite', { name: 'Ondernemer', role: 'manager', func: 'Directie' }, zaak);
    const code = (await goed('/api/supplier/staff/join', { bedrijf: uitnodiging.bedrijf, kassacode: uitnodiging.invite.kassacode, login, password })).code;
    await goed('/api/onderneming/nieuw', { naam: 'Mijn Proefbedrijf' }, lid);
    const w = await goed('/api/bedrijf/werkruimte/maak', { naam: 'Proefwerkruimte', land: 'NL' });
    const a = await goed('/api/bedrijf/lid/aanmeld', { werkruimte: w.werkruimte, naam: 'Ondernemer' });
    const beheer = { werkruimte: w.werkruimte, beheerToken: w.beheerToken, lidId: a.lidId };
    await goed('/api/bedrijf/lid/besluit', { ...beheer, akkoord: true });
    await goed('/api/bedrijf/lid/rollen', { ...beheer, rollen: ['directie'] });
    const sessie = { werkruimte: w.werkruimte, lidToken: a.lidToken };
    await goed('/api/bedrijf/lid/koppel', sessie, lid);

    browser = await pw.chromium.launch(browserOpties(pw));
    const page = await (await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } })).newPage();
    const fouten = []; letOpFouten(page, fouten);
    await page.goto(base + '/apps/concern.html', { waitUntil: 'domcontentloaded' });
    await page.evaluate(([t, s]) => { localStorage.setItem('rtg_cookieinfo_v1', '1'); localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_werk_sessie', JSON.stringify(s)); }, [lid, sessie]);
    await page.goto(base + '/apps/concern.html', { waitUntil: 'domcontentloaded' });

    /* ---- Concern: de entiteit, haar onderneming en haar zaak ---- */
    await page.fill('#nNaam', 'Proefbedrijf BV');
    await page.click('#nKnop');
    await wachtOpTekst(page, /onderneming en zaak/i, { in: '#hoofd' });
    const keten = page.locator('[data-keten]');
    await keten.locator('[data-keten-knop]').click();
    await wachtOpTekst(page, /Kies eerst een onderneming/, { in: '#melding' });
    await keten.locator('[data-keten-keuze]').selectOption({ label: 'Mijn Proefbedrijf' });
    await keten.locator('[data-keten-knop="onderneming"]').click();
    await wachtOpTekst(page, /Onderneming Mijn Proefbedrijf bij deze entiteit zetten/, { in: '[data-keten]' });
    await keten.locator('[data-keten-nee]').click();
    assert.equal((await goed('/api/concern/entiteiten', {}, lid)).entiteiten[0].onderneming, null, 'annuleren legt niets vast');
    await keten.locator('[data-keten-knop="onderneming"]').click();
    await keten.locator('[data-keten-ja]').click();
    await wachtOpTekst(page, /nog geen zaak/, { in: '[data-keten]' });
    await keten.locator('[data-keten-keuze]').selectOption(code);
    await keten.locator('[data-keten-knop="zaak"]').click();
    await wachtOpTekst(page, /aan deze onderneming koppelen/, { in: '[data-keten]' });
    await keten.locator('[data-keten-ja]').click();
    await wachtOpTekst(page, new RegExp('zaak ' + code), { in: '[data-keten]' });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'niets steekt op een telefoon buiten beeld');

    /* ---- Werk OS: de entiteit kiezen en de zaak laten meelezen ---- */
    const werk = async () => {
      await page.goto(base + '/apps/werk.html', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.RTGWerkModules && window.RTGWerkModules.MODULES.uitgaven && !document.getElementById('inhoud').hidden, null, { timeout: 15000 });
      await page.evaluate(() => { document.getElementById('tabModules').click(); const k = document.getElementById('mKeuze'); k.value = 'uitgaven'; k.dispatchEvent(new Event('change')); });
      await wachtOpTekst(page, /Zaak leest mee/, { in: '#mExtra' });
    };
    const kaart = (naam) => page.locator('#mActie .kaart').filter({ has: page.locator('.kop', { hasText: naam }) });
    const druk = async (naam, verwacht) => {
      await page.evaluate(() => { document.getElementById('melding').textContent = ''; });
      await kaart(naam).locator('[data-doe]').click();
      await wachtOpTekst(page, verwacht, { in: '#melding' });
      await wachtOpTekst(page, /Zaak leest mee/, { in: '#mExtra' });
    };
    const stand = async () => (await goed('/api/bedrijf/uitgaven', sessie));
    await werk();
    await wachtOpTekst(page, /Niet gekoppeld\. Kies hieronder uw entiteit/, { in: '#mExtra' });
    await druk('Zaak laten meelezen', /Geen zaak leest mee/);
    await druk('Koppel aan entiteit', /Kies aan welke entiteit/);
    await kaart('Koppel aan entiteit').locator('select').selectOption({ label: 'Proefbedrijf BV' });
    await druk('Koppel aan entiteit', /^Gekoppeld/);
    await wachtOpTekst(page, /hangt aan uw entiteit Proefbedrijf BV/, { in: '#mExtra' });
    assert.equal((await stand()).zaakLeest.stand, 'uit', 'koppelen alleen laat nog niemand meelezen');
    await kaart('Zaak laten meelezen').locator('select').selectOption('aan');
    await druk('Zaak laten meelezen', new RegExp('De afdelingen van zaak ' + code));

    /* ---- een klik zonder te kiezen verandert niets: de lijst begint bij wat er nu geldt ---- */
    await werk();
    assert.equal(await kaart('Zaak laten meelezen').locator('select').inputValue(), 'aan');
    await druk('Zaak laten meelezen', new RegExp('De afdelingen van zaak ' + code));
    await druk('Koppel aan entiteit', new RegExp('^Er is niets gewijzigd\\. .* Proefbedrijf BV\\. Meelezen door uw zaak staat aan\\. De afdelingen van zaak ' + code));
    const na = await stand();
    assert.deepEqual([na.zaakLeest.stand, na.zaakLeest.zaak, na.entiteit.naam], ['aan', code, 'Proefbedrijf BV']);

    /* ---- en losmaken is een eigen knop, die ook het meelezen stopt ---- */
    await druk('Maak los van de entiteit', /^Losgekoppeld/);
    const los = await stand();
    assert.deepEqual([los.zaakLeest.stand, los.entiteit.gekoppeld], ['uit', false]);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'niets steekt op een telefoon buiten beeld');
    assert.deepEqual(fouten, [], 'geen scriptfouten: ' + fouten.join(' | '));
  } finally {
    if (browser) await browser.close();
    child.kill();
    try { fs.rmSync(map, { recursive: true, force: true }); } catch (e) {}
  }
});
