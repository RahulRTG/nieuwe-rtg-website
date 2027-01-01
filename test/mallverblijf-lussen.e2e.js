/* DE LUSSEN VAN KOPEN, VERBLIJF EN REIS IN EEN ECHTE BROWSER, op 390 px (het kantoor
   op 1280): elke knop wordt bediend en de server wordt daarna nagevraagd.
   Draai los: node --test test/mallverblijf-lussen.e2e.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, letOpFouten, maakBetaaldRtgTestaccount, kantoorAlsPersoon, wachtOpWaarde } = require('./helper');
const pw = laadPlaywright(), skip = geenBrowser(pw);
let srv, browser, lid, boer, office, dataDir;

async function post(pad, body, auth) {
  const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: 'Bearer ' + auth } : {}) }, body: JSON.stringify(body || {}) });
  const uit = await r.json(); assert.equal(r.status, 200, pad + ' ' + JSON.stringify(uit).slice(0, 200)); return uit;
}
const zaakIn = async (code, manager = true) => {
  const wie = (await post('/api/supplier/roster', { code })).staff.find(s => (s.role === 'manager') === manager);
  return (await post('/api/supplier/login', { code, staffId: wie.id, pin: manager ? '1234' : '5678' })).token;
};
test.before(async () => {
  if (skip) return;
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-mallverblijf-'));
  srv = await startServer({ env: { NODE_ENV: 'test', RTG_DEMO: '1', RTG_AI_UIT: '1', SMTP_URL: '', RTG_DATA_DIR: dataDir, OFFICE_CODE: 'KANTOOR-MV-1' } });
  browser = await pw.chromium.launch(browserOpties(pw));
  lid = (await post('/api/auth/register', { name: 'Lus Lid', email: 'lus-lid@example.test', phone: '0612345621', password: 'geheim12345', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' })).token;
  maakBetaaldRtgTestaccount(dataDir, 'lus-lid@example.test');
  boer = await zaakIn('CANFERRER');
  await post('/api/supplier/boerderij/product', { naam: 'Olijfolie', eenheid: 'fles', voorraad: 10, prijs: 12 }, boer);
  office = await kantoorAlsPersoon(srv.base, 'KANTOOR-MV-1');
});
test.after(async () => {
  try { if (browser) await browser.close(); }
  finally { if (srv) await stop(srv.child); if (dataDir) fs.rmSync(dataDir, { recursive: true, force: true }); }
});

async function open(sleutel, token, pad, width, antwoord) {
  const ctx = await browser.newContext({ viewport: { width: width || 390, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  await ctx.addInitScript(([k, t]) => { localStorage.setItem(k, t); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, [sleutel, token]);
  const page = await ctx.newPage(), fouten = letOpFouten(page, []);
  page.on('dialog', d => d.accept(antwoord));
  await page.goto(srv.base + pad, { waitUntil: 'domcontentloaded' });
  // Het wereldkader verschuift de tabbladen. De browserrobot meet eerst en drukt dan: klik pas als het kader staat.
  if (pad.startsWith('/apps/thuis')) await page.waitForSelector('body[data-rtg-desktop-state="ready"]', { timeout: 30000 });
  return { page, klaar: async () => { try { assert.deepEqual(fouten, []); } finally { await ctx.close(); } } };
}
async function zaakscherm(token, weergave, doel, antwoord) {
  const s = await open('rtg_sup_token', token, '/apps/leverancier.html', 390, antwoord);
  await s.page.waitForSelector('#app.active', { timeout: 30000 });
  await s.page.waitForFunction(([v, d]) => {
    const w = document.querySelector('.view[data-view="' + v + '"]'), b = document.querySelector('[data-goto2="' + v + '"],[data-goto="' + v + '"]');
    if (w && w.classList.contains('active') && w.querySelector(d)) return true;
    if (b) b.click(); return false;
  }, [weergave, doel], { timeout: 30000, polling: 700 });
  if (!await s.page.locator(doel).first().isVisible()) await s.page.locator('.card', { has: s.page.locator(doel) }).last().locator('.tt-h').first().click();
  return s;
}
const mijn = async () => (await post('/api/mall/bestellingen', {}, lid)).bestellingen;

test('boerderij: het lid bestelt zonder naam of e-mail, de boer neemt aan, het lid annuleert', { skip }, async () => {
  const m = await open('rtg_member_token', lid, '/apps/mall.html');
  await m.page.getByRole('button', { name: 'Open de volledige Mall' }).click();
  await m.page.locator('.boutiek[data-code="CANFERRER"]').first().click();
  await m.page.locator('.koopf').first().click();
  assert.equal(await m.page.locator('#kfNaam, #kfMail').count(), 0);
  await m.page.fill('#kfAantal', '2'); await m.page.dblclick('#kfBevestig');
  // vooraf betalen (besluit 30 december 2026): eerst het totaal van de server, dan pas betalen
  await m.page.locator('#kfBevestig', { hasText: 'met RTG Pay' }).waitFor();
  assert.equal((await mijn()).length, 0, 'bekijken is nog niet bestellen');
  assert.match(await m.page.locator('#kfUitleg').textContent(), /Totaal €/);
  await m.page.locator('#kfBevestig:enabled').dblclick();
  await m.page.locator('#kfBevestig').waitFor({ state: 'detached' });
  await m.klaar();
  const [b, ...rest] = await mijn(); assert.equal(b.betaald, true); assert.equal(rest.length, 0, 'een dubbele tik is een bestelling');

  const z = await zaakscherm(boer, 'boerderij', '[data-mallorder]');
  await z.page.locator('[data-mallorder="' + b.id + '"] [data-mallstap="aanvaard"]').click();
  await z.page.locator('[data-mallorder="' + b.id + '"] [data-mallstap="klaar"]').waitFor();
  await z.klaar();

  const k = await open('rtg_member_token', lid, '/apps/mijnmall.html');
  await k.page.locator('#bestellingen').getByText('Aangenomen').waitFor();
  await k.page.locator('[data-annuleer="' + b.id + '"]').click();
  await k.page.locator('#bestellingen').getByText('Geannuleerd').waitFor();
  assert.equal(await k.page.locator('[data-annuleer]').count(), 0);
  await k.klaar();
  assert.equal((await mijn())[0].status, 'geannuleerd');
});

test('Mijn Mall: een bestelling waarvan de betaling onzeker bleef, alsnog betalen', { skip }, async () => {
  /* Zo'n rij ontstaat alleen als RTG Pay wegvalt; de lijst is hier dus nagespeeld. Wat de
     server ermee doet staat in test/mall-winkelbetaling.test.js. */
  const ctx = await browser.newContext({ viewport: { width: 390, height: 900 }, serviceWorkers: 'block' });
  await ctx.addInitScript(t => { localStorage.setItem('rtg_member_token', t); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, lid);
  const page = await ctx.newPage(); let open = true, gestuurd = null;
  await page.route('**/api/mall/bestellingen', r => r.fulfill({ json: { ok: true, aantal: 1, loopt: 1, klaar: 0, afgezegd: 0, stuk: [], opmerking: '', bestellingen: [{ id: 'X1', delen: [], soort: 'winkel', soortLabel: 'Bestelling', bron: 'mall', titel: '2× Olie', aanbieder: 'Boer',
    status: open ? 'wacht-op-betaling' : 'nieuw', statusLabel: open ? 'Nog niet betaald' : 'Wacht op de verkoper', stand: 'loopt', betaald: !open, bedrag: 24, kanBetalen: open, kanAnnuleren: true, pagina: '#',
    geldzin: open ? 'Nog niet betaald. Zonder betaling vervalt de bestelling na een uur.' : 'Betaald via RTG Pay.' }] } }));
  await page.route('**/api/mall/bestelling/betaal', r => { gestuurd = r.request().postDataJSON(); open = false; return r.fulfill({ json: { ok: true } }); });
  await page.goto(srv.base + '/apps/mijnmall.html', { waitUntil: 'domcontentloaded' });
  await page.locator('#bestellingen').getByText('vervalt de bestelling na een uur').waitFor();
  await page.locator('[data-betaal="X1"]').click();
  await page.locator('[data-betaal]').waitFor({ state: 'detached' });
  assert.deepEqual(gestuurd, { id: 'X1', totaal: 24 });
  await page.locator('#bestellingen').getByText('· betaald', { exact: false }).waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 391);
  await ctx.close();
});

