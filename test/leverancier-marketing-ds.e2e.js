/* Het marketingscherm van een zaak (MARKETING.md par. 4), door een echte
   browser tegen een echte server; geen API-stubs.

   Wat hier vast moet staan: een manager kan zonder de API het merkdossier
   vastleggen, een agent laten schrijven en een voorstel goedkeuren, en pas dan
   staat er iets op De Salon. Hij keurt goed wat hij ZIET: te lange tekst, een
   verkeerd woord, een half moment of een tekst die een collega net veranderde gaan
   niet de deur uit, en wat hij typte blijft staan. Een uitkomst staat op de kaart en
   verdwijnt niet vanzelf. Een deel dat niet laadt, neemt de rest niet mee. Een
   medewerker zonder managerrecht ziet de uitleg van de server en geen formulier. Het
   scherm draagt alleen het ontwerpsysteem. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper');
const { decodeer, PAD } = require('../server/middleware/stijlbundel-rij');
const pw = laadPlaywright(), skip = geenBrowser(pw);
const ROUTE = '/apps/leverancier-marketing.html';
let srv, browser, manager, kok, buur, dataDir;

async function post(pad, body, auth) {
  const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json',
    ...(auth ? { Authorization: 'Bearer ' + auth } : {}) }, body: JSON.stringify(body || {}) });
  return { status: r.status, body: await r.json() };
}
async function open(auth, width = 390, voor, meer) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce', permissions: ['clipboard-read', 'clipboard-write'], ...meer });
  await ctx.addInitScript(t => { if (t) localStorage.setItem('rtg_sup_token', t); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, auth);
  const page = await ctx.newPage(), fouten = letOpFouten(page, []);
  if (voor) await voor(page);
  await page.goto(srv.base + ROUTE, { waitUntil: 'domcontentloaded' });
  return { ctx, page, fouten };
}
async function alleenOntwerpsysteem(page) {
  const hrefs = await page.evaluate(() => [...document.styleSheets].map(s => s.href).filter(Boolean));
  for (const h of hrefs) {
    const u = new URL(h), paden = u.pathname === PAD ? decodeer(u.searchParams.get('f')) : [u.pathname];
    for (const p of paden) assert.match(p, /^\/(ds|fonts)\//, 'geen erfenisblad: ' + p);
  }
  assert.equal(await page.locator('html').getAttribute('data-ds'), '1');
  for (const width of [390, 820, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const m = await page.evaluate(() => ({ breed: innerWidth, inhoud: document.documentElement.scrollWidth }));
    assert.ok(m.inhoud <= m.breed, 'geen overloop op ' + width + ': ' + JSON.stringify(m));
  }
  await page.setViewportSize({ width: 390, height: 900 });
}

test.before(async () => {
  if (skip) return;
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-leverancier-marketing-ds-'));
  srv = await startServer({ env: { NODE_ENV: 'test', RTG_DEMO: '1', RTG_AI_UIT: '1', SMTP_URL: '', RTG_DATA_DIR: dataDir } });
  browser = await pw.chromium.launch(browserOpties(pw));
  const roster = (await post('/api/supplier/roster', { code: 'KIKUNOI' })).body;
  const man = roster.staff.find(s => s.role === 'manager');
  const mw = roster.staff.find(s => s.role !== 'manager');
  manager = (await post('/api/supplier/login', { code: 'KIKUNOI', staffId: man.id, pin: '1234' })).body.token;
  kok = (await post('/api/supplier/login', { code: 'KIKUNOI', staffId: mw.id, pin: '5678' })).body.token;
  const buren = (await post('/api/supplier/roster', { code: 'HOSHI' })).body.staff.find(s => s.role === 'manager');
  buur = (await post('/api/supplier/login', { code: 'HOSHI', staffId: buren.id, pin: '1234' })).body.token;
  assert.ok(manager && kok && buur);
  const dossier = await post('/api/supplier/marketing/dossier/zet', { versie: 0, voice: { aanspreekvorm: 'u', nietWoorden: ['goedkoop'] }, regels: [],
    publiek: 'Gasten.', uitgangen: ['salon', 'website', 'rtmail', 'extern'] }, buur);
  assert.equal(dossier.status, 200);
});
test.after(async () => {
  try { if (browser) await browser.close(); }
  finally { if (srv) await stop(srv.child); if (dataDir) fs.rmSync(dataDir, { recursive: true, force: true }); }
});

test('manager: dossier vastleggen, agent laten schrijven, goedkeuren naar De Salon', { skip }, async () => {
  const { ctx, page, fouten } = await open(manager);
  try {
    await page.waitForFunction(() => /Nog geen merkdossier/.test(document.querySelector('#dossierStand').textContent));
    await alleenOntwerpsysteem(page);
    /* de ochtend staat bovenaan; bereik, boekingen en omzet zijn gemeten en zeggen wat ze niet tellen */
    await page.waitForFunction(() => /loopt/.test(document.querySelector('#ochtendTitel').textContent));
    assert.match(await page.locator('[data-regel="omzet"]').textContent(), /betaald aan boekingen en bestellingen, zonder wat werd terugbetaald/);
    assert.match(await page.locator('[data-regel="bereik"]').textContent(), /nog geen website op het RTG-web/);
    assert.doesNotMatch(await page.locator('[data-regel="omzet"]').textContent(), /Niet na te kijken/);
    /* het draaiboek telt, en noemt geen namen: nog niemand meldde zich aan */
    await page.waitForFunction(() => /nog niemand aangemeld/.test(document.querySelector('#dbTelling').textContent));
    /* vindbaarheid: deze zaak heeft nog geen site, dus de SEO Writer staat uit en het scherm zegt waarom */
    await page.waitForFunction(() => /nog geen website/.test(document.querySelector('#vbStand').textContent));
    assert.equal(await page.locator('#vbVoorstel').isDisabled(), true);
    /* de startgids: niets gedaan, en de eerste stap wijst naar het merkdossier */
    await page.waitForFunction(() => /0 van de 4 stappen gedaan/.test(document.querySelector('#startStand').textContent));
    assert.equal(await page.locator('#startSectie').isVisible(), true);
    assert.equal(await page.getByRole('link', { name: 'Naar deze stap' }).getAttribute('href'), '#dossierSectie');
    /* zonder dossier kan geen agent schrijven: de knop staat uit */
    assert.equal(await page.locator('#agentSchrijf').isDisabled(), true);

    await page.locator('#dosVorm').selectOption('u');
    await page.locator('#dosUitgangen [data-uitgang="salon"]').click();
    assert.equal(await page.locator('#dosUitgangen [data-uitgang="salon"]').getAttribute('aria-pressed'), 'true');
    await page.locator('#dosUitgangen [data-uitgang="extern"]').click();
    assert.equal(await page.locator('#dosUitgangen [data-uitgang="extern"]').getAttribute('aria-pressed'), 'true');
    await page.locator('#dosNiet').fill('goedkoop');
    await page.locator('#dosBewaar').click();
    await page.waitForFunction(() => /Versie 1/.test(document.querySelector('#dossierStand').textContent));

    const voor = (await post('/api/supplier/salon/stats', {}, manager)).body;
    await page.locator('#agentId').selectOption('post');
    assert.equal(await page.locator('#agentUitgang').inputValue(), 'salon');
    await page.locator('#agentOnderwerp').fill('Nieuw wintermenu');
    await page.locator('#agentKern').fill('Vanaf vrijdag serveren wij zeven gangen rond de winterbiet.');
    await page.locator('#agentSchrijf').click();
    await page.waitForSelector('[data-voorstel] textarea.concept');
    assert.match(await page.locator('#balieStand').textContent(), /1 voorstel wacht/);

    /* een concept dat een eigen niet-woord raakt, gaat niet langs de balie */
    const concept = page.locator('[data-voorstel] textarea.concept').first();
    await concept.fill('Nieuw wintermenu, en goedkoop ook.');
    await page.getByRole('button', { name: 'Goedkeuren' }).click();
    await page.waitForFunction(() => /tegen een regel/.test(document.querySelector('#balieUitslag').textContent));
    assert.match(await page.locator('#balie').textContent(), /Raakt een regel: Woorden die deze zaak niet gebruikt\. \(.goedkoop.\)/);
    assert.equal(await page.locator('[data-voorstel] textarea.concept').first().inputValue(), 'Nieuw wintermenu, en goedkoop ook.', 'de getypte tekst is bewaard');
    assert.equal(((await post('/api/supplier/salon/stats', {}, manager)).body.posts || 0), voor.posts || 0);

    await page.locator('[data-voorstel] textarea.concept').first().fill('Nieuw wintermenu: zeven gangen rond de winterbiet.');
    await page.getByRole('button', { name: 'Goedkeuren' }).click();
    await page.waitForFunction(() => /Goedgekeurd/.test(document.querySelector('#balie').textContent));
    assert.match(await page.locator('#balie').textContent(), /Geplaatst op De Salon\./);
    /* dossier, voorstel en besluit zijn gedaan; nu wijst de gids naar de aanmeldingen */
    await page.waitForFunction(() => /3 van de 4 stappen gedaan/.test(document.querySelector('#startStand').textContent));
    assert.equal(await page.getByRole('link', { name: 'Naar deze stap' }).getAttribute('href'), '#studioSectie');
    assert.match(await page.locator('#balieStand').textContent(), /keten klopt/);
    assert.match(await page.locator('[data-regel="wacht"]').textContent(), /Er wacht niets/);
    const na = (await post('/api/supplier/salon/stats', {}, manager)).body;
    assert.equal((na.posts || 0), (voor.posts || 0) + 1);
    /* wat het opleverde: de geplaatste post wordt geteld, zonder namen */
    await page.waitForFunction(() => /0 likes, 0 reacties op De Salon/.test(document.querySelector('#analyse').textContent));

    /* de Repurposer maakt er twee externe varianten van, en verstuurt niets */
    await page.getByRole('button', { name: 'Hergebruik voor Extern' }).click();
    await page.waitForFunction(() => /2 nieuwe voorstellen liggen op de balie/.test(document.querySelector('#balieUitslag').textContent));
    await page.waitForFunction(() => /2 voorstellen wachten/.test(document.querySelector('#balieStand').textContent));   // de lijst ververst na de melding
    assert.match(await page.locator('#balie').textContent(), /kort bericht, tot 280 tekens/);
    assert.equal(await page.getByRole('button', { name: 'Hergebruik voor' }).count(), 0, 'overal ligt al een afgeleid voorstel, dus geen knop');

    /* Finance: beide agents antwoorden in woorden en voeren niets uit */
    await page.getByRole('button', { name: 'Herinneringen voorstellen' }).click();
    await page.waitForFunction(() => /op de balie\.|geen vervallen factuur/.test(document.querySelector('#finStand').textContent));
    await page.getByRole('button', { name: 'Betalingen koppelen' }).click();
    await page.waitForFunction(() => /op de balie\.|geen betaling die nu eenduidig/.test(document.querySelector('#finStand').textContent));
    const fin = (await post('/api/supplier/marketing/balie', {}, manager)).body.voorstellen.filter((v) => v.uitgang === 'facturen');
    assert.ok(fin.every((v) => v.status === 'wacht' && !v.uitgevoerd), 'finance voert niets uit zonder goedkeuring');
    if (fin.length) assert.match(await page.locator('#balie').textContent(), /Finance/);

    /* Support: de agent antwoordt in woorden en verstuurt niets */
    await page.getByRole('button', { name: 'Antwoorden voorstellen' }).click();
    await page.waitForFunction(() => /op de balie|wacht niemand op een antwoord/.test(document.querySelector('#supStand').textContent));
    const sup = (await post('/api/supplier/marketing/balie', {}, manager)).body.voorstellen.filter((v) => ['gastchat', 'postvak', 'tickets'].includes(v.uitgang));
    assert.ok(sup.every((v) => v.status === 'wacht' && !v.uitgevoerd), 'support verstuurt niets zonder goedkeuring');
    await page.getByRole('button', { name: 'Veelgestelde vragen voorstellen' }).click();
    await page.waitForFunction(() => /Nog geen pagina: |veelgestelde vragen ligt op de balie/.test(document.querySelector('#supStand').textContent));
    /* het teampostvak: een pincode-manager heeft geen eigen teams, en het scherm zegt waarom */
    await page.waitForFunction(() => /niet met een ledenaccount ingelogd/.test(document.querySelector('#supTeamStand').textContent));
    assert.equal(await page.locator('#supTeam option').count(), 1);

    /* Pipeline: opvolgen antwoordt in woorden en zet niets klaar; de voorbereiding zegt wat er niet is */
    await page.getByRole('button', { name: 'Offertes opvolgen' }).click();
    await page.waitForFunction(() => /op de balie\.|geen offerte 10 dagen/.test(document.querySelector('#pipStand').textContent));
    const pip = (await post('/api/supplier/marketing/balie', {}, manager)).body.voorstellen.filter((v) => v.uitgang === 'offertes');
    assert.ok(pip.every((v) => v.status === 'wacht' && !v.uitgevoerd), 'pipeline zet niets klaar zonder goedkeuring');
    /* Delivery: beide agents antwoorden in woorden en zetten niets klaar */
    await page.getByRole('button', { name: 'Kickoffs voorstellen' }).click();
    await page.waitForFunction(() => /op de balie\.|geen lopende klus/.test(document.querySelector('#delStand').textContent));
    await page.getByRole('button', { name: 'Updates voorstellen' }).click();
    await page.waitForFunction(() => /op de balie\.|geen klus aan een update toe/.test(document.querySelector('#delStand').textContent));
    const del = (await post('/api/supplier/marketing/balie', {}, manager)).body.voorstellen.filter((v) => v.uitgang === 'klussen');
    assert.ok(del.every((v) => v.status === 'wacht' && !v.uitgevoerd), 'delivery zet niets klaar zonder goedkeuring');
    /* Outreach: reacties op Mall-vragen komen op de balie, niets gezet; Research leest */
    await page.getByRole('button', { name: 'Reacties voorstellen' }).click();
    await page.waitForFunction(() => /op de balie\.|geen open vraag in de Mall/.test(document.querySelector('#outStand').textContent));
    const out = (await post('/api/supplier/marketing/balie', {}, manager)).body.voorstellen.filter((v) => v.uitgang === 'aanvragen');
    assert.ok(out.every((v) => v.status === 'wacht' && !v.uitgevoerd), 'outreach reageert niet zonder goedkeuring');
    await page.getByRole('button', { name: 'Markt bekijken' }).click();
    await page.waitForFunction(() => /nooit namen|Niet na te kijken/.test(document.querySelector('#resUit').textContent));
    await page.getByRole('button', { name: 'Afspraken van deze week' }).click();
    await page.waitForFunction(() => /niets bewaard/.test(document.querySelector('#resUit').textContent));
    // Email Analyst: kliks per mail, met de zin over wat niet gemeten wordt
    await page.getByRole('button', { name: 'Kliks per mail' }).click();
    await page.waitForFunction(() => /Wie klikte/.test(document.querySelector('#anaKliksUit').textContent));
    // Call Tracker: een campagnelink maken; de lijst zegt van welk moment ze is, waarom er geen getal staat en wat niet gemeten wordt
    await page.locator('#anaCampagneNaam').fill('Wintermenu');
    await page.getByRole('button', { name: 'Campagnelink maken' }).click();
    await page.waitForFunction(() => /Zet deze link in uw stuk: .*campagne=/.test(document.querySelector('#anaCampagneUit').textContent));
    assert.match(await page.locator('#anaCampagneUit').textContent(), /Wintermenu: nog geen 5 boekingen, nog geen 5 reserveringen.*Dit is de stand van gisteravond\. Onder de 5 noemen wij geen aantal.*Wie boekte/);
    await page.getByLabel('Codenaam van de klant').fill('Niemand Hier');
    await page.getByRole('button', { name: 'Gesprek voorbereiden' }).click();
    await page.waitForFunction(() => /geen gegevens van Niemand Hier/.test(document.querySelector('#pipVoorbereiding').textContent));
    // de rest van het team: planning, reacties, trends, publiek en de aanmeldtekst
    const st = (re) => page.waitForFunction((r) => new RegExp(r).test(document.querySelector('#stUit').textContent + document.querySelector('#stStand').textContent), re.source);
    await page.getByRole('button', { name: 'Planning bekijken' }).click();
    await st(/Een moment kiest u bij het goedkeuren/);
    await page.getByRole('button', { name: 'Salon-reacties beantwoorden' }).click();
    await st(/op de balie|geen reactie die nu een antwoord/);
    await page.getByRole('button', { name: 'Trends op De Salon' }).click();
    await st(/Geen namen en geen posts/);
    await page.getByRole('button', { name: 'Uw publiek' }).click();
    await st(/volgers op De Salon/);
    await page.getByRole('button', { name: 'Aanmeldtekst voorstellen' }).click();
    await st(/Een aanmeldtekst ligt op de balie/);
    await page.waitForSelector('#balie [data-voorstel] .moment');
    const lead = (await post('/api/supplier/marketing/balie', {}, manager)).body.voorstellen.find((v) => v.bron.agent === 'lead-magnet');
    assert.equal(lead.status, 'wacht', 'de aanmeldtekst gaat niet zonder goedkeuring naar buiten');
    assert.equal(((await post('/api/supplier/salon/stats', {}, manager)).body.posts || 0), (voor.posts || 0) + 1);
    assert.deepEqual(fouten, []);
  } finally { await ctx.close(); }
});

