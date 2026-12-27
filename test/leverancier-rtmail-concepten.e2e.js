/* Van goedgekeurd naar verstuurd (MARKETING.md par. 4 en 6.5): een mail die de manager
   op de marketingbalie goedkeurt, wordt een concept in het postvak van de zaak. Tot
   22 december 2026 was dat concept op geen enkel scherm te zien.

   Wat hier vast moet staan, in een echte browser tegen een echte server: de kaart op de
   balie wijst naar precies dat concept, wat er in het formulier staat is wat er aankomt,
   een dubbele klik verstuurt een keer, weggooien vraagt het na, en een concept dat er niet
   meer is wordt zo genoemd. Teruggaan naar de lijst bewaart wat u wijzigde, en lukt dat niet
   dan blijft het staan. Een andere zaak ziet er niets van.
   Draai: node --test test/leverancier-rtmail-concepten.e2e.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { startServer, stop, letOpFouten, laadPlaywright, browserOpties, geenBrowser, maakBetaaldRtgTestaccount, wachtOpWaarde } = require('./helper');

const pw = laadPlaywright(), skip = geenBrowser(pw);
let srv, browser, dataDir, manager, buur, lid;

async function post(pad, body, token) {
  const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify(body || {}) });
  const uit = await r.json();
  assert.equal(r.status, 200, pad + ' ' + JSON.stringify(uit).slice(0, 200));
  return uit;
}
const inlog = async (code) => {
  const man = (await post('/api/supplier/roster', { code })).staff.find((s) => s.role === 'manager');
  return (await post('/api/supplier/login', { code, staffId: man.id, pin: '1234' })).token;
};
const concepten = async (token) => (await post('/api/supplier/rtmail/concepten', {}, token)).concepten;

test.before(async () => {
  if (skip) return;
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-rtmail-concepten-'));
  srv = await startServer({ env: { NODE_ENV: 'test', RTG_DEMO: '1', RTG_AI_UIT: '1', SMTP_URL: '', RTG_DATA_DIR: dataDir } });
  browser = await pw.chromium.launch(browserOpties(pw));
  manager = await inlog('KIKUNOI'); buur = await inlog('HOSHI');
  const r = await post('/api/auth/register', { name: 'Concept Klant', email: 'conceptklant@example.test', phone: '0612345781',
    password: 'geheim12345', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
  maakBetaaldRtgTestaccount(dataDir, 'conceptklant@example.test');
  lid = { token: r.token, naam: (await post('/api/member/rtmail/adres', {}, r.token)).adres.split('@')[0] };
  await post('/api/supplier/marketing/dossier/zet', { versie: 0, voice: { aanspreekvorm: 'u' }, uitgangen: ['rtmail'] }, manager);
});
test.after(async () => {
  try { if (browser) await browser.close(); }
  finally { if (srv) await stop(srv.child); if (dataDir) fs.rmSync(dataDir, { recursive: true, force: true }); }
});

async function open(pad, width) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  await ctx.addInitScript((t) => { localStorage.setItem('rtg_sup_token', t); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, manager);
  const page = await ctx.newPage(), fouten = letOpFouten(page, []);
  await page.goto(srv.base + pad, { waitUntil: 'domcontentloaded' });
  return { ctx, page, fouten };
}
const past = async (page) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'niets steekt buiten beeld');
const voorstel = (concept) => post('/api/supplier/marketing/balie/voorstel', { agent: 'handmatig', soort: 'mail', uitgang: 'rtmail', concept }, manager);

for (const width of [390, 1280]) {
  test('een goedgekeurde mail is vanaf de balie te vinden, aan te passen en te versturen (' + width + ')', { skip }, async () => {
    const onderwerp = 'De winterkaart ' + width;
    const { voorstel: v } = await voorstel('Onderwerp: ' + onderwerp + '\n\nWij schenken u graag een glas in.');
    const { ctx, page, fouten } = await open('/apps/leverancier-marketing.html', width);
    try {
      const kaart = page.locator('[data-voorstel="' + v.id + '"]');
      await kaart.getByRole('button', { name: 'Goedkeuren' }).click();
      await kaart.getByRole('link', { name: 'Open het concept' }).click();
      await page.waitForSelector('#cTxt');
      assert.match(page.url(), /\/apps\/leverancier-rtmail\.html$/, 'het nummer blijft niet in de adresbalk staan');
      assert.equal(await page.inputValue('#cOnd'), onderwerp);
      assert.equal(await page.inputValue('#cTxt'), 'Wij schenken u graag een glas in.', 'het concept is de goedgekeurde tekst');
      await past(page);

      await page.click('#cVerstuur');
      await page.waitForFunction(() => /Vul een ontvanger/.test(document.querySelector('#cFout').textContent));
      assert.equal((await concepten(manager)).filter((c) => c.onderwerp === onderwerp).length, 1, 'zonder ontvanger gaat er niets weg');

      /* wat er staat is wat er aankomt, ook als het net veranderde en nooit apart is bewaard */
      await page.fill('#cNaar', lid.naam);
      await page.fill('#cTxt', 'Wij schenken u graag twee glazen in.');
      await page.evaluate(() => { const k = document.querySelector('#cVerstuur'); k.click(); k.click(); });
      await page.waitForFunction(() => document.querySelector('#tabUit.aan'));
      await page.locator('#main .rij', { hasText: onderwerp }).waitFor();
      const binnen = (await post('/api/member/rtmail/inbox', {}, lid.token)).berichten.filter((m) => m.onderwerp === onderwerp);
      assert.deepEqual(binnen.map((m) => m.tekst), ['Wij schenken u graag twee glazen in.'], 'een keer, met de tekst van het scherm');
      assert.equal((await concepten(manager)).filter((c) => c.onderwerp === onderwerp).length, 0);

      /* de kaart op de balie wijst nu naar iets dat weg is, en het scherm zegt dat */
      await page.goto(srv.base + '/apps/leverancier-rtmail.html#concept-' + v.id.slice(0, 6), { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => /staat er niet meer: het is verstuurd of weggegooid/.test(document.querySelector('#main').textContent));
      await past(page);
      assert.deepEqual(fouten.filter((f) => !/40[049]/.test(f)), []);
    } finally { await ctx.close(); }
  });
}