test('eigen merk: het lid bestelt, het kantoor weigert met reden, het lid leest die', { skip }, async () => {
  const m = await open('rtg_member_token', lid, '/apps/mall.html');
  await m.page.getByRole('button', { name: 'Open de volledige Mall' }).click();
  await m.page.locator('.boutiek[data-kind="eigen"]').first().click();
  await m.page.locator('.koop[data-slug="rtg-pda"]').click();
  await m.page.click('#koopBevestig'); await m.page.locator('#koopUitleg').getByText(/btw/).waitFor();
  await m.page.locator('#koopBevestig:enabled', { hasText: 'met RTG Pay' }).click(); await m.page.locator('#koopBevestig').waitFor({ state: 'detached' });
  await m.klaar();
  const b = (await mijn()).find(x => x.status === 'nieuw');
  const o = await open('rtg_office_token', office, '/apps/backoffice.html', 1280, 'Even niet leverbaar');
  const rij = o.page.locator('[data-mallorder="' + b.id + '"]');
  await rij.waitFor({ state: 'attached', timeout: 20000 });
  if (!await rij.isVisible()) await o.page.locator('.panel', { has: o.page.locator('#mallwerk') }).locator('h2').click();
  await rij.locator('[data-ml="weiger"]').click();
  await rij.waitFor({ state: 'detached' });
  await o.klaar();
  const k = await open('rtg_member_token', lid, '/apps/mijnmall.html');
  await k.page.locator('#bestellingen').getByText('Even niet leverbaar').waitFor();
  await k.klaar();
});