/* Een kaart op de balie, op de tekst van de server (wat u typt staat alleen in het veld). */
const kaartMet = (page, tekst) => page.locator('[data-voorstel]').filter({ hasText: tekst });
const uitslag = (page, re) => page.waitForFunction((r) => new RegExp(r).test(document.querySelector('#balieUitslag').textContent), re.source, { timeout: 10000 });
async function eigenTekst(page, uitgang, tekst, onderwerp) {
  await page.locator('#agentId').selectOption('zelf');
  await page.locator('#agentUitgang').selectOption(uitgang);
  await page.locator('#agentOnderwerp').fill(onderwerp || '');
  await page.locator('#agentKern').fill(tekst);
  await page.locator('#agentSchrijf').click();
  await page.waitForFunction(() => document.querySelector('#agentKern').value === '');
}
const morgen = () => { const d = new Date(Date.now() + 86400000); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 11) + '09:30'; };

test('de balie: wat u ziet is wat u goedkeurt, en wat niet lukt blijft wachten', { skip }, async () => {
  const { ctx, page, fouten } = await open(buur, 820);
  const balie = async () => (await post('/api/supplier/marketing/balie', {}, buur)).body.voorstellen;
  try {
    await page.waitForFunction(() => !document.querySelector('#agentSchrijf').disabled && /0 voorstellen/.test(document.querySelector('#balieStand').textContent));

    /* 1. te lang: het staat er met het getal bij, en gaat niet de deur uit */
    await eigenTekst(page, 'salon', 'A'.repeat(605));
    const lang = page.locator('[data-voorstel="' + (await balie())[0].id + '"]'), terras = lang;
    assert.match(await lang.textContent(), /eigen tekst/);
    assert.match(await lang.locator('.teller').textContent(), /605 van hooguit 600 tekens: 5 te veel/);
    assert.match(await lang.textContent(), /Past niet: Een Salon-post is hooguit 600 tekens; dit zijn er 605/);
    await lang.getByRole('button', { name: 'Goedkeuren' }).click();
    await uitslag(page, /Zo past dit niet/);
    assert.equal((await balie())[0].status, 'wacht');

    /* 2. twee kaarten: wat u op de ene typt, blijft staan als u over de andere besluit */
    await eigenTekst(page, 'extern', 'Een bericht om zelf te plaatsen.');
    await terras.locator('.concept').fill('Morgen openen wij het terras.');
    assert.match(await terras.locator('.teller').textContent(), /29 van hooguit 600/);
    await kaartMet(page, 'zelf te plaatsen').getByRole('button', { name: 'Goedkeuren' }).click();
    await uitslag(page, /Kopieer de tekst en plaats hem zelf/);
    assert.equal(await terras.locator('.concept').inputValue(), 'Morgen openen wij het terras.');
    assert.match(await terras.textContent(), /Uw wijziging is nog niet bewaard/);
    assert.equal((await balie()).find((v) => v.uitgang === 'salon').versie, 1, 'nog niet bewaard: alleen op het scherm');

    /* 3. kopieren wat u zelf plaatst; de focus ligt op de kaart waarover u besloot */
    const zelf = kaartMet(page, 'zelf te plaatsen');
    assert.match(await zelf.textContent(), /Klaar om zelf te plaatsen/);
    assert.equal(await page.evaluate(() => document.activeElement.closest('[data-voorstel]') && document.activeElement.textContent.includes('Klaar om zelf')), true);
    await zelf.getByRole('button', { name: 'Kopieer de tekst' }).click();
    await page.waitForFunction(() => /gekopieerd/.test(document.querySelector('#melding').textContent));
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'Een bericht om zelf te plaatsen.');

    /* 4. beeld kiezen toont het beeld; een half moment is geen "meteen" */
    const keuzes = await terras.locator('.beeld option').evaluateAll((o) => o.map((x) => x.value).filter(Boolean));
    assert.ok(keuzes.length, 'er is beeld om uit te kiezen');
    await terras.locator('.beeld').selectOption(keuzes[keuzes.length - 1]);
    assert.equal(await terras.locator('.ds-veldbeeld').isVisible(), true);
    await terras.locator('.moment').pressSequentially('12');
    await terras.getByRole('button', { name: 'Goedkeuren' }).click();
    await uitslag(page, /moment was niet compleet/);
    assert.equal((await balie()).find((v) => v.uitgang === 'salon').status, 'wacht');

    /* 5. inplannen: tekst, beeld en moment gaan mee, en er staat nog niets op De Salon */
    await terras.locator('.moment').fill(morgen());
    await terras.getByRole('button', { name: 'Goedkeuren' }).click();
    await uitslag(page, /Goedgekeurd/);
    assert.match(await terras.textContent(), /Ingepland/);
    let v = (await balie()).find((x) => x.uitgang === 'salon');
    assert.equal(v.concept, 'Morgen openen wij het terras.');
    assert.equal(v.beeld.src, keuzes[keuzes.length - 1]);
    assert.equal(v.gepland.stand, 'gepland');
    assert.equal(new Date(v.gepland.op).getTime(), new Date(morgen()).getTime());
    await page.getByRole('button', { name: 'Planning bekijken' }).click();
    await page.waitForFunction(() => /Morgen openen wij het terras/.test(document.querySelector('#stUit').textContent));
    assert.doesNotMatch(await page.locator('#stUit').textContent(), /UTC/);

    /* 6. terugnemen haalt hem van de planning; het moment en het beeld staan er nog */
    await terras.getByRole('button', { name: 'Terug naar de wachtrij' }).click();
    await uitslag(page, /niet meer in de planning/);
    assert.equal(await terras.locator('.moment').inputValue(), morgen());
    assert.equal(await terras.locator('.beeld').inputValue(), keuzes[keuzes.length - 1]);
    assert.equal((await post('/api/supplier/pr/overzicht', {}, buur)).body.campagnes.filter((c) => c.status === 'gepland').length, 0);

    /* 7. een collega was sneller: niets gebeurt, en wat u typte staat er nog bij */
    v = (await balie()).find((x) => x.uitgang === 'salon');
    await terras.locator('.concept').fill('Mijn eigen versie van het terras.');
    assert.equal((await post('/api/supplier/marketing/balie/beslis', { id: v.id, actie: 'aanpassen', versie: v.versie, concept: 'De versie van een collega.' }, buur)).status, 200);
    await terras.getByRole('button', { name: 'Goedkeuren' }).click();
    await uitslag(page, /intussen gewijzigd/);
    assert.equal(await terras.locator('.concept').inputValue(), 'De versie van een collega.');
    assert.match(await terras.textContent(), /niet bewaard: Mijn eigen versie van het terras\./);
    await terras.getByRole('button', { name: 'Afwijzen' }).click();
    await uitslag(page, /Afgewezen/);

    /* 8. een uitgang die weigert: het voorstel wacht weer, met de reden */
    await eigenTekst(page, 'website', 'Wij zijn open in het weekend.', 'Openingstijden');
    await kaartMet(page, 'Openingstijden').getByRole('button', { name: 'Goedkeuren' }).click();
    await uitslag(page, /Niet uitgevoerd\. .*wacht weer op u/);
    assert.match(await kaartMet(page, 'Openingstijden').textContent(), /de vorige poging lukte niet/);

    /* 9. een draaiboek zonder ontvangers verstuurt niets en zegt dat */
    await page.locator('#dbId').selectOption('nieuwsbrief');
    await page.locator('#dbOnderwerp').fill('Nieuws van het huis');
    await page.locator('#dbKern').fill('Wij koken deze maand met biet.');
    await page.locator('#dbStart').click();
    await page.waitForFunction(() => /nog niets verstuurd/.test(document.querySelector('#dbStand').textContent));
    await kaartMet(page, 'Nieuws van het huis').getByRole('button', { name: 'Goedkeuren' }).click();
    await uitslag(page, /op dit moment niemand om deze mail aan te sturen; er is niets verstuurd/);

    /* 10. na een nieuw bezoek staat wat wacht bovenaan en de rest ingeklapt */
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#balieOud summary');
    assert.match(await page.locator('#balieOud summary').textContent(), /Afgehandeld \(2\)/);
    assert.equal(await page.locator('#balie > [data-voorstel]').count(), 2);
    await page.locator('#balieOud summary').click();
    await page.waitForFunction(() => document.querySelectorAll('#balieOud [data-voorstel]').length === 2);
    assert.match(await page.locator('#balieOud').textContent(), /Afgewezen[\s\S]*Klaar om zelf te plaatsen|Klaar om zelf te plaatsen[\s\S]*Afgewezen/);
    await alleenOntwerpsysteem(page);
    assert.deepEqual(fouten.filter((f) => !/409|422/.test(f)), []);
  } finally { await ctx.close(); }
});

