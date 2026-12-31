/* GELDHERSTEL OP HET SCHERM: Design System, Edge en Rahul in een echte browser.

   Een medewerker met alleen een kantoorsessie betaalt een factuur terug met een
   echte (virtuele) passkey; boven de grens wacht een tweede mens. Daarnaast: de
   reis, de servicekosten, de mislukte bankbetaling en de terugstortstand, Rahul
   vanuit de Edge, en de gedeelde code die de weg hoort.
   Draai los: node --test test/kantoor-geld.e2e.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, letOpFouten, edgeRahul, kantoorAlsPersoon } = require('./helper');
const { alleenDs, geenOverloop, beeld, edgeActies } = require('./lib/ds-toets');
const historischAccount = require('./lib/historisch-account');
const { rtgLoonfactuur } = require('./lib/rtgfactuur-fixture');
const pw = laadPlaywright(), skip = geenBrowser(pw);
const ENC = 'test-encryptiesleutel-1234567890', PAD = '/apps/kantoor-geld.html';
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-kantoorgeld-'));
let srv, browser, page, fouten = [], lid, mens, eig;
const api = (pad, body, token) => fetch(srv.base + '/api/' + pad, { method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
  body: JSON.stringify(body || {}) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));

async function plek(opslag, breed) {
  const ctx = await browser.newContext({ viewport: { width: breed || 390, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce', locale: 'nl-NL' });
  await ctx.addInitScript(o => { for (const k in o) localStorage.setItem(k, o[k]); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, opslag);
  const p = await ctx.newPage(); letOpFouten(p, fouten); p.setDefaultTimeout(20000);
  return p;
}
const klaar = (id, tekst) => page.locator('#' + id, { hasText: tekst }).waitFor();

test.before(async () => {
  if (skip) return;
  const inv = (m, bedrag, wat) => ({ id: 'RTG-2026-' + m + '-SCHERM', desc: wat, maand: '2026-' + m, netto: 0, bijdrage: bedrag, btw: 0,
    status: 'paid', deelbetaald: Math.round(bedrag * 100), date: '1 ' + m + ' 2026' });
  historischAccount(TMP, { name: 'Scherm Lid', email: 'scherm@x.nl', phone: '0655544333', tier: 'rtg',
    memberState: { geboren: '1985-04-04', geslacht: 'm', invoices: [inv('09', 78.65, 'Maandbijdrage'), inv('10', 1210, 'Jaarbijdrage')] } }, { encKey: ENC });
  srv = await startServer({ env: { SMTP_URL: '', RTG_AI_UIT: '1', RTG_DATA_DIR: TMP, OFFICE_CODE: 'KG-1', RTG_ENC_KEY: ENC } });
  srv.base = srv.base.replace('127.0.0.1', 'localhost');
  const l = await api('auth/login', { login: 'scherm@x.nl', password: 'geheim123', pasApp: 'rtg' });
  lid = { token: l.body.token, codenaam: l.body.state.user.codename };
  eig = (await api('auth/login', { login: 'roellie.i@gmail.com', password: 'Imran', pasApp: 'business' })).body.token;
  mens = await kantoorAlsPersoon(srv.base);
  browser = await pw.chromium.launch(browserOpties(pw));
});
test.after(async () => { if (browser) await browser.close(); stop(srv && srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('de gedeelde code ziet de weg naar inloggen, en geen formulier', { skip }, async () => {
  const code = (await api('office/login', { code: 'KG-1' })).body.token;
  const p = await plek({ rtg_office_token: code });
  await p.goto(srv.base + PAD, { waitUntil: 'domcontentloaded' });
  await p.locator('#poort').waitFor();
  assert.equal(await p.locator('#werk').isVisible(), false);
  assert.match(await p.locator('#poortTekst').textContent(), /eigen RTG-account/);
  await p.context().close();
});

test('een RTG-factuur aan een zaak wordt afgeboekt, en een vergissing gaat terug', { skip }, async () => {
  const goed = async (pad, body, tok) => { const r = await api(pad.replace('/api/', ''), body, tok); assert.equal(r.status, 200, pad + ' ' + JSON.stringify(r.body).slice(0, 200)); return r.body; };
  const h = await rtgLoonfactuur(srv.base, goed, mens), p = await plek({ rtg_office_token: mens });
  const betaald = async () => (await goed('/api/supplier/facturen/mijn', {}, h.zaak)).gekocht.find(f => f.id === h.factuur.id).betaald;
  const uit = tekst => p.locator('#rtgUit', { hasText: tekst }).waitFor();
  await p.goto(srv.base + PAD, { waitUntil: 'domcontentloaded' });
  await p.locator('#rtgForm').waitFor();
  await p.selectOption('#rtgForm [name=factuurId]', h.factuur.id);
  assert.match(await p.locator('#rtgGevolg').textContent(), /6,05 staat open/, 'het bedrag staat er voor de knop');
  await p.fill('#rtgForm [name=datum]', '2026-01-05');
  await p.fill('#rtgForm [name=kenmerk]', 'AFS-1');
  await p.fill('#rtgForm [name=reden]', 'Staat op het afschrift');
  if (process.env.FOTO_MAP) await p.locator('#rtgfactuur').screenshot({ path: path.join(process.env.FOTO_MAP, 'rtgfactuur.png') });
  assert.equal(await betaald(), false);
  await p.click('#rtgKnop');
  await uit('is afgeboekt als voldaan');
  assert.equal(await betaald(), true);
  // de vergissing: dezelfde factuur, nu alleen met een reden
  await p.selectOption('#rtgForm [name=factuurId]', h.factuur.id);
  assert.match(await p.locator('#rtgGevolg').textContent(), /Afgeboekt door .*kenmerk AFS-1/);
  assert.equal(await p.locator('#rtgBetaling').isVisible(), false);
  await p.fill('#rtgForm [name=reden]', 'Verkeerde zaak');
  if (process.env.FOTO_MAP) await p.locator('#rtgfactuur').screenshot({ path: path.join(process.env.FOTO_MAP, 'rtgfactuur-terug.png') });
  await p.click('#rtgKnop');
  await uit('staat weer open');
  assert.equal(await betaald(), false);
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'geen zijwaarts schuiven');
  await p.context().close();
});

test('het scherm staat op het Design System en is aan de Edge verklaard', { skip }, async () => {
  page = await plek({ rtg_member_token: eig });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal',
    hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  await page.goto(srv.base + '/apps/passkeys.html', { waitUntil: 'domcontentloaded' });
  await page.locator('#bNaam').fill('Virtuele vinger'); await page.locator('#bMaak').click();
  await page.locator('#rtgHbWw').fill('Imran');
  await page.getByRole('button', { name: 'Bevestig', exact: true }).click();
  await page.locator('#sleutels', { hasText: 'Virtuele vinger' }).waitFor();
  // vanaf hier alleen de kantoorsessie: Rahul mag niet op een ledensessie leunen
  await page.context().addInitScript(k => { localStorage.removeItem('rtg_member_token'); localStorage.setItem('rtg_office_token', k); }, mens);
  await page.goto(srv.base + PAD, { waitUntil: 'domcontentloaded' });
  await page.locator('#werk').waitFor();
  await page.waitForSelector('.ds-edge__balk', { state: 'attached' });
  await alleenDs(page);
  for (const breed of [390, 820, 1440]) {
    await page.setViewportSize({ width: breed, height: 900 });
    await geenOverloop(page); await beeld(page, 'kantoor-geld-' + breed);
    const klein = await page.locator('#werk :is(button,.ds-invoer,.ds-vink)').evaluateAll(x => x.filter(e => e.getClientRects().length)
      .map(e => [e.textContent.trim().slice(0, 30), e.getBoundingClientRect().height]).filter(r => r[1] < 44));
    assert.deepEqual(klein, [], 'elk doel is 44 hoog');
  }
  await page.setViewportSize({ width: 390, height: 900 });
  await page.locator('#reis').scrollIntoViewIfNeeded();
  const delen = await page.locator('[data-ds-edge-context]').evaluateAll(x => x.map(e => [e.id, e.querySelectorAll('[data-hoofdactie]').length]));
  assert.deepEqual(delen, [['factuur', 1], ['rtgfactuur', 1], ['reis', 1], ['servicekosten', 1], ['mislukking', 1], ['terugstorting', 1]]);
  assert.match(await edgeActies(page), /Teruggave klaarzetten|Factuur|Mislukking/);
});

test('een factuur terugbetalen met de vingerafdruk; boven de grens wacht een collega', { skip }, async () => {
  const saldo = async () => (await api('pay/overzicht', {}, lid.token)).body.saldo;
  const voor = await saldo();
  await page.locator('#zoekForm [name=codenaam]').fill('BESTAAT-NIET'); await page.locator('#zoekForm button').click();
  await klaar('factuurUit', 'Geen lid met deze codenaam');
  await page.locator('#zoekForm [name=codenaam]').fill(lid.codenaam); await page.locator('#zoekForm button').click();
  await page.locator('#factuurForm').waitFor();
  assert.match(await page.locator('#factuurGevolg').textContent(), /78,65 gaat terug/);
  const knop = page.locator('#factuurForm button');
  await page.locator('#factuurForm [name=reden]').fill('De maand is niet geleverd'); await knop.click();
  await klaar('factuurUit', '78,65 is terugbetaald');
  assert.equal(await saldo(), voor + 7865);
  assert.equal(await page.locator('#factuurForm [name=invoiceId]').inputValue(), 'RTG-2026-10-SCHERM', 'de volgende factuur staat klaar');
  assert.match(await page.locator('#factuurGevolg').textContent(), /tekent ook een collega/);
  await page.locator('#factuurForm [name=reden]').fill('Twee keer gefactureerd'); await knop.click();
  await klaar('factuurUit', 'Een collega tekent');
  assert.equal(await saldo(), voor + 7865, 'er bewoog nog niets');
  await page.locator('#factuurForm [name=reden]').fill('Nog eens'); await knop.click();
  await klaar('factuurUit', 'wacht al een aanvraag');
});

test('de vier andere handelingen zeggen hun uitslag', { skip }, async () => {
  await page.locator('#reisForm [name=ref]').fill('RB-BESTAATNIET'); await page.locator('#reisForm [name=reden]').fill('Afgezegd'); await page.locator('#reisForm button').click();
  await klaar('reisUit', 'niet gevonden');
  await page.locator('#kostenForm [name=akkoord]').check(); await page.locator('#kostenForm button').click();
  await klaar('kostenUit', 'niets te innen');
  for (const [sleutel, zin] of [['clr-1', 'De teller staat op 1 van 3'], ['clr-1', 'al gemeld']]) {
    await page.locator('#misForm [name=sleutel]').fill(sleutel); await page.locator('#misForm [name=reden]').fill('Tijdslimiet'); await page.locator('#misForm button').click();
    await klaar('misUit', zin);
  }
  const was = await page.locator('#stortStand').textContent();
  await page.locator('#stortForm [name=akkoord]').check(); await page.locator('#stortKnop').click();
  /* Er staat saldo van leden: het bedrag komt eerst in beeld, en er verandert niets. */
  await klaar('stortUit', 'niet meer terugvragen');
  assert.equal(await page.locator('#stortStand').textContent(), was);
  assert.match(await page.locator('#stortVraag').textContent(), /weet dat leden hun .*78,65/);
  assert.equal(await page.locator('#stortForm [name=akkoord]').isChecked(), false, 'opnieuw tekenen');
  await page.locator('#stortForm [name=akkoord]').check(); await page.locator('#stortKnop').click();
  await klaar('stortUit', 'Saldo blijft binnen RTG');
  assert.notEqual(await page.locator('#stortStand').textContent(), was, 'de stand op het scherm is die van de server');
});