test('een concept bewaren, weggooien na een vraag, en het getal op het tabblad', { skip }, async () => {
  const { voorstel: v } = await voorstel('Onderwerp: Proeverij\n\nKomt u proeven?');
  await post('/api/supplier/marketing/balie/beslis', { id: v.id, actie: 'goedkeuren', versie: v.versie }, manager);
  const { ctx, page, fouten } = await open('/apps/leverancier-rtmail.html', 390);
  try {
    await page.waitForFunction(() => /^Concepten \(1\)$/.test(document.querySelector('#tabCon').textContent));
    await page.click('#tabCon');
    const rij = page.locator('#main .rij', { hasText: 'Proeverij' });
    assert.match(await rij.innerText(), /Nog geen ontvanger · Komt u proeven\?/);
    await rij.click();
    await page.fill('#cOnd', 'Proeverij op vrijdag');
    await page.click('#cBewaar');
    await page.waitForFunction(() => document.querySelector('#cStand').textContent === 'Bewaard.');
    assert.deepEqual((await concepten(manager)).map((c) => [c.onderwerp, c.tekst, c.naar]), [['Proeverij op vrijdag', 'Komt u proeven?', '']]);

    await page.click('#cWeg');
    assert.equal(await page.locator('#cVerstuur').isVisible(), false, 'tijdens de vraag is er niets anders te kiezen');
    await page.click('#cNee');
    assert.equal((await concepten(manager)).length, 1, 'houden doet niets');
    await page.click('#cWeg');
    await page.click('#cJa');
    await page.waitForFunction(() => /Het concept is weggegooid\.[\s\S]*Er staat niets klaar/.test(document.querySelector('#main').textContent));
    assert.equal(await page.locator('#tabCon').textContent(), 'Concepten');
    assert.deepEqual(await concepten(manager), []);
    assert.deepEqual(fouten, []);
  } finally { await ctx.close(); }
});

/* Een concept dat al klaarstaat, geopend vanuit de lijst; en wat het scherm aan de server vraagt. */
const maak = async (b) => (await post('/api/supplier/rtmail/concept/bewaar', b, manager)).concept;
async function openUitLijst(onderwerp) {
  const s = await open('/apps/leverancier-rtmail.html#concepten', 390), bewaard = [], lijsten = [];
  await s.page.locator('#main .rij', { hasText: onderwerp }).click();
  await s.page.waitForSelector('#cTxt');
  s.page.on('request', (q) => {
    if (q.url().endsWith('/rtmail/concept/bewaar') && 'tekst' in q.postDataJSON()) bewaard.push(q.postDataJSON());
    if (q.url().endsWith('/rtmail/concepten')) lijsten.push(q.url());
  });
  return { ...s, bewaard, lijsten };
}
const dubbel = (page, kies) => page.evaluate((k) => { const knop = document.querySelector(k); knop.click(); knop.click(); }, kies);
const tekstVan = (page) => page.locator('#main').innerText();