/* Een Salon-voorstel op de balie, met zijn kaart, en een collega die er intussen iets aan doet. */
async function salonKaart(page, tekst) {
  await page.waitForFunction(() => !document.querySelector('#agentSchrijf').disabled && /wacht/.test(document.querySelector('#balieStand').textContent));
  await eigenTekst(page, 'salon', tekst);
  const nu = async () => (await post('/api/supplier/marketing/balie', {}, buur)).body.voorstellen.find((v) => v.id === id);
  const id = (await post('/api/supplier/marketing/balie', {}, buur)).body.voorstellen.find((v) => v.concept === tekst).id;
  const kaart = page.locator('[data-voorstel="' + id + '"]');
  await kaart.locator('.beeld').waitFor(); // de lijst ververst na het bewaren
  const collega = async (b) => assert.equal((await post('/api/supplier/marketing/balie/beslis', { id, actie: 'aanpassen', versie: (await nu()).versie, ...b }, buur)).status, 200);
  const keur = () => kaart.getByRole('button', { name: 'Goedkeuren' }).click();
  return { id, kaart, nu, collega, keur };
}
const opDeSalon = async () => (await post('/api/supplier/salon/stats', {}, buur)).body.posts || 0;

test('een collega wijzigde de tekst: uw moment en beeld blijven staan, en wat voor later was gaat niet meteen naar buiten', { skip }, async () => {
  const { ctx, page, fouten } = await open(buur, 820), voor = await opDeSalon(), moment = morgen();
  try {
    const { kaart, nu, collega, keur } = await salonKaart(page, 'De kelder gaat open.');
    const beeld = (await kaart.locator('.beeld option').evaluateAll((o) => o.map((x) => x.value).filter(Boolean))).pop();
    await kaart.locator('.concept').fill('Mijn versie van de kelder.');
    await kaart.locator('.moment').fill(moment);
    await kaart.locator('.beeld').selectOption(beeld);
    await collega({ concept: 'De kelder gaat vrijdag open.' });
    await keur();
    await uitslag(page, /intussen gewijzigd/);
    assert.equal(await kaart.locator('.concept').inputValue(), 'De kelder gaat vrijdag open.');
    assert.equal(await kaart.locator('.moment').inputValue(), moment);
    assert.equal(await kaart.locator('.beeld').inputValue(), beeld);
    assert.match(await kaart.textContent(), /Uw keuze voor het moment en het beeld is blijven staan bij de nieuwe tekst\./);
    assert.match(await kaart.textContent(), /niet bewaard: Mijn versie van de kelder\./);
    /* Kiest u zelf iets anders, dan gaat de zin alleen nog over de rest. */
    await kaart.locator('.beeld').selectOption('');
    assert.match(await kaart.textContent(), /Uw keuze voor het moment is blijven staan bij de nieuwe tekst\./);
    await kaart.locator('.beeld').selectOption(beeld);
    await keur();
    await uitslag(page, /Goedgekeurd/);
    const v = await nu();
    assert.deepEqual([v.concept, v.beeld.src, v.gepland.stand, new Date(v.gepland.op).getTime()], ['De kelder gaat vrijdag open.', beeld, 'gepland', new Date(moment).getTime()]);
    assert.equal(await opDeSalon(), voor, 'er staat nog niets op De Salon');
    await kaart.getByRole('button', { name: 'Terug naar de wachtrij' }).click();
    await uitslag(page, /niet meer in de planning/);
    await kaart.getByRole('button', { name: 'Afwijzen' }).click();
    await uitslag(page, /Afgewezen/);
    assert.deepEqual(fouten.filter((f) => !/409/.test(f)), []);
  } finally { await ctx.close(); }
});