test('mand en retour: besteld staat onder besteld; het lid kiest wat terug gaat en de boer handelt het af', { skip }, async () => {
  const p = (await post('/api/mall/land', { code: 'CANFERRER' }, lid)).producten[0];
  await post('/api/commerce/mand/zet', { koopbaarId: 'oogst:CANFERRER:' + p.id, aantal: 1 }, lid);
  const id = (await post('/api/mall/land-bestel', { code: 'CANFERRER', productId: p.id, aantal: 1, sleutel: 'ret-1', totaal: p.prijs }, lid)).bestelling.id;
  for (const actie of ['aanvaard', 'klaar', 'afrond']) await post('/api/supplier/boerderij/bestelling', { id, actie }, boer);
  const l = await open('rtg_member_token', lid, '/apps/commerce.html');
  const blok = l.page.locator('#mand [data-besteld]');
  await blok.waitFor({ timeout: 30000 });
  assert.equal(await blok.locator('a').getAttribute('href'), '/apps/mijnmall.html#bestellingen');
  assert.equal(await l.page.locator('#mand .ga').count(), 0, 'niets meer te bevestigen');
  await blok.locator('[data-mandweg]').click(); await blok.waitFor({ state: 'detached' });
  const vorm = l.page.locator('#retour-nieuw');
  await vorm.locator('[data-veld="bestelling"]').waitFor();
  await vorm.locator('[data-veld="grond"]').selectOption('defect');
  await vorm.locator('[data-veld="doe"]').dblclick();
  await l.page.locator('#retour .rij').first().waitFor();
  assert.equal(await l.page.locator('#retour .rij').count(), 1, 'een dubbele tik is een aanvraag');
  const z = await open('rtg_sup_token', boer, '/apps/leverancier-commerce.html');
  await z.page.locator('[data-naar="aanvaard"]').click(); await z.page.locator('[data-naar="aanvaard"]').waitFor({ state: 'detached' });
  await l.page.reload(); await l.page.locator('[data-verstuurd]').click(); await l.page.locator('[data-verstuurd]').waitFor({ state: 'detached' });
  const voor = (await post('/api/mall/land', { code: 'CANFERRER' }, lid)).producten[0].voorraad;
  await z.page.reload(); await z.page.locator('[data-naar="beoordeeld"]').click();
  await z.page.getByText('Staat weer in uw voorraad.').waitFor();
  assert.equal((await post('/api/mall/land', { code: 'CANFERRER' }, lid)).producten[0].voorraad, voor + 1);
  await z.page.locator('[data-naar="afgehandeld"]').click();
  await z.page.locator('[data-buitenom]').click(); await z.page.getByText('Terugbetaald buiten RTG Pay om').waitFor();
  await z.klaar();
  await l.page.reload(); await l.page.getByText('Terugbetaald door de verkoper, buiten RTG Pay om.').waitFor();
  await l.klaar();
});