test('teruggaan naar de lijst bewaart wat u wijzigde, en doet niets als er niets anders is', { skip }, async () => {
  const c = await maak({ onderwerp: 'Uw vraag', tekst: 'Tekst een.' });
  const { ctx, page, fouten, bewaard, lijsten } = await openUitLijst('Uw vraag');
  try {
    await dubbel(page, '#terug');
    await page.locator('#main .rij', { hasText: 'Uw vraag' }).click();
    assert.deepEqual(bewaard, [], 'er was niets gewijzigd');
    assert.equal(lijsten.length, 1, 'een tweede lijst zou een net geopend concept wegvegen');

    const lang = 'Een heel lang uitgewerkt antwoord dat ik net typte.';
    await page.fill('#cNaar', lid.naam);
    await page.fill('#cTxt', lang);
    await dubbel(page, '#terug');
    await page.waitForFunction(() => /Uw wijziging is bewaard\./.test(document.querySelector('#main [role="status"]') && document.querySelector('#main [role="status"]').textContent));
    assert.equal(bewaard.length, 1, 'een dubbele klik bewaart een keer');
    assert.deepEqual((await concepten(manager)).filter((x) => x.id === c.id).map((x) => [x.onderwerp, x.tekst, x.naar]), [['Uw vraag', lang, lid.naam + '@rtmail']]);
    await past(page);
    await page.locator('#main .rij', { hasText: 'Uw vraag' }).click();
    assert.equal(await page.inputValue('#cTxt'), lang);

    /* Zelf bewaard, dan is er bij teruggaan niets meer te doen. */
    await page.fill('#cTxt', lang + ' Tot vrijdag.');
    await page.click('#cBewaar');
    await page.waitForFunction(() => document.querySelector('#cStand').textContent === 'Bewaard.');
    await page.click('#terug');
    await page.locator('#main .rij', { hasText: 'Uw vraag' }).waitFor();
    assert.equal(bewaard.length, 2);
    assert.doesNotMatch(await tekstVan(page), /Uw wijziging is bewaard/);

    /* Maakt u het bericht leeg, dan is ook dat bewaard, en dat staat er. */
    await page.locator('#main .rij', { hasText: 'Uw vraag' }).click();
    await page.fill('#cTxt', '');
    await page.click('#terug');
    await page.waitForFunction(() => /Uw wijziging is bewaard\. Het bericht is leeg\./.test(document.querySelector('#main').textContent));
    await post('/api/supplier/rtmail/concept/weg', { id: c.id }, manager);
    assert.deepEqual(fouten, []);
  } finally { await ctx.close(); }
});

test('lukt bewaren bij het teruggaan niet, dan blijft het concept open met de reden', { skip }, async () => {
  const c = await maak({ onderwerp: 'Uw offerte', tekst: 'Tekst een.' });
  const { ctx, page, fouten } = await openUitLijst('Uw offerte');
  try {
    const mijn = 'Wat ik net typte.', zonder = page.getByRole('button', { name: 'Terug zonder te bewaren' });
    await page.fill('#cTxt', mijn);
    assert.equal(await zonder.isVisible(), false);
    await page.route('**/rtmail/concept/bewaar', (r) => r.abort());
    /* Ook bij een dubbele klik gaat er niets verloren: de uitweg is een eigen knop. */
    await page.locator('#terug').dblclick();
    await page.waitForFunction(() => /Er kwam geen antwoord van RTG\. Controleer uw verbinding/.test(document.querySelector('#cFout').textContent));
    await zonder.waitFor();
    assert.equal(await page.inputValue('#cTxt'), mijn);
    assert.equal(await page.locator('#cTxt').isEnabled(), true, 'u kunt verder typen');
    await page.unroute('**/rtmail/concept/bewaar');

    /* Een collega gooide het intussen weg: bewaren kan niet meer, en dat staat er. */
    await post('/api/supplier/rtmail/concept/weg', { id: c.id }, manager);
    await page.click('#terug');
    await page.waitForFunction(() => /Dit concept bestaat niet in dit postvak/.test(document.querySelector('#cFout').textContent));
    assert.equal(await page.inputValue('#cTxt'), mijn, 'uw tekst staat er nog, om over te nemen');
    await past(page);
    await zonder.click();
    await page.waitForFunction(() => !document.querySelector('#cTxt') && document.querySelector('#tabCon'));
    assert.doesNotMatch(await tekstVan(page), /Uw wijziging is bewaard/);
    assert.equal((await concepten(manager)).filter((x) => x.onderwerp === 'Uw offerte').length, 0);
    assert.deepEqual(fouten.filter((f) => !/400|Failed to load|ERR_FAILED/.test(f)), []);
  } finally { await ctx.close(); }
});