test('een leeggemaakt moment geldt voor het moment dat er stond; koos een collega een ander, dan staat dat er', { skip }, async () => {
  const { ctx, page, fouten } = await open(buur, 820), voor = await opDeSalon(), moment = morgen();
  try {
    const { kaart, nu, collega, keur } = await salonKaart(page, 'De zolder gaat open.');
    await kaart.locator('.moment').fill(moment);
    await kaart.getByRole('button', { name: 'Aanpassing bewaren' }).click();
    await uitslag(page, /aanpassing is bewaard/);
    await kaart.locator('.moment').fill('');
    /* Alleen de tekst is anders: leeg blijft leeg, en de kaart zegt wat dat betekent. */
    await collega({ concept: 'De zolder gaat vrijdag open.' });
    await keur();
    await uitslag(page, /intussen gewijzigd/);
    assert.equal(await kaart.locator('.moment').inputValue(), '');
    assert.match(await kaart.textContent(), /Uw keuze voor het moment is blijven staan bij de nieuwe tekst\. Het moment is leeg: goedkeuren plaatst meteen\./);
    /* Een ander moment van een collega is voor later; dat plaatst u niet ongezien meteen. */
    const later = moment.slice(0, 11) + '10:45';
    await collega({ concept: 'De zolder gaat zaterdag open.', moment: new Date(later).toISOString() });
    await keur();
    await uitslag(page, /intussen gewijzigd/);
    assert.equal(await kaart.locator('.moment').inputValue(), later);
    assert.match(await kaart.textContent(), /Intussen is er een ander moment gekozen; dat staat nu in het veld\./);
    await keur();
    await uitslag(page, /Goedgekeurd/);
    const v = await nu();
    assert.deepEqual([v.gepland.stand, new Date(v.gepland.op).getTime()], ['gepland', new Date(later).getTime()]);
    assert.equal(await opDeSalon(), voor);
    await kaart.getByRole('button', { name: 'Terug naar de wachtrij' }).click();
    await uitslag(page, /niet meer in de planning/);
    await kaart.getByRole('button', { name: 'Afwijzen' }).click();
    await uitslag(page, /Afgewezen/);
    assert.deepEqual(fouten.filter((f) => !/409/.test(f)), []);
  } finally { await ctx.close(); }
});