const over = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
test('hotel: de receptie zegt een bevestigd verblijf af en de gast leest waarom', { skip }, async () => {
  const hotel = await zaakIn('HOSHI'), kamer = (await post('/api/supplier/state', {}, hotel)).state.rooms[0];
  const v = (await post('/api/verblijf', { supplierCode: 'HOSHI', roomId: kamer.id, aankomst: over(20), vertrek: over(22), personen: 2 }, lid)).verblijf;
  await post('/api/supplier/verblijf/beslis', { id: v.id, actie: 'bevestig' }, hotel);
  const z = await zaakscherm(hotel, 'rooms', '[data-vb="' + v.id + '"] .js-vbweg', 'Lekkage op de verdieping');
  const knop = z.page.locator('[data-vb="' + v.id + '"] .js-vbweg'), maat = await knop.boundingBox();
  assert.ok(maat && maat.x >= 0 && maat.x + maat.width <= 390, 'de knop past op een telefoon');
  await knop.click(); await z.page.locator('[data-vb="' + v.id + '"]').waitFor({ state: 'detached' }); await z.klaar();
  const g = await open('rtg_member_token', lid, '/apps/hotels.html');
  await g.page.locator('[data-t="mijn"]').click(); await g.page.getByText('Lekkage op de verdieping').waitFor();
  await g.klaar();
});