test('oude terugbetalingen zonder creditnota staan geteld, zonder knop', { skip }, async () => {
  await klaar('creditStand', 'Er zijn geen oude terugbetalingen zonder creditnota.');
  assert.equal(await page.locator('#creditnotas button').count(), 0);
});

test('Rahul antwoordt vanuit de Edge, met alleen een kantoorsessie', { skip }, async () => {
  await edgeRahul(page);
  const veld = page.locator('.rtg-rahul-page form input');
  const balk = page.getByRole('textbox', { name: 'Vraag Rahul', exact: true });
  await balk.fill('Wat vraagt nu aandacht?'); await balk.press('Enter');
  const log = page.locator('.rtg-command-log');
  await log.getByText(/1 aanvraag wacht op een tweede handtekening/).waitFor();
  assert.match(await log.textContent(), /doet u zelf/);
  await veld.fill('Hoe boek ik een reis terug?'); await veld.press('Enter');
  const plekknop = page.locator('.rtg-rahul-plek'); await plekknop.waitFor();
  await beeld(page, 'kantoor-geld-rahul');
  assert.equal(await page.locator('.rtg-rahul-page [data-approve]').isVisible(), false, 'er is niets goed te keuren');
  assert.match(await plekknop.textContent(), /^Breng me naar Reis terugboeken/);
  await plekknop.click();
  assert.equal(await page.locator('.rtg-rahul-page').isVisible(), false);
  const waar = () => page.evaluate(() => location.hash + ' ' + (document.activeElement.name || document.activeElement.textContent));
  await page.waitForFunction(() => document.activeElement && document.activeElement.name === 'ref');
  assert.equal(await waar(), '#reis ref', 'het eerste lege veld van de actie staat klaar');
});

