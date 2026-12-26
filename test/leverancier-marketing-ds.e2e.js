/* Het marketingscherm van een zaak (MARKETING.md par. 4), door een echte
   browser tegen een echte server; geen API-stubs.

   Wat hier vast moet staan: een manager kan zonder de API het merkdossier
   vastleggen, een agent laten schrijven en een voorstel goedkeuren, en pas dan
   staat er iets op De Salon. Een medewerker zonder managerrecht ziet de uitleg
   van de server en geen formulier. Het scherm draagt alleen het ontwerpsysteem. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper');
const { decodeer, PAD } = require('../server/middleware/stijlbundel-rij');
const pw = laadPlaywright(), skip = geenBrowser(pw);
const ROUTE = '/apps/leverancier-marketing.html';
let srv, browser, manager, kok, dataDir;

async function post(pad, body, auth) {
  const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json',
    ...(auth ? { Authorization: 'Bearer ' + auth } : {}) }, body: JSON.stringify(body || {}) });
  return { status: r.status, body: await r.json() };
}
async function open(auth, width = 390) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  await ctx.addInitScript(t => { if (t) localStorage.setItem('rtg_sup_token', t); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, auth);
  const page = await ctx.newPage(), fouten = letOpFouten(page, []);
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
  assert.ok(manager && kok);
});
test.after(async () => {
  try { if (browser) await browser.close(); }
  finally { if (srv) await stop(srv.child); if (dataDir) fs.rmSync(dataDir, { recursive: true, force: true }); }
});

test('manager: dossier vastleggen, agent laten schrijven, goedkeuren naar De Salon', { skip }, async () => {
  const { ctx, page, fouten } = await open(manager);
  const besluiten = [];
  page.on('request', r => {
    if (r.url().endsWith('/api/supplier/marketing/balie/beslis')) besluiten.push(r.postDataJSON());
  });
  try {
    await page.waitForFunction(() => /Nog geen merkdossier/.test(document.querySelector('#dossierStand').textContent));
    await alleenOntwerpsysteem(page);
    /* de ochtend staat bovenaan; bereik, boekingen en omzet zijn gemeten en zeggen wat ze niet tellen */
    await page.waitForFunction(() => /Alles loopt/.test(document.querySelector('#ochtendTitel').textContent));
    assert.match(await page.locator('[data-regel="omzet"]').textContent(), /betaald, zonder wat werd terugbetaald/);
    assert.match(await page.locator('[data-regel="bereik"]').textContent(), /De Salon wordt niet per dag geteld/);
    assert.doesNotMatch(await page.locator('[data-regel="omzet"]').textContent(), /Niet na te kijken/);
    /* het draaiboek telt, en noemt geen namen: nog niemand meldde zich aan */
    await page.waitForFunction(() => /van de 0 aangemelde klanten/.test(document.querySelector('#dbTelling').textContent));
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
    const oorspronkelijk = await concept.inputValue();
    await concept.fill('Nieuw wintermenu, en goedkoop ook.');
    await page.getByRole('button', { name: 'Goedkeuren' }).click();
    await page.waitForFunction(() => /tegen een regel/.test(document.querySelector('#melding').textContent));
    assert.equal(((await post('/api/supplier/salon/stats', {}, manager)).body.posts || 0), voor.posts || 0);
    await page.waitForFunction(() => document.querySelector('[data-voorstel] textarea.concept').defaultValue === 'Nieuw wintermenu, en goedkoop ook.');

    await page.locator('[data-voorstel] textarea.concept').first().fill('Nieuw wintermenu: zeven gangen rond de winterbiet.');
    await page.getByRole('button', { name: 'Goedkeuren' }).click();
    await page.waitForFunction(() => /Goedgekeurd/.test(document.querySelector('#balie').textContent));
    assert.match(await page.locator('#balie').textContent(), /geplaatst op De Salon/);
    /* dossier, voorstel en besluit zijn gedaan; nu wijst de gids naar de aanmeldingen */
    await page.waitForFunction(() => /3 van de 4 stappen gedaan/.test(document.querySelector('#startStand').textContent));
    assert.equal(await page.getByRole('link', { name: 'Naar deze stap' }).getAttribute('href'), '#studioSectie');
    assert.match(await page.locator('#balieStand').textContent(), /keten klopt/);
    assert.match(await page.locator('[data-regel="wacht"]').textContent(), /Er wacht niets/);
    const na = (await post('/api/supplier/salon/stats', {}, manager)).body;
    assert.equal((na.posts || 0), (voor.posts || 0) + 1);
    assert.deepEqual(besluiten.map(b => [b.actie, b.gezienConcept, b.concept || null]), [
      ['aanpassen', oorspronkelijk, 'Nieuw wintermenu, en goedkoop ook.'],
      ['goedkeuren', 'Nieuw wintermenu, en goedkoop ook.', null],
      ['aanpassen', 'Nieuw wintermenu, en goedkoop ook.', 'Nieuw wintermenu: zeven gangen rond de winterbiet.'],
      ['goedkeuren', 'Nieuw wintermenu: zeven gangen rond de winterbiet.', null]
    ], 'het scherm draagt zijn eigen lezing en daarna het antwoord op de eigen aanpassing mee');
    /* wat het opleverde: de geplaatste post wordt geteld, zonder namen */
    await page.waitForFunction(() => /0 likes, 0 reacties op De Salon/.test(document.querySelector('#analyse').textContent));

    /* de Repurposer maakt er twee externe varianten van, en verstuurt niets */
    await page.getByRole('button', { name: 'Hergebruik voor andere uitgangen' }).click();
    await page.waitForFunction(() => /2 nieuwe voorstellen liggen op de balie/.test(document.querySelector('#melding').textContent));
    assert.match(await page.locator('#balieStand').textContent(), /2 voorstellen wachten/);
    assert.match(await page.locator('#balie').textContent(), /Formaat: kort bericht \(tot 280 tekens\)/);

    /* Finance: beide agents antwoorden in woorden en voeren niets uit */
    await page.getByRole('button', { name: 'Herinneringen voorstellen' }).click();
    await page.waitForFunction(() => /op de balie\.|Geen nieuwe herinneringen/.test(document.querySelector('#finStand').textContent));
    await page.getByRole('button', { name: 'Betalingen koppelen' }).click();
    await page.waitForFunction(() => /op de balie\.|Geen nieuwe koppelingen/.test(document.querySelector('#finStand').textContent));
    const fin = (await post('/api/supplier/marketing/balie', {}, manager)).body.voorstellen.filter((v) => v.uitgang === 'facturen');
    assert.ok(fin.every((v) => v.status === 'wacht' && !v.uitgevoerd), 'finance voert niets uit zonder goedkeuring');
    if (fin.length) assert.match(await page.locator('#balie').textContent(), /Finance/);

    /* Support: de agent antwoordt in woorden en verstuurt niets */
    await page.getByRole('button', { name: 'Antwoorden voorstellen' }).click();
    await page.waitForFunction(() => /op de balie|Geen nieuwe antwoordconcepten/.test(document.querySelector('#supStand').textContent));
    const sup = (await post('/api/supplier/marketing/balie', {}, manager)).body.voorstellen.filter((v) => v.uitgang === 'gastchat');
    assert.ok(sup.every((v) => v.status === 'wacht' && !v.uitgevoerd), 'support verstuurt niets zonder goedkeuring');
    await page.getByRole('button', { name: 'Veelgestelde vragen voorstellen' }).click();
    await page.waitForFunction(() => /Nog geen pagina: |veelgestelde vragen ligt op de balie/.test(document.querySelector('#supStand').textContent));
    /* het teampostvak: een pincode-manager heeft geen eigen teams, en het scherm zegt waarom */
    await page.waitForFunction(() => /niet met een ledenaccount ingelogd/.test(document.querySelector('#supTeamStand').textContent));
    assert.equal(await page.locator('#supTeam option').count(), 1);

    /* Pipeline: opvolgen antwoordt in woorden en zet niets klaar; de voorbereiding zegt wat er niet is */
    await page.getByRole('button', { name: 'Offertes opvolgen' }).click();
    await page.waitForFunction(() => /op de balie\.|Geen offerte ligt 10 dagen/.test(document.querySelector('#pipStand').textContent));
    const pip = (await post('/api/supplier/marketing/balie', {}, manager)).body.voorstellen.filter((v) => v.uitgang === 'offertes');
    assert.ok(pip.every((v) => v.status === 'wacht' && !v.uitgevoerd), 'pipeline zet niets klaar zonder goedkeuring');
    /* Delivery: beide agents antwoorden in woorden en zetten niets klaar */
    await page.getByRole('button', { name: 'Kickoffs voorstellen' }).click();
    await page.waitForFunction(() => /op de balie\.|Geen lopende klus zonder kickoff/.test(document.querySelector('#delStand').textContent));
    await page.getByRole('button', { name: 'Updates voorstellen' }).click();
    await page.waitForFunction(() => /op de balie\.|Geen klus is aan een update toe/.test(document.querySelector('#delStand').textContent));
    const del = (await post('/api/supplier/marketing/balie', {}, manager)).body.voorstellen.filter((v) => v.uitgang === 'klussen');
    assert.ok(del.every((v) => v.status === 'wacht' && !v.uitgevoerd), 'delivery zet niets klaar zonder goedkeuring');
    /* Outreach: reacties op Mall-vragen komen op de balie, niets gezet; Research leest */
    await page.getByRole('button', { name: 'Reacties voorstellen' }).click();
    await page.waitForFunction(() => /op de balie\.|Geen open vraag in de Mall/.test(document.querySelector('#outStand').textContent));
    const out = (await post('/api/supplier/marketing/balie', {}, manager)).body.voorstellen.filter((v) => v.uitgang === 'aanvragen');
    assert.ok(out.every((v) => v.status === 'wacht' && !v.uitgevoerd), 'outreach reageert niet zonder goedkeuring');
    await page.getByRole('button', { name: 'Markt bekijken' }).click();
    await page.waitForFunction(() => /nooit namen|Niet na te kijken/.test(document.querySelector('#resUit').textContent));
    await page.getByRole('button', { name: 'Afspraken van deze week' }).click();
    await page.waitForFunction(() => /niets bewaard/.test(document.querySelector('#resUit').textContent));
    // Email Analyst: kliks per mail, met de zin over wat niet gemeten wordt
    await page.getByRole('button', { name: 'Kliks per mail' }).click();
    await page.waitForFunction(() => /Wie klikte/.test(document.querySelector('#anaKliksUit').textContent));
    // Call Tracker: een campagnelink maken; de lijst zegt wat niet gemeten wordt
    await page.locator('#anaCampagneNaam').fill('Wintermenu');
    await page.getByRole('button', { name: 'Campagnelink maken' }).click();
    await page.waitForFunction(() => /Zet deze link in uw stuk: .*campagne=/.test(document.querySelector('#anaCampagneUit').textContent));
    assert.match(await page.locator('#anaCampagneUit').textContent(), /Wintermenu: 0 boeking\(en\), 0 reservering\(en\).*Wie boekte/);
    await page.getByLabel('Codenaam van de klant').fill('Niemand Hier');
    await page.getByRole('button', { name: 'Gesprek voorbereiden' }).click();
    await page.waitForFunction(() => /geen gegevens van Niemand Hier/.test(document.querySelector('#pipVoorbereiding').textContent));
    // de rest van het team: planning, reacties, trends, publiek en de aanmeldtekst
    const st = (re) => page.waitForFunction((r) => new RegExp(r).test(document.querySelector('#stUit').textContent + document.querySelector('#stStand').textContent), re.source);
    await page.getByRole('button', { name: 'Planning bekijken' }).click();
    await st(/Een voorstel krijgt een moment bij het goedkeuren/);
    await page.getByRole('button', { name: 'Salon-reacties beantwoorden' }).click();
    await st(/op de balie|Geen reactie zonder antwoord/);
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

