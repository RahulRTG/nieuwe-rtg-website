/* Het facturenscherm van een zaak: open of betaald, en de knop die het zet
   (public/apps/leverancier/leverancier-34b.js, MARKETING.md par. 6.5).

   Drie zinnen in de marketingbalie stuurden de manager al hierheen ("terugdraaien kan bij
   Facturen"), en hier stond alleen een PDF-knop. Vastgelegd in een echte browser: een eigen
   factuur staat open met een uiterste datum, "Betaald" en "Toch niet betaald" doen het ook
   op de server, een kassaverkoop krijgt geen knop, een factuur die Werk OS bijhoudt zegt
   dat, en een medewerker zonder leiding ziet de stand maar geen knop. Na een creditnota lezen
   de zaak en het lid (Mijn facturen, public/apps/app-main/app-main-53a.js) dezelfde stand.
   Draai: node --test test/leverancier-facturen.e2e.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { startServer, stop, stopNet, letOpFouten, laadPlaywright, browserOpties, geenBrowser, maakBetaaldRtgTestaccount, pasAppAdres } = require('./helper');

const pw = laadPlaywright(), skip = geenBrowser(pw);
let srv, browser, dataDir, env, manager, balie;

async function post(pad, body, token) {
  const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
  const uit = await r.json();
  assert.equal(r.status, 200, pad + ' ' + JSON.stringify(uit).slice(0, 200));
  return uit;
}
test.before(async () => {
  if (skip) return;
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-facturen-scherm-'));
  env = { NODE_ENV: 'test', RTG_DEMO: '1', RTG_AI_UIT: '1', SMTP_URL: '', RTG_DATA_DIR: dataDir, RTG_STORE: 'json' };
  srv = await startServer({ env });
  browser = await pw.chromium.launch(browserOpties(pw));
  await inloggen();
});
async function inloggen() {
  const rooster = (await post('/api/supplier/roster', { code: 'KIKUNOI' })).staff;
  const inlog = async (s, pin) => (await post('/api/supplier/login', { code: 'KIKUNOI', staffId: s.id, pin })).token;
  manager = await inlog(rooster.find((s) => s.role === 'manager'), '1234');
  balie = await inlog(rooster.find((s) => s.role !== 'manager'), '5678');
}
test.after(async () => {
  try { if (browser) await browser.close(); }
  finally { if (srv) await stop(srv.child); if (dataDir) fs.rmSync(dataDir, { recursive: true, force: true }); }
});

async function open(token, width, kaart) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  await ctx.addInitScript((t) => { localStorage.setItem('rtg_sup_token', t); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, token);
  const page = await ctx.newPage(), fouten = letOpFouten(page, []);
  await page.goto(srv.base + '/apps/leverancier.html', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#app.active', { timeout: 30000 });
  /* De app zet zijn beginscherm na het starten nog een keer neer; een tik daarvoor gaat dan
     verloren. Dus tikken tot de weergave er werkelijk staat. */
  await page.waitForFunction(() => {
    const v = document.querySelector('.view[data-view="facturen"]'), b = document.querySelector('[data-goto2="facturen"]');
    if (v && v.classList.contains('active') && v.querySelector('#factWrap .mitem')) return true;
    if (b) b.click();
    return false;
  }, null, { timeout: 30000, polling: 700 });
  // de kaart kan ingeklapt zijn (public/shared/focus.js); een tik op de kop opent hem
  if (!await page.locator('#factWrap .mitem').first().isVisible()) await page.locator('#factWrap .tt-h', { hasText: kaart || 'Verstuurde facturen' }).click();
  return { ctx, page, fouten };
}
const maak = async (omschrijving, extra) => (await post('/api/supplier/facturen/maak', { koperNaam: 'Klant', omschrijving, aantal: 1, bedrag: 121, ...extra }, manager)).factuur;
const opServer = async (id) => (await post('/api/supplier/facturen/mijn', {}, manager)).verkocht.find((f) => f.id === id);