test('koos een collega intussen alleen een moment, dan gaat goedkeuren met een onaangeraakt veld niet meteen naar buiten', { skip }, async () => {
  const { ctx, page, fouten } = await open(buur, 820), voor = await opDeSalon(), moment = morgen();
  try {
    const { kaart, nu, collega, keur } = await salonKaart(page, 'De orangerie gaat open.');
    /* De tekst is dezelfde, dus de versie ook: dit scherm weet nog van niets. */
    await collega({ concept: 'De orangerie gaat open.', moment: new Date(moment).toISOString() });
    assert.equal(await kaart.locator('.moment').inputValue(), '');
    await keur();
    await uitslag(page, /Goedgekeurd\. Ingepland op De Salon voor/);
    assert.equal(new Date((await nu()).gepland.op).getTime(), new Date(moment).getTime());
    assert.equal(await opDeSalon(), voor);
    /* Ook als u de tekst zelf nog wijzigde. */
    await kaart.getByRole('button', { name: 'Terug naar de wachtrij' }).click();
    await uitslag(page, /niet meer in de planning/);
    await collega({ concept: 'De orangerie gaat open.', moment: null });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await kaart.locator('.moment').waitFor();
    await kaart.locator('.concept').fill('De orangerie gaat vrijdag open.');
    await collega({ concept: 'De orangerie gaat open.', moment: new Date(moment).toISOString() });
    await keur();
    await uitslag(page, /Goedgekeurd\. Ingepland op De Salon voor/);
    assert.deepEqual([(await nu()).concept, new Date((await nu()).gepland.op).getTime()], ['De orangerie gaat vrijdag open.', new Date(moment).getTime()]);
    assert.equal(await opDeSalon(), voor);
    await kaart.getByRole('button', { name: 'Terug naar de wachtrij' }).click();
    await uitslag(page, /niet meer in de planning/);
    await kaart.getByRole('button', { name: 'Afwijzen' }).click();
    await uitslag(page, /Afgewezen/);
    assert.deepEqual(fouten, []);
  } finally { await ctx.close(); }
});

/* TIEN UUR OP UW TOESTEL IS NIET ALTIJD TIEN UUR IN UW ZAAK. De balie noemt de tijd van de zaak (Ibiza). Wie
   vanuit Lima tien uur koos, las daarna een andere tijd zonder uitleg. Loopt het gelijk, dan staat er niets bij. */
test('staat uw toestel in een andere tijdzone dan uw zaak, dan staan beide tijden er', { skip }, async () => {
  const dag = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10), hier = dag.split('-').reverse().map(Number).join('-') + ' om 10:00 uur';
  for (const [zone, tijd] of [['America/Lima', '\\d+-\\d+-\\d{4} om 1[67]:00 uur \\(tijd van uw zaak; op uw toestel ' + hier + '\\)'], ['Europe/Madrid', hier]]) {
    const { ctx, page, fouten } = await open(buur, 820, null, { timezoneId: zone }), tekst = 'Een post met een moment uit ' + zone;
    try {
      await page.waitForFunction(() => !document.querySelector('#agentSchrijf').disabled);
      await eigenTekst(page, 'salon', tekst);
      const k = kaartMet(page, tekst);
      await k.locator('.moment').fill(dag + 'T10:00');
      await k.getByRole('button', { name: 'Goedkeuren' }).click();
      await uitslag(page, /Ingepland op De Salon voor/);
      assert.match(await page.locator('#balieUitslag').textContent(), new RegExp('^Goedgekeurd\\. Ingepland op De Salon voor ' + tijd + '\\.$'));
      assert.match(await k.locator('.lees').first().textContent(), new RegExp('^Ingepland op De Salon voor ' + tijd + '\\.$'));
      await page.getByRole('button', { name: 'Planning bekijken' }).click();
      const regel = page.locator('#stUit [data-regel]', { hasText: tekst });
      await regel.waitFor();
      assert.match(await regel.textContent(), new RegExp('^' + tijd + ' · De Salon'));

      /* en keurt u hem nog een keer goed, dan staat hij er al; die reden blijft staan als u een ander moment
         bewaart, dus daar staat alleen van wie de tijd is */
      await eigenTekst(page, 'salon', tekst);
      const dubbel = kaartMet(page, tekst).filter({ has: page.locator('.concept') });
      await dubbel.locator('.moment').fill(dag + 'T10:00');
      await dubbel.getByRole('button', { name: 'Goedkeuren' }).click();
      await uitslag(page, /staat al op de planning/);
      assert.match(await page.locator('#balieUitslag').textContent(), new RegExp('Deze post staat al op de planning voor ' + tijd.split(' \\(')[0] + ' \\(tijd van uw zaak\\)\\. Het voorstel wacht weer op u\\.$'));
      assert.deepEqual(fouten, []);
    } finally { await ctx.close(); }
    for (const v of (await post('/api/supplier/marketing/balie', {}, buur)).body.voorstellen.filter((x) => x.concept === tekst)) {
      if (v.gepland) assert.equal((await post('/api/supplier/marketing/balie/beslis', { id: v.id, actie: 'terugnemen' }, buur)).status, 200);
      assert.equal((await post('/api/supplier/marketing/balie/beslis', { id: v.id, actie: 'afwijzen' }, buur)).status, 200);
    }
  }
});