test('Marketing: een oud scherm weigert akkoord en laat de actuele tekst opnieuw lezen', { skip }, async () => {
  const d = await post('/api/supplier/marketing/dossier', {}, manager);
  assert.equal((await post('/api/supplier/marketing/dossier/zet',
    { versie: d.body.versie, voice: { aanspreekvorm: 'u' }, uitgangen: ['rtmail'] }, manager)).status, 200);
  const v = await post('/api/supplier/marketing/balie/voorstel',
    { soort: 'mail', uitgang: 'rtmail', concept: 'De tekst die op het scherm staat.' }, manager);
  assert.equal(v.status, 200);
  const id = v.body.voorstel.id;
  const { ctx, page, fouten } = await open(manager);
  try {
    const kaart = page.locator('[data-voorstel="' + id + '"]');
    await kaart.locator('textarea').waitFor();
    assert.equal(await kaart.locator('textarea').inputValue(), v.body.voorstel.concept);
    const ander = await post('/api/supplier/marketing/balie/beslis', { id, actie: 'aanpassen',
      gezienConcept: v.body.voorstel.concept, concept: 'Een later gewijzigde tekst.' }, manager);
    assert.equal(ander.status, 200);
    const voor = (await post('/api/supplier/rtmail/concepten', {}, manager)).body.concepten;
    const antwoord = page.waitForResponse(r => r.url().endsWith('/api/supplier/marketing/balie/beslis') &&
      r.request().postDataJSON().actie === 'goedkeuren');
    await kaart.getByRole('button', { name: 'Goedkeuren', exact: true }).click();
    const oud = await antwoord;
    assert.equal(oud.request().postDataJSON().gezienConcept, v.body.voorstel.concept);
    assert.equal(oud.status(), 409);
    assert.deepEqual((await post('/api/supplier/rtmail/concepten', {}, manager)).body.concepten, voor);
    await page.waitForFunction(id => document.querySelector('[data-voorstel="' + id + '"] textarea')?.value === 'Een later gewijzigde tekst.', id);
    await kaart.getByRole('button', { name: 'Goedkeuren', exact: true }).click();
    await page.waitForFunction(id => /Goedgekeurd/.test(document.querySelector('[data-voorstel="' + id + '"]').textContent), id);
    const erbij = (await post('/api/supplier/rtmail/concepten', {}, manager)).body.concepten.filter(c => !voor.some(p => p.id === c.id));
    assert.deepEqual(erbij.map(c => c.tekst), ['Een later gewijzigde tekst.']);
    assert.deepEqual(fouten.filter(f => !/\b409\b/.test(f)), []);
  } finally { await ctx.close(); }
});