for (const width of [390, 1280]) {
  test('een eigen factuur staat open, en de zaak zet hem op betaald en weer terug (' + width + ')', { skip }, async () => {
    const f = await maak('Consult ' + width), pin = await maak('Kassa ' + width, { methode: 'pin' });
    const { ctx, page, fouten } = await open(manager, width);
    const rij = (nr) => page.locator('#factWrap .mitem', { hasText: nr });
    await rij(f.nummer).waitFor();
    assert.match(await rij(f.nummer).innerText(), new RegExp('open, te betalen uiterlijk ' + f.vervaldatum));
    await rij(f.nummer).getByRole('button', { name: 'Betaald', exact: true }).click();
    await rij(f.nummer).getByRole('button', { name: 'Toch niet betaald' }).waitFor();
    assert.match(await rij(f.nummer).innerText(), / · betaald/);
    assert.equal(await page.evaluate(() => (document.activeElement || {}).textContent), 'Toch niet betaald', 'het toetsenbord staat nog op dezelfde factuur');
    assert.equal((await opServer(f.id)).betaald, true);
    await rij(f.nummer).getByRole('button', { name: 'Toch niet betaald' }).click();
    await rij(f.nummer).getByRole('button', { name: 'Betaald', exact: true }).waitFor();
    assert.equal((await opServer(f.id)).betaald, false, 'een vergissing is te herstellen');
    assert.match(await rij(pin.nummer).innerText(), / · pin\n/, 'een verkoop met een betaalwijze zegt die betaalwijze, en geen stand');
    assert.equal(await rij(pin.nummer).locator('[data-factbetaald]').count(), 0, 'een kassaverkoop is al afgerekend');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'niets steekt buiten beeld');
    assert.deepEqual(fouten, []);
    await ctx.close();
  });
}

test('een medewerker ziet de stand en geen knop; het scherm zegt dat een prijs inclusief btw is', { skip }, async () => {
  const f = await maak('Consult medewerker');
  const m = await open(manager, 1280);
  assert.match(await m.page.locator('#factWrap').innerText(), /een prijs is inclusief btw/);
  await m.ctx.close();
  const b = await open(balie, 1280);
  const rij = b.page.locator('#factWrap .mitem', { hasText: f.nummer });
  await rij.waitFor();
  assert.match(await rij.innerText(), /open, te betalen uiterlijk/);
  assert.equal(await b.page.locator('[data-factbetaald]').count(), 0);
  assert.deepEqual(b.fouten, []);
  await b.ctx.close();
});

/* Een creditnota boekt een zaak in Werk OS, achter een project en financiele rechten. Hier gaat het
   om wat er daarna op de twee schermen staat: de echte facturatiekern schrijft in de opslag, terwijl
   de server stilstaat. */
async function inDeOpslag(doe) {
  await stopNet(srv.child);
  const pad = path.join(dataDir, 'db.json'), data = JSON.parse(fs.readFileSync(pad, 'utf8'));
  // de factuurkern schrijft alleen binnen haar collectiepoort; hier is dat deze stilstaande opslag
  const bewerkCollectie = (vorm, werk) => werk(data, { bestaat: { facturen: true, factuurTeller: true, suppliers: true } });
  const kern = require('../server/kern/facturatie').maakFacturatie({ db: { data }, save() {}, crypto: require('crypto'), bewerkCollectie,
    findSupplier: (code) => data.suppliers.find((s) => s.code === code), inBundel: () => true });
  const inPoort = (werk) => kern.metCollecties({}, {}, (_w, motor) => werk(motor));
  const klus = (id, extra) => ({ factuurId: id, verkoperCode: 'KIKUNOI', actor: 'proef', reden: 'Afgesproken correctie', ...extra });
  await doe({
    async crediteer(id, terugbetaalDatum) {
      const b = klus(id, { creditregels: [{ bronRegel: 0, bedragMinor: 12100 }], terugbetaalDatum });
      const bronVersie = kern.creditnotaVoorbeeld(b).bronVersie;
      const r = await inPoort((motor) => motor.crediteerInBundel({ ...b, akkoord: true, bronVersie }));
      assert.equal(r.ok, true, JSON.stringify(r));
    },
    async ontvang(id, bedragMinor) {
      const r = await inPoort((motor) => motor.afwikkelInBundel(klus(id, { versie: 0, soort: 'ontvangst', bedragMinor, referentie: 'BANK-1', datum: '2026-01-01' })));
      assert.equal(r.ok, true, JSON.stringify(r));
    },
    kassabon: () => kern.boek({ soort: 'verkoop', verkoperCode: 'KIKUNOI', regels: [{ omschrijving: 'Koffie', aantal: 1, stuk: 3 }], methode: 'pin' })
  });
  fs.writeFileSync(pad, JSON.stringify(data));
  srv = await startServer({ env });
}