test('wijzigde een ander scherm het concept intussen, dan gaat uw tekst er bij het teruggaan niet vanzelf overheen', { skip }, async () => {
  const c = await maak({ onderwerp: 'Uw menukaart', tekst: 'Tekst van vanmorgen.' });
  const nu = async () => (await concepten(manager)).find((x) => x.id === c.id).tekst;
  const { ctx, page, fouten } = await openUitLijst('Uw menukaart');
  try {
    await page.fill('#cTxt', 'Tekst van vanmorgen');
    await maak({ id: c.id, tekst: 'De uitgewerkte menukaart.' });
    await page.click('#terug');
    await page.waitForFunction(() => /intussen op een andere plek gewijzigd\. Uw tekst is niet bewaard\./.test(document.querySelector('#main').textContent));
    assert.equal(await nu(), 'De uitgewerkte menukaart.');
    assert.equal(await page.inputValue('#cTxt'), 'Tekst van vanmorgen', 'wat u typte staat er nog');
    assert.equal(await page.getByRole('button', { name: 'Terug zonder te bewaren' }).isVisible(), true);
    /* Met Bewaren kiest u er zelf voor. Daarna is het weer uw tekst en valt er niets te vragen. */
    await page.click('#cBewaar');
    await page.waitForFunction(() => document.querySelector('#cStand').textContent === 'Bewaard.');
    assert.equal(await nu(), 'Tekst van vanmorgen');
    await page.fill('#cTxt', 'Tekst van vanmiddag.');
    await page.click('#terug');
    await page.waitForFunction(() => /Uw wijziging is bewaard\./.test(document.querySelector('#main').textContent));
    assert.equal(await nu(), 'Tekst van vanmiddag.');
    await post('/api/supplier/rtmail/concept/weg', { id: c.id }, manager);
    assert.deepEqual(fouten, []);
  } finally { await ctx.close(); }
});

/* DE KNOP NAAR DE LIJST IS NIET DE ENIGE WEG ERUIT. Met de terugknop van de telefoon, met
   verversen of met een andere bladzijde was een gewijzigd concept weg, zonder vraag. */
test('wie de bladzijde verlaat is zijn tekst niet kwijt, en schrijft niet over die van een ander heen', { skip }, async () => {
  const c = await maak({ onderwerp: 'Uw tafel', tekst: 'Tekst een.' });
  const nu = async () => (await concepten(manager)).find((x) => x.id === c.id);
  const staat = (tekst) => wachtOpWaarde(async () => (await nu()).tekst === tekst, { wat: 'het concept "' + tekst + '"' });
  const { ctx, page, fouten } = await open('/apps/leverancier-marketing.html', 390);
  /* Wat een bladzijde nog verstuurt terwijl zij weggaat, meldt Playwright niet. Dit lijstje overleeft haar. */
  await ctx.addInitScript(() => {
    const echt = window.fetch;
    window.fetch = function (pad, o) {
      if (String(pad).endsWith('/concept/bewaar')) sessionStorage.setItem('gestuurd', (sessionStorage.getItem('gestuurd') || '') + o.body + '\n');
      return echt.apply(this, arguments);
    };
  });
  const gestuurd = async () => (await page.evaluate(() => { const t = sessionStorage.getItem('gestuurd') || ''; sessionStorage.removeItem('gestuurd'); return t; }))
    .split('\n').filter(Boolean).map((t) => JSON.parse(t).tekst);
  const weg = () => page.goto(srv.base + '/apps/leverancier-marketing.html');
  const weer = async () => { await page.goto(srv.base + '/apps/leverancier-rtmail.html#concept-' + c.id, { waitUntil: 'domcontentloaded' }); await page.waitForSelector('#cTxt'); };
  try {
    for (const [wat, ga] of [['terug', () => page.goBack()], ['verversen', () => page.reload()], ['een andere bladzijde', weg]]) {
      await weer();
      await page.fill('#cTxt', 'Beste gast, geschreven voor ' + wat + '.');
      await ga();
      await staat('Beste gast, geschreven voor ' + wat + '.');
    }
    assert.equal((await gestuurd()).length, 3, 'elke keer een verzoek');

    /* Een collega schreef er intussen iets in: dat blijft staan. */
    await weer();
    await page.fill('#cTxt', 'Mijn versie.');
    await maak({ id: c.id, tekst: 'De versie van een collega.' });
    await weg();
    assert.deepEqual(await gestuurd(), ['Mijn versie.']);
    await weer();
    assert.equal(await page.inputValue('#cTxt'), 'De versie van een collega.');

    /* Koos u zelf voor niet bewaren, of wijzigde u niets, dan gaat er bij het weggaan niets mee. */
    await weg();
    assert.deepEqual(await gestuurd(), []);
    await weer();
    await page.fill('#cTxt', 'Deze wil ik niet.');
    await page.route('**/rtmail/concept/bewaar', (r) => r.abort());
    await page.click('#terug');
    const zonder = page.getByRole('button', { name: 'Terug zonder te bewaren' });
    await zonder.waitFor();
    await page.unroute('**/rtmail/concept/bewaar');
    await gestuurd();
    await zonder.click();
    await weg();
    assert.deepEqual([await gestuurd(), (await nu()).tekst], [[], 'De versie van een collega.']);

    /* Een gepland bericht gaat vanzelf weg op zijn moment, dus een halve tekst komt er niet in. */
    const plan = new Date(Date.now() + 3600000).toISOString();
    await maak({ id: c.id, plan });
    await weer();
    await page.fill('#cTxt', 'Nog niet af');
    await weg();
    assert.deepEqual([await gestuurd(), (await nu()).tekst, (await nu()).plan], [[], 'De versie van een collega.', plan]);
    await post('/api/supplier/rtmail/concept/weg', { id: c.id }, manager);
    assert.deepEqual(fouten.filter((f) => !/409|ERR_FAILED/.test(f)), []);
  } finally { await ctx.close(); }
});