test('"Breng me naar" gaat meteen, ook vanaf een ander scherm, en drukt nergens op', { skip }, async () => {
  const geschreven = []; page.on('request', r => { if (r.method() === 'POST') geschreven.push(new URL(r.url()).pathname); });
  await page.goto(srv.base + '/apps/kantoren.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.RTGRahulBrengen && window.RTGMetgezel && window.RTGMetgezel.rahul && window.RTGRahulSession && window.RTGRahulApproval && window.RTGRahulTabHelpers);
  await page.evaluate(() => { window.RTGMetgezel.rahul('Breng me naar mislukte bankbetaling melden'); });
  await page.waitForURL('**' + PAD + '#mislukking');
  await page.waitForFunction(() => document.activeElement && document.activeElement.name === 'sleutel');
  assert.deepEqual(geschreven.filter(p => /mislukking$/.test(p)), [], 'Rahul meldt niets; dat doet de mens');
});

test('de weg erheen staat op Kantoren en in de Backoffice, en Rahul antwoordt daar ook', { skip }, async () => {
  // hier staat ook een ledensessie in de browser: op kantoor is de medewerker de vrager
  page = await plek({ rtg_member_token: eig, rtg_office_token: mens }, 1280);
  for (const van of ['/apps/kantoren.html', '/apps/backoffice.html']) {
    await page.goto(srv.base + van, { waitUntil: 'domcontentloaded' });
    await page.locator('a[href="' + PAD + '"]').first().waitFor({ state: 'attached' });
    assert.equal(await page.evaluate(() => document.body.getAttribute('data-rahul-wereld')), 'kantoor');
  }
  const p = page.waitForResponse(r => r.url().endsWith('/api/office/rahul'));
  await page.waitForFunction(() => window.RTGMetgezel && window.RTGMetgezel.rahul && window.RTGRahulSession && window.RTGRahulApproval && window.RTGRahulTabHelpers);
  await page.evaluate(() => { window.RTGMetgezel.rahul('Waar int ik de servicekosten?'); });
  assert.equal((await p).status(), 200);
  assert.deepEqual(fouten, [], 'geen scriptfouten');
});