test('de zaak en het lid lezen dezelfde stand: open, deels open, betaald, geld terug en verrekend', { skip }, async () => {
  const lid = { login: 'koperproef@example.test', password: 'geheim12345', pasApp: 'rtg' };
  await post('/api/auth/register', { name: 'Koper Proef', email: lid.login, phone: '0612345798', password: lid.password, geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
  maakBetaaldRtgTestaccount(dataDir, lid.login);
  const token = async () => (await post('/api/auth/login', lid)).token;
  const codenaam = (await post('/api/state', {}, await token())).state.user.codename;
  const f = {};
  for (const naam of ['open', 'deels', 'betaald', 'terug', 'verrekend']) f[naam] = await maak('Stand ' + naam, { codenaam });
  f.pin = await maak('Stand pin', { codenaam, methode: 'pin' });
  for (const naam of ['betaald', 'terug']) await post('/api/supplier/facturen/betaald', { id: f[naam].id, betaald: true }, manager);
  await inDeOpslag(async (k) => { await k.crediteer(f.terug.id, '2027-02-01'); await k.crediteer(f.verrekend.id); await k.ontvang(f.deels.id, 4000); });
  await inloggen();

  const zinnen = (wie) => ({ open: '· open, te betalen uiterlijk ' + f.open.vervaldatum, deels: '· nog € 81,00 open, te betalen uiterlijk ' + f.deels.vervaldatum,
    betaald: '· betaald', terug: '· ' + wie + ' nog € 121,00 terug, uiterlijk 2027-02-01', verrekend: '· verrekend met een creditnota' });
  const nakijken = async (rij, wie, waar) => {
    for (const [naam, zin] of Object.entries(zinnen(wie))) {
      const tekst = (await rij(f[naam].nummer).innerText()).replace(/\u00a0/g, ' ');
      assert.ok(tekst.includes(zin), waar + ', ' + naam + ': ' + tekst);
      if (!['open', 'deels'].includes(naam)) assert.doesNotMatch(tekst, /te betalen uiterlijk/, waar + ', ' + naam);
    }
    assert.doesNotMatch(await rij(f.pin.nummer).innerText(), /betaald|open/, waar + ': met pin afgerekend zegt verder niets');
  };

  const zaak = await open(manager, 1280);
  // het nummer staat vooraan in de regel; een creditnota noemt hem nergens op dit scherm
  const zaakRij = (nr) => zaak.page.locator('#factWrap .mitem', { hasText: nr });
  await zaakRij(f.terug.nummer).waitFor();
  await nakijken(zaakRij, 'de klant krijgt', 'zaak');
  assert.match(await zaakRij(f.deels.nummer).innerText(), /De betaling hiervan houdt u bij in Werk OS\./);
  for (const naam of ['deels', 'terug', 'verrekend']) assert.equal(await zaakRij(f[naam].nummer).locator('[data-factbetaald]').count(), 0, naam + ' krijgt geen knop die niets doet');
  assert.deepEqual(zaak.fouten, []);
  await zaak.ctx.close();

  const sessie = await token(), ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  await ctx.addInitScript((t) => { localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, sessie);
  const page = await ctx.newPage(), fouten = letOpFouten(page, []);
  /* `load`, de bovenrand en de poort weghalen: zie test/vooruitscherm.e2e.js, dat dezelfde weg naar
     Mijn backoffice loopt en opschrijft waarom. */
  await page.goto(await pasAppAdres(srv.base, sessie), { waitUntil: 'load' });
  await page.waitForSelector('#gate', { state: 'hidden', timeout: 30000 });
  await page.waitForFunction(() => !!window.RTGCommand && !!window.RTGRanden, null, { timeout: 30000 });
  await page.evaluate(() => { const g = document.getElementById('onbGate'); if (g) g.remove(); });
  await page.mouse.move(200, 5); await page.mouse.down();
  await page.mouse.move(200, 40, { steps: 5 }); await page.mouse.move(200, 90, { steps: 5 }); await page.mouse.up();
  await page.waitForSelector('#osCcBo', { timeout: 30000 });
  await page.click('#osCcBo');
  const lidRij = (nr) => page.locator('#boFacturenCard .zak-kaart > div', { hasText: nr });
  await lidRij(f.terug.nummer).waitFor({ timeout: 30000 });
  await nakijken(lidRij, 'u krijgt', 'lid');
  assert.deepEqual(fouten, []);
  await ctx.close();
});

test('inkoop bij een andere zaak: de koper meldt voldaan, beide schermen zeggen dat, en de verkoper boekt af', { skip }, async () => {
  const was = (await post('/api/supplier/roster', { code: 'LAVANDA' })).staff.find((s) => s.role === 'manager');
  const wasserij = (await post('/api/supplier/login', { code: 'LAVANDA', staffId: was.id, pin: '1234' })).token;
  const koop = async () => {
    const { id } = (await post('/api/supplier/handel/bestellen', { leverancierCode: 'LAVANDA', titel: 'Servetten', regels: [{ wat: 'servetten', aantal: 500, eenheid: 'stuk' }], prijs: 150 }, manager)).handel;
    await post('/api/supplier/handel/leveren', { id, bewijs: 'Marta' }, wasserij);
    const { nummer } = (await post('/api/supplier/handel/factureren', { id, bedrag: 150 }, wasserij)).handel.factuur;
    await post('/api/supplier/handel/betalen', { id }, manager);
    return nummer;
  };
  const nummer = await koop(), tweede = await koop();

  const koper = await open(manager, 390, 'Ontvangen facturen');
  const bijKoper = koper.page.locator('#factWrap .mitem', { hasText: nummer });
  await bijKoper.waitFor();
  assert.match(await bijKoper.innerText(), /open, te betalen uiterlijk [\d-]+ · door u als voldaan gemeld op \d{4}-\d{2}-\d{2}, de verkoper boekt hem nog af/);
  assert.equal(await bijKoper.locator('[data-factbetaald]').count(), 0, 'de koper boekt zijn eigen factuur niet af');
  assert.ok(await koper.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'niets steekt buiten beeld');
  assert.deepEqual(koper.fouten, []);
  await koper.ctx.close();

  const verkoper = await open(wasserij, 390);
  const bijVerkoper = verkoper.page.locator('#factWrap .mitem', { hasText: nummer });
  await bijVerkoper.waitFor();
  assert.match(await bijVerkoper.innerText(), /open, te betalen uiterlijk [\d-]+ · de koper meldt voldaan op \d{4}-\d{2}-\d{2}/);
  await bijVerkoper.getByRole('button', { name: 'Betaald', exact: true }).click();
  await bijVerkoper.getByRole('button', { name: 'Betaald', exact: true }).waitFor({ state: 'detached' });
  assert.match(await bijVerkoper.innerText(), / · betaald/);
  assert.doesNotMatch(await bijVerkoper.innerText(), /meldt voldaan/, 'afgeboekt: de melding is niet meer nodig');
  /* Keek de verkoper en is er geen geld, dan zegt hij dat met een klik, ook zonder eerst af te boeken. */
  const geenGeld = verkoper.page.locator('#factWrap .mitem', { hasText: tweede }), knoppen = geenGeld.locator('[data-factbetaald]');
  assert.deepEqual(await knoppen.allInnerTexts(), ['Betaald', 'Toch niet betaald']);
  await geenGeld.getByRole('button', { name: 'Toch niet betaald' }).click();
  await geenGeld.getByRole('button', { name: 'Toch niet betaald' }).waitFor({ state: 'detached' });
  assert.deepEqual(await knoppen.allInnerTexts(), ['Betaald']);
  assert.match(await geenGeld.innerText(), /open, te betalen uiterlijk [\d-]+\n/);
  assert.equal((await post('/api/supplier/facturen/mijn', {}, manager)).gekocht.find((f) => f.nummer === tweede).stand.voldaanGemeld, null, 'ook bij de koper is de melding weg');
  assert.deepEqual(verkoper.fouten, []);
  await verkoper.ctx.close();
});

/* Elke kassabon is een factuur. Na zestig verkopen viel een factuur op rekening van dit scherm, en nergens anders
   kan een zaak hem op betaald zetten; na vijfhonderd stuurde de server hem niet eens meer mee (tot 27 december 2026). */
test('een open factuur blijft bovenaan, hoeveel er sindsdien ook verkocht is, en de rest komt met Toon meer', { skip }, async () => {
  const oud = await maak('Catering van vorige week');
  await inDeOpslag((k) => { for (let i = 0; i < 620; i++) k.kassabon(); });
  await inloggen();
  const { ctx, page, fouten } = await open(manager, 390);
  const rijen = page.locator('#factWrap [data-factkant="uit"] .mitem'), rij = rijen.filter({ hasText: oud.nummer }), meer = page.getByRole('button', { name: /^Toon meer/ });
  await rij.waitFor();
  const st = (await post('/api/supplier/facturen/mijn', {}, manager));
  assert.ok(st.stats.verkocht > 620, 'de server telt ze allemaal');
  assert.match(await page.locator('#factWrap').innerText(), new RegExp('Verstuurde facturen \\(' + st.stats.verkocht + '\\)', 'i'));
  assert.equal(await rijen.count(), 60);
  await rij.getByRole('button', { name: 'Betaald', exact: true }).click();
  await rij.getByRole('button', { name: 'Toch niet betaald' }).click();   // hij zakt niet meteen weg: een vergissing is hier te herstellen
  await rij.getByRole('button', { name: 'Betaald', exact: true }).waitFor();
  assert.equal((await opServer(oud.id)).betaald, false);

  await meer.click();
  assert.equal(await rijen.count(), 120);
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('#factWrap [data-factkant="uit"] [data-factpdf]')].indexOf(document.activeElement)), 60, 'het toetsenbord staat op de eerste die erbij kwam');
  await meer.focus();
  const nieuw = await maak('Net gemaakt');   // elk seintje van de server bouwt de lijst opnieuw op
  await rijen.filter({ hasText: nieuw.nummer }).waitFor();
  assert.equal(await rijen.count(), 120, 'wat was opengeklapt blijft open');
  assert.match(await page.evaluate(() => document.activeElement.textContent), /^Toon meer/, 'en het toetsenbord staat er nog');
  while (await meer.count()) await meer.click();
  assert.equal(await rijen.count(), (await post('/api/supplier/facturen/mijn', {}, manager)).verkocht.length);
  assert.match(await page.locator('#factWrap').innerText(), /Oudere facturen die hier niet staan: \d+\./);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'niets steekt buiten beeld');
  assert.deepEqual(fouten, []);
  await ctx.close();
});