test('Support: het scherm bewaart en verstuurt exact het gelezen antwoord met de kanaalgrens', { skip }, async () => {
  const lid = (await post('/api/login', { tier: 'rtg', pasApp: 'rtg' })).body.token;
  assert.ok(lid);
  assert.equal((await post('/api/partner/chat/send', { supplierCode: 'KIKUNOI', dept: 'Team',
    text: 'Supportscherm: kan ik later inchecken?' }, lid)).status, 200);
  const { ctx, page, fouten } = await open(manager);
  try {
    await page.getByRole('button', { name: 'Antwoorden voorstellen' }).click();
    await page.waitForFunction(() => /op de balie/.test(document.querySelector('#supStand').textContent));
    const v = (await post('/api/supplier/marketing/balie', {}, manager)).body.voorstellen
      .find(x => x.gastlijn?.vraag.includes('Supportscherm:'));
    assert.ok(v);
    const kaart = page.locator('[data-voorstel="' + v.id + '"]');
    await kaart.locator('textarea').waitFor();
    assert.equal(await kaart.locator('textarea').getAttribute('maxlength'), '500');
    const tekst = 'Laat inchecken kan tot 22.00 uur.';
    await kaart.locator('textarea').fill(tekst);
    const wijziging = page.waitForResponse(r => r.url().endsWith('/api/supplier/marketing/balie/beslis') &&
      r.request().postDataJSON().actie === 'aanpassen');
    await kaart.getByRole('button', { name: 'Aanpassing bewaren', exact: true }).click();
    const aangepast = await wijziging;
    assert.equal(aangepast.status(), 200);
    assert.equal(aangepast.request().postDataJSON().gezienConcept, v.concept);
    const antwoord = await aangepast.json();
    assert.equal(antwoord.voorstel.concept, tekst);
    await page.waitForFunction(id => document.querySelector('[data-voorstel="' + id + '"] textarea')?.defaultValue ===
      'Laat inchecken kan tot 22.00 uur.', v.id);
    const akkoord = page.waitForResponse(r => r.url().endsWith('/api/supplier/marketing/balie/beslis') &&
      r.request().postDataJSON().actie === 'goedkeuren');
    await kaart.getByRole('button', { name: 'Goedkeuren', exact: true }).click();
    const verzonden = await akkoord;
    assert.equal(verzonden.status(), 200);
    assert.equal(verzonden.request().postDataJSON().gezienConcept, tekst);
    assert.equal((await verzonden.json()).voorstel.afhandeling, 'bezorgd');
    const hist = (await post('/api/partner/chat/history', { supplierCode: 'KIKUNOI', dept: 'Team' }, lid)).body.messages;
    assert.equal(hist.at(-1).from, 'partner');
    assert.equal(hist.at(-1).text, tekst);
    assert.equal(hist.filter(x => x.from === 'partner' && x.text === tekst).length, 1);
    assert.deepEqual(fouten, []);
  } finally { await ctx.close(); }
});