test('mag het gekozen beeld intussen niet meer, dan zegt de kaart dat en gaat er niets naar buiten', { skip }, async () => {
  /* Een lijst van daarnet: het eerste beeld is er bij het laden nog, daarna niet meer. */
  let keer = 0;
  const { ctx, page, fouten } = await open(buur, 820, (p) => p.route('**/api/supplier/marketing/beeld', async (r) => {
    const antwoord = await r.fetch(), d = await antwoord.json();
    if (!keer++) d.beelden.unshift({ src: '/media/net-weggehaald.jpg', naam: null, bron: 'eigen' });
    await r.fulfill({ response: antwoord, json: d });
  }));
  const voor = await opDeSalon();
  try {
    const { kaart, nu, collega, keur } = await salonKaart(page, 'De tuin gaat open.');
    await kaart.locator('.beeld').selectOption('/media/net-weggehaald.jpg');
    await collega({ concept: 'De tuin gaat vrijdag open.' });
    await keur();
    await uitslag(page, /intussen gewijzigd/);
    assert.equal(await kaart.locator('.beeld').inputValue(), '/media/net-weggehaald.jpg');
    assert.match(await kaart.textContent(), /Uw keuze voor het beeld is blijven staan bij de nieuwe tekst\. Dat beeld mag niet meer; kies een ander\./);
    await keur();
    await uitslag(page, /Dit beeld mag uw zaak niet gebruiken/);
    assert.equal((await nu()).status, 'wacht');
    assert.equal(await opDeSalon(), voor);
    await kaart.getByRole('button', { name: 'Afwijzen' }).click();
    await uitslag(page, /Afgewezen/);
    assert.deepEqual(fouten.filter((f) => !/409|400|404/.test(f)), []);
  } finally { await ctx.close(); }
});