test('RTG Thuis: de verhuurder annuleert vanaf zijn bord, de gast leest de reden', { skip }, async () => {
  const host = (await post('/api/auth/register', { name: 'Lus Host', email: 'lus-host@example.test', phone: '0612345622', password: 'geheim12345', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' })).token;
  maakBetaaldRtgTestaccount(dataDir, 'lus-host@example.test');
  const { huis } = await post('/api/thuis/huis', { huis: { titel: 'Tuinhuis', plaats: 'Haarlem', type: 'appartement', prijs: 90, maxGasten: 2, instant: true } }, host);
  const b = (await post('/api/thuis/boek', { id: huis.id, van: over(30), tot: over(32), gasten: 1 }, lid)).boeking;
  const h = await open('rtg_member_token', host, '/apps/thuis.html', 390, 'De ketel is stuk');
  await h.page.locator('#tabHost').click();
  await h.page.locator('[data-hostweg="' + b.ref + '"]').click(); await h.page.locator('[data-hostweg="' + b.ref + '"]').waitFor({ state: 'detached' });
  await h.klaar();
  const g = await open('rtg_member_token', lid, '/apps/thuis.html');
  await g.page.locator('#tabReizen').click(); await g.page.getByText('De ketel is stuk').waitFor();
  await g.klaar();
});

test('inkoop: grens zetten, medewerker bestelt, manager keurt goed, levering wordt deels afgekeurd en erkend', { skip }, async () => {
  const gh = await zaakIn('MERCABIZA'), baas = await zaakIn('KIKUNOI'), kok = await zaakIn('KIKUNOI', false);
  const p = (await post('/api/supplier/groothandel/product', { naam: 'Lustomaat', eenheid: 'kist', inkoopPrijs: 10, voorraad: 50 }, gh)).product;
  const alle = async () => (await post('/api/supplier/inkoop/mijn', {}, baas)).bestellingen;
  const b = await zaakscherm(baas, 'inkoop', '#inkGrensZet');
  await b.page.fill('#inkGrens', '50'); await b.page.click('#inkGrensZet');
  await wachtOpWaarde(async () => (await post('/api/supplier/inkoop/mijn', {}, baas)).akkoordVanaf === 5000, { ms: 8000, stap: 100, wat: 'de inkoopgrens' });
  const k = await zaakscherm(kok, 'inkoop', '.js-inkq[data-pid="' + p.id + '"]');
  await k.page.fill('.js-inkq[data-pid="' + p.id + '"]', '6'); await k.page.locator('.js-inkbestel[data-code="MERCABIZA"]').dblclick();
  await k.page.getByText('wacht op akkoord van een manager').first().waitFor();
  const [o, ...rest] = await alle(); assert.equal(rest.length, 0, 'een dubbele tik is een bestelling');
  await b.klaar();
  const m = await zaakscherm(baas, 'inkoop', '[data-inkorder="' + o.ref + '"] [data-ink="ja"]');
  await m.page.locator('[data-ink="ja"]').click(); await m.page.locator('[data-ink="weg"]').waitFor();
  for (const van of ['aangevraagd', 'bevestigd', 'onderweg']) await post('/api/supplier/groothandel/order/status', { ref: o.ref, actie: 'verder', van }, gh);
  await k.klaar(); await m.klaar();
  const l = await zaakscherm(kok, 'inkoop', '[data-ink="keur"]');
  await l.page.locator('[data-ink="keur"]').click(); await l.page.fill('[data-keurregel="0"]', '2'); await l.page.fill('[data-keurreden]', 'Twee kisten rot');
  const maat = await l.page.locator('[data-keurstuur]').boundingBox(); assert.ok(maat.x >= 0 && maat.x + maat.width <= 390);
  await l.page.click('[data-keurstuur]'); await l.page.getByText('Twee kisten rot').waitFor();
  const g = await zaakscherm(gh, 'groothandel', '[data-ghkeur="ja"]');
  await g.page.locator('[data-ghkeur="ja"]').click(); await g.page.locator('[data-ghkeur="ja"]').waitFor({ state: 'detached' });
  await g.klaar(); await l.klaar();
  assert.equal((await alle())[0].keuring.status, 'erkend');
  // en annuleren kan zolang de groothandel niets deed
  await post('/api/supplier/inkoop/bestel', { groothandelCode: 'MERCABIZA', regels: [{ productId: p.id, aantal: 1 }], idem: 'e2e-a' }, kok);
  const a = await zaakscherm(kok, 'inkoop', '[data-ink="weg"]');
  await a.page.locator('[data-ink="weg"]').click(); await a.page.locator('[data-ink="weg"]').waitFor({ state: 'detached' }); await a.klaar();
  assert.equal((await alle())[0].status, 'geannuleerd');
});

test('handel: de koper keurt een levering deels af, de leverancier erkent het op zijn scherm', { skip }, async () => {
  const club = await zaakIn('VORA'), was = await zaakIn('LAVANDA');
  const h = (await post('/api/supplier/handel/bestellen', { leverancierCode: 'LAVANDA', titel: 'Linnen', prijs: 100, regels: [{ wat: 'servetten', aantal: 100, eenheid: 'stuk' }] }, club)).handel;
  await post('/api/supplier/handel/leveren', { id: h.id, bewijs: 'Portier' }, was);
  const k = await open('rtg_sup_token', club, '/apps/handel.html');
  await k.page.fill('[data-in="' + h.id + ':watMis"]', 'Vlekken'); await k.page.fill('[data-in="' + h.id + ':afkeurBedrag"]', '30');
  await k.page.locator('[data-stap="afkeuren"][data-id="' + h.id + '"]').click(); await k.page.getByText('Vlekken').waitFor(); await k.klaar();
  const l = await open('rtg_sup_token', was, '/apps/handel.html');
  await l.page.locator('[data-stap="erkennen"][data-id="' + h.id + '"]').click(); await l.page.getByText('afkeuring erkend').waitFor(); await l.klaar();
  assert.equal((await post('/api/supplier/handel/mijn', {}, was)).alsLeverancier.find(x => x.id === h.id).status, 'geleverd');
});

test('een winkel: het lid komt uit De Salon, kiest een maat, betaalt; de winkel verstuurt en het lid bevestigt', { skip }, async () => {
  const winkel = await zaakIn('MAISON'), antwoorden = ['PostNL', '3S-TOETS'];
  const rt = (await post('/api/supplier/retail', {}, winkel)).retail;
  const add = (await post('/api/supplier/retail/artikel', { action: 'add', artikel: { naam: 'Linnen hemd', sku: 'E2E-1', collectieId: rt.collecties[0].id, categorie: 'Proef', publiekePrijs: 35,
    varianten: [{ kleur: 'ecru', maat: 'M', voorraad: 3 }] } }, winkel)).artikel, art = { id: add.id, price: 35 };
  await post('/api/supplier/mode/bezorg/setup', { post: true, postKosten: 6.95, gratisVanaf: 1000 }, winkel);

  const m = await open('rtg_member_token', lid, '/apps/mall.html?zaak=MAISON&product=' + art.id);
  await m.page.waitForFunction(id => document.activeElement && document.activeElement.matches('.koopa[data-id="' + id + '"]'), art.id);
  await m.page.keyboard.press('Enter');
  await m.page.selectOption('#waWijze', 'post');
  await m.page.click('#waBevestig'); await m.page.getByText('Vul een bezorgadres in.').first().waitFor();
  await m.page.fill('#waAdres', 'Lus Lid\nCarrer de la Mar 10, Ibiza');
  await m.page.click('#waBevestig:enabled');
  await m.page.locator('#waBevestig:enabled', { hasText: 'met RTG Pay' }).waitFor();
  assert.ok(await m.page.evaluate(() => document.documentElement.scrollWidth) <= 391);
  await m.page.locator('#waBevestig').dblclick(); await m.page.locator('#waBevestig').waitFor({ state: 'detached' });
  await m.klaar();
  const rijen = (await mijn()).filter(x => x.levering); assert.equal(rijen.length, 1);
  const b = rijen[0]; assert.equal(b.bedrag, Math.round((art.price + 6.95) * 100) / 100);

  const s = await zaakscherm(winkel, 'retail', '[data-mbpost="' + b.id + '"]');
  s.page.removeAllListeners('dialog'); s.page.on('dialog', d => d.accept(antwoorden.shift()));
  await s.page.locator('[data-mbpost="' + b.id + '"]').click();
  await s.page.getByText('3S-TOETS').waitFor();
  await s.klaar();

  const k = await open('rtg_member_token', lid, '/apps/mijnmall.html');
  await k.page.getByText('volgcode 3S-TOETS').waitFor();
  await k.page.locator('[data-levering="' + b.id + '"][data-doe="goed"]').click();
  await k.page.getByText('Past het niet?').waitFor();
  await k.klaar();
  assert.equal((await mijn()).find(x => x.id === b.id).status, 'afgeleverd');

  const r = await open('rtg_member_token', lid, '/apps/commerce.html');
  await r.page.locator('#retour-nieuw [data-veld="bestelling"]').waitFor();
  await r.page.getByText('krijg je ook de bezorgkosten terug').waitFor();
  const k0 = (await post('/api/commerce/retour/bestellingen', {}, lid)).bestellingen.find(x => x.orderRef === b.id);
  const { id } = (await post('/api/commerce/retour/vraag', { orderRef: b.id, koopbaarId: k0.koopbaarId, vsku: k0.vsku, grond: 'bedenktijd' }, lid)).retour;
  await post('/api/supplier/retour/zet', { id, naar: 'aanvaard' }, winkel); await post('/api/commerce/retour/verstuurd', { id }, lid);
  await post('/api/supplier/retour/zet', { id, naar: 'beoordeeld', staat: 'ongebruikt' }, winkel); await post('/api/supplier/retour/zet', { id, naar: 'afgehandeld', uitkomst: 'geld-terug' }, winkel);
  const { besluit } = (await post('/api/supplier/retour/uitvoeren', { id }, winkel)).retour;
  assert.deepEqual([besluit.centen, besluit.bezorgCenten, besluit.uitgevoerd, !!besluit.creditnota], [Math.round(b.bedrag * 100), 695, true, true], JSON.stringify(besluit));
  await r.page.reload(); await r.page.getByText('met € 6,95 bezorgkosten').waitFor();
  await r.klaar();
});