test('een gepland bericht gaat niet half geschreven de deur uit omdat u naar de lijst ging', { skip }, async () => {
  const over = (ms) => new Date(Date.now() + ms).toISOString(), plan = over(3600000);
  const c = await maak({ onderwerp: 'Uw reservering', tekst: 'Tekst een.', naar: lid.naam, plan });
  const nu = async () => (await concepten(manager)).find((x) => x.id === c.id);
  const { ctx, page, fouten } = await openUitLijst('Uw reservering');
  try {
    /* Nog niet aan de beurt: het moment blijft staan, en de lijst zegt dat het zo weggaat. */
    await page.fill('#cTxt', 'Tekst twee.');
    await page.click('#terug');
    await page.waitForFunction(() => /Uw wijziging is bewaard\. Dit bericht gaat op .+ zo weg\./.test(document.querySelector('#main').textContent));
    assert.deepEqual([(await nu()).tekst, (await nu()).plan], ['Tekst twee.', plan]);

    /* Een collega zette het moment eerder en het is zover terwijl u nog schrijft: de lijst openen
       zou het versturen. Dit scherm kent alleen het oude moment. */
    await page.locator('#main .rij', { hasText: 'Uw reservering' }).click();
    await page.fill('#cTxt', 'Tekst drie, nog niet af');
    await maak({ id: c.id, plan: over(50000) });
    await page.click('#terug');
    await page.waitForFunction(() => /Uw wijziging is bewaard\. Het bericht stond gepland op .+ en is niet verstuurd, want u was er nog mee bezig\. Verstuur het zelf als het klaar is\./.test(document.querySelector('#main').textContent));
    assert.deepEqual([(await nu()).tekst, (await nu()).plan], ['Tekst drie, nog niet af', null]);
    assert.equal((await post('/api/member/rtmail/inbox', {}, lid.token)).berichten.filter((m) => m.onderwerp === 'Uw reservering').length, 0);
    await post('/api/supplier/rtmail/concept/weg', { id: c.id }, manager);
    assert.deepEqual(fouten, []);
  } finally { await ctx.close(); }
});

test('een andere zaak ziet het concept niet en kan er niets mee', { skip }, async () => {
  const { voorstel: v } = await voorstel('Onderwerp: Alleen van ons\n\nDit is van Kikunoi.');
  const na = (await post('/api/supplier/marketing/balie/beslis', { id: v.id, actie: 'goedkeuren', versie: v.versie }, manager)).voorstel;
  assert.equal(na.verwijzing.soort, 'concept');
  assert.deepEqual(await concepten(buur), []);
  for (const pad of ['concept/bewaar', 'concept/verstuur', 'concept/weg']) {
    const r = await fetch(srv.base + '/api/supplier/rtmail/' + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + buur },
      body: JSON.stringify({ id: na.verwijzing.id, naar: 'hoshi', tekst: 'gekaapt' }) });
    assert.equal(r.status, 400, pad);
  }
  assert.deepEqual((await concepten(manager)).map((c) => [c.id, c.tekst, c.naar]), [[na.verwijzing.id, 'Dit is van Kikunoi.', '']]);
});