test('een moment dat verstrijkt terwijl de balie openstaat, wordt nooit stil "meteen"', { skip }, async () => {
  /* De klok van de browser kan vooruit; die van de server loopt gewoon door. */
  const { ctx, page, fouten } = await open(buur, 820, (p) => p.clock.install());
  const voor = await opDeSalon(), verzoeken = [];
  page.on('request', (q) => { if (q.url().endsWith('/balie/beslis')) verzoeken.push(q.postDataJSON()); });
  const plaatselijk = (iso) => { const d = new Date(iso); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
  try {
    const { kaart, nu, collega, keur } = await salonKaart(page, 'De wijnkelder gaat open.');
    const over = new Date(Date.now() + 10 * 60000).toISOString();
    await collega({ concept: 'De wijnkelder gaat open.', moment: over });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await kaart.locator('.moment').waitFor();
    assert.equal(await kaart.locator('.moment').inputValue(), plaatselijk(over));

    /* Een kwartier later staat het er nog. Tekst bewaren raakt het moment niet. */
    await page.clock.fastForward(15 * 60000);
    await kaart.locator('.concept').fill('De wijnkelder gaat vrijdag open.');
    await kaart.getByRole('button', { name: 'Aanpassing bewaren' }).click();
    await uitslag(page, /aanpassing is bewaard/);
    assert.equal(verzoeken[0].moment, undefined, 'een moment dat u niet wijzigde gaat niet mee');
    assert.equal((await nu()).moment, over);
    assert.equal(await kaart.locator('.moment').inputValue(), plaatselijk(over));
    assert.match(await kaart.textContent(), /Dit moment is al voorbij\. Kies een later moment, of maak het veld leeg om meteen te plaatsen\./);

    /* Goedkeuren stuurt wat er staat. Voor de server ligt het nog voor ons, dus plant hij; meteen is het nooit. */
    await keur();
    await uitslag(page, /Goedgekeurd/);
    assert.equal(verzoeken[1].moment, over, 'wat er in het veld staat');
    assert.equal((await nu()).gepland.stand, 'gepland');
    assert.equal(await opDeSalon(), voor);
    await kaart.getByRole('button', { name: 'Terug naar de wachtrij' }).click();
    await uitslag(page, /niet meer in de planning/);

    /* Is het voor de server ook voorbij, dan weigert hij en kiest u zelf. */
    await kaart.locator('.moment').fill('2026-01-02T10:00');
    assert.match(await kaart.locator('.keuzezin').textContent(), /al voorbij/, 'het staat er al voordat u klikt');
    await keur();
    await uitslag(page, /Dit moment is al voorbij\. Kies een later moment, of laat het leeg om nu te plaatsen\./);
    assert.equal(await kaart.locator('.moment').inputValue(), '2026-01-02T10:00');
    assert.equal((await nu()).status, 'wacht');
    assert.equal(await opDeSalon(), voor);

    /* Een half gewist moment is geen leeg moment, ook niet als de lijst intussen ververst. */
    await kaart.locator('.moment').fill('2026-01-02T10:00');
    await kaart.locator('.moment').press('Delete');
    assert.equal(await kaart.locator('.moment').evaluate((k) => k.value + '|' + k.validity.badInput), '|true');
    await page.evaluate(() => laadBalie());
    assert.equal(await kaart.locator('.moment').inputValue(), '2026-01-02T10:00');

    /* Leeg is meteen, en dat is uw eigen keuze; ook als u het stukje voor stukje wist. */
    await kaart.locator('.moment').focus();
    for (let i = 0; i < 6; i++) { await page.keyboard.press('Delete'); await page.keyboard.press('ArrowRight'); }
    assert.equal(await kaart.locator('.moment').evaluate((k) => k.value + '|' + k.validity.badInput), '|false');
    assert.equal(await kaart.locator('.keuzezin').textContent(), '');
    await keur();
    await uitslag(page, /Goedgekeurd\. Geplaatst op De Salon\./);
    assert.equal(verzoeken.at(-1).moment, null);
    assert.equal(await opDeSalon(), voor + 1);
    assert.deepEqual(fouten.filter((f) => !/400/.test(f)), []);
  } finally { await ctx.close(); }
});

test('hergebruik: het scherm zegt wat er bij welk voorstel af ging', { skip }, async () => {
  const { ctx, page, fouten } = await open(buur, 820);
  const balie = async () => (await post('/api/supplier/marketing/balie', {}, buur)).body.voorstellen;
  try {
    await page.waitForFunction(() => !document.querySelector('#agentSchrijf').disabled && /wacht/.test(document.querySelector('#balieStand').textContent));
    await eigenTekst(page, 'salon', 'Wij koken met wat het land geeft. '.repeat(10) + '\nAanmelden: /apps/mijnmall.html?postvan=HOSHI', 'Nieuws uit de keuken');
    const bron = (await balie()).find((v) => /^Nieuws uit de keuken/.test(v.concept)), kaart = page.locator('[data-voorstel="' + bron.id + '"]');
    await kaart.getByRole('button', { name: 'Goedkeuren' }).click();
    await uitslag(page, /Geplaatst op De Salon/);
    await kaart.getByRole('button', { name: 'Hergebruik voor Website, RTMAIL en Extern' }).click();
    await uitslag(page, /4 nieuwe voorstellen liggen op de balie/);
    const zin = await page.locator('#balieUitslag').textContent();
    /* Deze installatie heeft geen openbaar adres, dus bij Extern is de regel met de link weg. */
    assert.match(zin, /Extern, kort bericht: Ingekort, want het stuk is langer dan daar past; de link naar RTG is weggelaten, want het openbare adres van RTG is hier niet bekend\./);
    assert.match(zin, /Extern, lang bijschrift: De link naar RTG is weggelaten/);
    assert.doesNotMatch(zin, /Website|RTMAIL/, 'daar ging niets af');
    /* En het staat op de kaart zelf, ook na een nieuw bezoek. */
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#balie [data-voorstel]');
    assert.equal(await page.locator('#balie > [data-voorstel]').filter({ hasText: 'zonder de link naar RTG' }).count(), 2);
    for (const v of (await balie()).filter((x) => x.afgeleidVan === bron.id)) {
      assert.equal(/\/apps\//.test(v.concept), v.uitgang !== 'extern', v.uitgang);
      assert.equal((await post('/api/supplier/marketing/balie/beslis', { id: v.id, actie: 'afwijzen' }, buur)).status, 200);
    }
    assert.deepEqual(fouten, []);
  } finally { await ctx.close(); }
});

test('de gekozen uitgang blijft staan na een fout en na het verversen van het merkdossier', { skip }, async () => {
  const { ctx, page, fouten } = await open(buur, 820);
  const uitgang = page.locator('#agentUitgang');
  try {
    await page.waitForFunction(() => !document.querySelector('#agentSchrijf').disabled);
    await page.locator('#agentId').selectOption('zelf');
    await uitgang.selectOption('rtmail');
    await page.locator('#agentKern').fill('Beste klant, uw afspraak staat op dinsdag.');
    await page.locator('#agentSchrijf').click();
    await page.waitForFunction(() => /Geef uw mail een onderwerp/.test(document.querySelector('#agentStand').textContent));
    assert.equal(await uitgang.inputValue(), 'rtmail');

    /* Het merkdossier bewaren vult de lijst opnieuw. Deze uitgang kan nog, dus hij blijft gekozen. */
    const bewaar = async () => {
      const versie = await page.locator('#dossierStand').textContent();
      await page.locator('#dosBewaar').click();
      await page.waitForFunction((v) => document.querySelector('#dossierStand').textContent !== v && !document.querySelector('#dosBewaar').disabled, versie);
    };
    await page.locator('#dosUitgangen [data-uitgang="website"]').click();
    await bewaar();
    assert.deepEqual(await uitgang.locator('option').evaluateAll((o) => o.map((x) => x.value)), ['salon', 'extern', 'rtmail']);
    assert.equal(await uitgang.inputValue(), 'rtmail');

    /* Dus komt de tekst op de balie waar u hem wilde hebben. */
    await page.locator('#agentOnderwerp').fill('Uw afspraak');
    await page.locator('#agentSchrijf').click();
    await page.waitForFunction(() => /Uw tekst ligt op de balie/.test(document.querySelector('#agentStand').textContent));
    const v = (await post('/api/supplier/marketing/balie', {}, buur)).body.voorstellen.find((x) => /uw afspraak staat op dinsdag/.test(x.concept));
    assert.equal(v.uitgang, 'rtmail');
    assert.equal((await post('/api/supplier/marketing/balie/beslis', { id: v.id, actie: 'afwijzen' }, buur)).status, 200);

    /* Kan hij niet meer, dan staat er een andere en niet stil de oude; en bij een andere schrijver telt zijn eigen rij. */
    await page.locator('#dosUitgangen [data-uitgang="rtmail"]').click();
    await bewaar();
    assert.equal(await uitgang.inputValue(), 'salon');
    await uitgang.selectOption('extern');
    await page.locator('#agentId').selectOption('post');
    assert.equal(await uitgang.inputValue(), 'extern');
    for (const u of ['website', 'rtmail']) await page.locator('#dosUitgangen [data-uitgang="' + u + '"]').click();
    await bewaar();
    assert.deepEqual(fouten, []);
  } finally { await ctx.close(); }
});

/* UW VELDEN BLIJVEN OPEN TERWIJL ER IETS ONDERWEG IS. Wat u dan typt hoort bij het volgende stuk; het
   antwoord op het vorige maakte het leeg, of zette de oude tekst terug. Het verzoek wacht hier tot er
   getypt is. */
test('wat u typt terwijl een verzoek onderweg is, blijft staan', { skip }, async () => {
  const { ctx, page, fouten } = await open(buur, 820);
  const waarden = (...velden) => page.evaluate((v) => v.map((s) => document.querySelector(s).value), velden);
  const stuur = async (pad, knop, intussen, stand, zin) => {
    let door, weg; const vast = new Promise((ok) => { door = ok; }), onderweg = new Promise((ok) => { weg = ok; });
    await page.route('**/api/supplier/marketing/' + pad, async (r) => { weg(); await vast; await r.continue(); }, { times: 1 });
    await page.locator(knop).click();
    await onderweg;
    for (const [veld, tekst] of Object.entries(intussen)) await (tekst ? page.locator(veld).fill(tekst) : page.locator(veld).click());
    door();
    await page.waitForFunction(([k, st, z]) => !document.querySelector(k).disabled && document.querySelector(st).textContent.includes(z), [knop, stand, zin]);
  };
  try {
    await page.waitForFunction(() => !document.querySelector('#agentSchrijf').disabled);
    /* uw eigen tekst: het veld waarin u verder typte houdt dat, de andere zijn verstuurd en dus leeg */
    await page.locator('#agentId').selectOption('zelf');
    await page.locator('#agentUitgang').selectOption('salon');
    await page.locator('#agentOnderwerp').fill('Open dag');
    await page.locator('#agentKern').fill('Eerste post, die is al onderweg.');
    await stuur('balie/voorstel', '#agentSchrijf', { '#agentKern': 'Tweede post, daar was ik al aan begonnen.' }, '#agentStand', 'Uw tekst ligt op de balie');
    assert.deepEqual(await waarden('#agentOnderwerp', '#agentKern'), ['', 'Tweede post, daar was ik al aan begonnen.']);

    await page.locator('#dbId').selectOption('nieuwsbrief');
    await page.locator('#dbOnderwerp').fill('Brief een');
    await page.locator('#dbKern').fill('De kern van brief een.');
    await stuur('draaiboek/start', '#dbStart', { '#dbOnderwerp': 'Brief twee', '#dbKern': 'De kern van brief twee.' }, '#dbStand', 'Het draaiboek ligt op de balie');
    assert.deepEqual(await waarden('#dbOnderwerp', '#dbKern'), ['Brief twee', 'De kern van brief twee.']);

    await page.locator('#anaCampagneNaam').fill('Lente');
    await stuur('analyse/campagnes/maak', '#anaCampagne [type="submit"]', { '#anaCampagneNaam': 'Zomer' }, '#anaCampagneUit', 'Zet deze link in uw stuk');
    assert.deepEqual(await waarden('#anaCampagneNaam'), ['Zomer']);

    /* het merkdossier komt terug zoals het bewaard is, maar niet over wat u daarna typte of koos; en dat dat
       nog niet bewaard is, staat erbij */
    await page.locator('#dosWel').fill('  rustig  ');
    await page.locator('#dosPubliek').fill('Vaste gasten.');
    await stuur('dossier/zet', '#dosBewaar', { '#dosPubliek': 'Vaste gasten en hun vrienden.', '#dosUitgangen [data-uitgang="website"]': null }, '#dosStand', 'Het merkdossier is bewaard.');
    assert.deepEqual(await waarden('#dosWel', '#dosPubliek'), ['rustig', 'Vaste gasten en hun vrienden.']);
    assert.equal(await page.locator('#dosUitgangen [data-uitgang="website"]').getAttribute('aria-pressed'), 'false');
    assert.match(await page.locator('#dosStand').textContent(), /Het merkdossier is bewaard\. .*Wat u daarna nog wijzigde is nog niet bewaard\./);
    const nu = async () => { const d = (await post('/api/supplier/marketing/dossier', {}, buur)).body.dossier; return [d.publiek, d.uitgangen.includes('website')]; };
    assert.deepEqual(await nu(), ['Vaste gasten.', true]);
    const bewaar = async () => {
      await page.locator('#dosBewaar').click();
      await page.waitForFunction(() => document.querySelector('#dosStand').textContent === 'Het merkdossier is bewaard. Nieuwe voorstellen worden erop gebouwd.' && !document.querySelector('#dosBewaar').disabled);
    };
    await bewaar();
    assert.deepEqual(await nu(), ['Vaste gasten en hun vrienden.', false], 'en nog een keer bewaren neemt het mee');
    await page.locator('#dosUitgangen [data-uitgang="website"]').click();
    await bewaar();

    for (const v of (await post('/api/supplier/marketing/balie', {}, buur)).body.voorstellen.filter((x) => x.status === 'wacht' && /al onderweg|brief een/i.test(x.concept)))
      assert.equal((await post('/api/supplier/marketing/balie/beslis', { id: v.id, actie: 'afwijzen' }, buur)).status, 200);
    assert.deepEqual(fouten, []);
  } finally { await ctx.close(); }
});

/* EEN WEBADRES IS EEN WOORD VAN DE HALVE BLADZIJDE BREED. Zonder afbreken trok een post met een adres
   de hele bladzijde mee, en liep elke zin op een telefoon rechts het scherm uit. */
test('een webadres in een post maakt de bladzijde op een telefoon niet breder', { skip }, async () => {
  const adres = 'https://www.voorbeeldhuis.nl/reserveren/oudjaarsavond-op-het-terras', op = new Date(Date.now() + 9 * 86400000).toISOString();
  for (const [uitgang, extra] of [['salon', { moment: op }], ['extern', {}]]) {
    const v = (await post('/api/supplier/marketing/balie/voorstel', { soort: 'post', uitgang, concept: 'Reserveer: ' + adres }, buur)).body.voorstel;
    assert.equal((await post('/api/supplier/marketing/balie/beslis', { id: v.id, actie: 'goedkeuren', ...extra }, buur)).status, 200);
  }
  const { ctx, page, fouten } = await open(buur, 360);
  const teBreed = () => page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll('main p')].filter((p) => p.scrollWidth > p.clientWidth).map((p) => p.innerText)]);
  try {
    await page.locator('#balieOud summary').click();
    await page.waitForFunction((a) => [...document.querySelectorAll('#balie .tekst')].filter((p) => p.textContent.includes(a)).length === 2, adres);   // ingepland, en klaar om zelf te plaatsen
    assert.deepEqual(await teBreed(), [0]);
    await page.getByRole('button', { name: 'Planning bekijken' }).click();
    await page.locator('#stUit [data-regel]', { hasText: 'Reserveer: ' }).waitFor();
    assert.deepEqual(await teBreed(), [0], 'ook met de planning open');
    await page.locator('#anaCampagneNaam').fill('Oudjaarsavond');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => /Zet deze link in uw stuk: http/.test(document.querySelector('#anaCampagneUit').textContent));
    assert.deepEqual(await teBreed(), [0], 'ook met een campagnelink');
    assert.deepEqual(fouten, []);
  } finally { await ctx.close(); }
});

test('een deel dat niet laadt, neemt de rest van het scherm niet mee', { skip }, async () => {
  const stuk = ['draaiboek', 'beeld', 'teampost', 'analyse'];
  const { ctx, page, fouten } = await open(buur, 820, async (p) => {
    for (const pad of stuk) await p.route('**/api/supplier/marketing/' + pad, (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"Even niet"}' }));
  });
  try {
    await page.waitForFunction(() => /voorstel(len)? wacht/.test(document.querySelector('#balieStand').textContent));
    await page.waitForFunction(() => ['#dbTelling', '#supTeamStand', '#analyse'].every((s) => /niet te laden\. Even niet\./.test(document.querySelector(s).textContent)));
    assert.equal(await page.locator('#dosBewaar').isDisabled(), false);
    await eigenTekst(page, 'salon', 'Een post terwijl het beeld niet laadt.');
    assert.match(await kaartMet(page, 'terwijl het beeld').textContent(), /lijst met beelden is nu niet te laden/);
    assert.deepEqual(fouten.filter((f) => !/500/.test(f)), []);
  } finally { await ctx.close(); }
});

/* DE PR-KAMER IS MET KLIKKEN TE BEREIKEN. De planning wees naar "uw kantoor, onder Marketing", en dat
   kantoor opent alleen uit de personeelskiezer van Magnaat Test. Nu staat er een knop bij de planning,
   en die werkt ook buiten Magnaat Test. Het Kantoor blijft voor managers: met hetzelfde adres krijgt
   een medewerker de gewone app. */
test('vanaf de planning opent een manager de PR-kamer met een klik, en een medewerker niet', { skip }, async () => {
  const zoalsInHetEcht = (p) => p.route('**/api/health', async (r) => { const a = await r.fetch(); await r.fulfill({ response: a, json: { ...await a.json(), testomgeving: false } }); });
  for (const voor of [undefined, zoalsInHetEcht]) {
    const { ctx, page, fouten } = await open(manager, 390, voor);
    try {
      for (const keer of [1, 2]) {
        await page.getByRole('button', { name: 'Planning bekijken' }).click();
        await page.waitForFunction(() => /De PR-kamer opent u met de knop hieronder/.test(document.querySelector('#stUit').textContent));
        await page.getByRole('link', { name: 'Open de PR-kamer' }).click();
        await page.waitForSelector('#prPlusWortel #prPlanGo');
        // de werkplek sluiten geeft de gewone app terug, ook na een herlading; Marketing staat daar onder Meer
        await page.click('#stExit');
        await page.reload({ waitUntil: 'domcontentloaded' });
        await page.waitForSelector('#app.active [data-marketing]', { state: 'attached' });
        assert.equal(await page.locator('#station.on').count(), 0, 'keer ' + keer);
        await page.evaluate(() => document.querySelector('[data-marketing]').click());
        await page.waitForURL('**' + ROUTE);
      }
      assert.deepEqual(fouten, []);
    } finally { await ctx.close(); }
  }
  const { ctx, page } = await open(kok);
  try {
    await page.goto(srv.base + '/apps/leverancier.html#pr-kamer', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#app.active [data-goto2]', { state: 'attached' });
    assert.deepEqual([await page.locator('#station.on').count(), await page.locator('#prPlusWortel').count()], [0, 0]);
  } finally { await ctx.close(); }
});

test('medewerker zonder managerrecht ziet de uitleg van de server en geen formulier', { skip }, async () => {
  const { ctx, page, fouten } = await open(kok);
  try {
    await page.waitForSelector('#main .ds-status');
    assert.equal(await page.locator('#dosBewaar').count(), 0);
    assert.equal(await page.locator('#agentSchrijf').count(), 0);
    assert.deepEqual(fouten.filter(f => !/403/.test(f)), []);
  } finally { await ctx.close(); }
});

test('zonder zaaksessie blijft de inloggrens zichtbaar', { skip }, async () => {
  const { ctx, page, fouten } = await open(null);
  try {
    await page.waitForSelector('.ds-status.inlog');
    await alleenOntwerpsysteem(page);
    assert.deepEqual(fouten, []);
  } finally { await ctx.close(); }
});
