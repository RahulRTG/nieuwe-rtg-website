/* ============================================================================
   DE LEDENPRIJSGARANTIE, van melding tot saldo.

   test/prijsmelding.test.js toetst de standen en test/prijsbon.test.js de bon;
   dit bestand toetst dat de belofte uit de voorwaarden door de echte routes en
   de echte schermen loopt: het lid meldt, de zaak erkent en haar prijs gaat
   omlaag, het kantoor zet recht, en de schermen zeggen of het geld er staat.

   De melding stond op de sessiesleutel en niet op de codenaam, dus de ronde
   boekte naar een rekening die van niemand is.

   Draai los: node --test test/prijsgarantie.e2e.js
   ========================================================================== */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { startServer, stop, letOpFouten, laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const pw = laadPlaywright();
let srv, base, sup, kantoor, browser, n = 0;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-pg-'));
const post = (p, b, t) => fetch(base + p, { method: 'POST',
  headers: Object.assign({ 'Content-Type': 'application/json' }, t ? { Authorization: 'Bearer ' + t } : {}),
  body: JSON.stringify(b || {}) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const kaart = async () => (await post('/api/supplier/state', {}, sup)).body.state.menu;
const lid = async () => {
  const nr = String(Date.now()).slice(-6) + (n++);
  const r = await post('/api/auth/register', { name: 'Lid Proef', email: 'pg' + nr + '@voorbeeld.nl', phone: '06' + nr.padStart(8, '1'),
    password: 'geheim12345', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
  assert.ok(r.body.token, JSON.stringify(r.body));
  return r.body.token;
};
/* Een bestelling van een gerecht zonder alcohol, betaald als `betaal` aan staat. */
const bestel = async (token, itemId, qty, betaal) => {
  const o = (await post('/api/order', { supplierCode: 'KIKUNOI', items: [{ id: itemId, qty }], allergieAkkoord: true }, token)).body.order;
  assert.ok(o, 'de bestelling staat');
  if (betaal) { const p = await post('/api/order/pay', { ref: o.ref }, token); assert.equal(p.status, 200, JSON.stringify(p.body)); }
  return o;
};
const gerechten = async () => (await kaart()).filter(m => m.station !== 'bar' && !m.uitverkocht && m.price > 5);

test.before(async () => {
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP, OFFICE_CODE: 'PRIJS-KEURING-1' } }); base = srv.base;
  sup = (await post('/api/supplier/login', { username: 'rahul', password: 'Imran' })).body.token;
  kantoor = (await post('/api/office/login', { code: 'PRIJS-KEURING-1' })).body.token;
  assert.ok(sup && kantoor, 'zaak en kantoor zijn ingelogd');
  if (!geenBrowser(pw)) browser = await pw.chromium.launch(browserOpties(pw));
});
test.after(async () => {
  if (browser) await browser.close();
  stop(srv && srv.child);
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
});

test('wat er betaald is komt van de eigen, betaalde bon', async () => {
  const a = await lid(), b = await lid(), g = (await gerechten())[0];
  const open = await bestel(a, g.id, 1, false), bon = await bestel(a, g.id, 2, true);
  const meld = (body, t) => post('/api/member/prijsgarantie/meld', body, t);

  assert.equal((await meld({ supplierCode: 'KIKUNOI', betaald: 9000, gezien: 1 }, a)).status, 404, 'zonder bon geen melding');
  assert.equal((await meld({ ref: bon.ref, itemId: g.id, gezien: 1 }, b)).status, 404, 'de bon van een ander');
  assert.equal((await meld({ ref: open.ref, itemId: g.id, gezien: 1 }, a)).status, 409, 'nog niet betaald');
  assert.equal((await meld({ ref: bon.ref, itemId: g.id, gezien: 0 }, a)).status, 400, 'geen prijs');
  assert.equal((await meld({ ref: bon.ref, itemId: g.id, gezien: g.price }, a)).status, 400, 'geen verschil');

  const r = await meld({ ref: bon.ref, itemId: g.id, gezien: g.price - 1, betaald: 9000 }, a);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.melding.verschil, 2, 'een euro per stuk, twee stuks; het opgegeven bedrag telt niet');
  assert.ok(!/user-\d/.test(JSON.stringify(r.body)), 'de sleutel van het lid gaat niet naar buiten');
  assert.equal((await meld({ ref: bon.ref, itemId: g.id, gezien: 1 }, a)).status, 409, 'een product op een bon telt een keer');

  assert.equal((await post('/api/member/prijsgarantie', {}, b)).body.meldingen.length, 0, 'een ander lid ziet hem niet');
  const bijZaak = (await post('/api/supplier/prijsgarantie', {}, sup)).body.meldingen;
  assert.ok(bijZaak.length && !/user-\d/.test(JSON.stringify(bijZaak)), 'de zaak ziet de codenaam en geen sleutel');
  const id = r.body.melding.id;
  assert.equal((await post('/api/office/prijsgarantie/rechtzetten', { id }, kantoor)).status, 409, 'eerst moet iemand erkennen');

  // de zaak betwist, het kantoor geeft het lid gelijk; de prijs blijft dan van de zaak
  assert.equal((await post('/api/supplier/prijsgarantie/betwist', { id }, sup)).status, 400, 'zonder reden');
  for (const status of [200, 409]) assert.equal((await post('/api/supplier/prijsgarantie/betwist', { id, reden: 'Onze prijs is gelijk.' }, sup)).status, status);
  assert.equal((await post('/api/office/prijsgarantie/erken', { id }, a)).status, 401, 'een lid is geen kantoor');
  for (const status of [200, 409]) assert.equal((await post('/api/office/prijsgarantie/erken', { id }, kantoor)).status, status);
  assert.equal((await kaart()).find(m => m.id === g.id).price, g.price, 'het kantoor zet geen prijs van een zaak');

  // teruggestort: dan is er geen verschil meer
  assert.equal((await post('/api/supplier/refund', { ref: bon.ref }, sup)).status, 200);
  assert.equal((await post('/api/office/prijsgarantie/rechtzetten', { id }, kantoor)).status, 409, 'al teruggestort');

  // de andere drie stappen: een keer raak, en een herhaling verandert niets
  const twee = async (pad, body, t) => { for (const status of [200, 409]) assert.equal((await post(pad, body, t)).status, status, pad + ' ' + status); };
  const nieuw = async () => { const o = await bestel(a, g.id, 1, true); const m = await meld({ ref: o.ref, itemId: g.id, gezien: g.price - 1 }, a); return m.body.melding.id; };
  const af = await nieuw();
  assert.equal((await post('/api/office/prijsgarantie/afwijzen', { id: af }, kantoor)).status, 400, 'het lid krijgt een reden');
  await twee('/api/office/prijsgarantie/afwijzen', { id: af, reden: 'Die prijs gold op een andere dag.' }, kantoor);
  const goed = await nieuw();
  await twee('/api/supplier/prijsgarantie/erken', { id: goed }, sup);
  assert.equal((await kaart()).find(m => m.id === g.id).price, g.price - 1);
  await twee('/api/office/prijsgarantie/rechtzetten', { id: goed }, kantoor);
});

test('annuleren na een betaald verschil geeft de rest terug, en het lid komt op nul uit', async () => {
  const a = await lid(), g = (await gerechten())[0];
  const saldo = async () => (await post('/api/pay/overzicht', {}, a)).body.saldo;
  const bon = await bestel(a, g.id, 1, true), naBetalen = await saldo();
  // eerst de creditnota's van eerdere terugstortingen, anders dalen die hieronder mee
  assert.equal((await post('/api/office/commercie/ronde', {}, kantoor)).status, 200);
  const m = (await post('/api/member/prijsgarantie/meld', { ref: bon.ref, itemId: g.id, gezien: g.price - 1 }, a)).body.melding;
  assert.equal((await post('/api/supplier/prijsgarantie/erken', { id: m.id }, sup)).status, 200);
  assert.equal((await post('/api/office/prijsgarantie/rechtzetten', { id: m.id }, kantoor)).status, 200);
  const boeken = async () => {
    const f = (await post('/api/supplier/finance', {}, sup)).body;
    const b = (await post('/api/supplier/btw/verklaar', { periode: f.maand }, sup)).body;
    return { omzet: Math.round(f.btw.reduce((t, r) => t + r.omzet, 0) * 100), overzicht: Math.round(f.btwTotaal * 100), aangifte: b.verschuldigdCenten };
  };
  const open = (await post('/api/supplier/prijsgarantie', {}, sup)).body.meldingen.filter(x => x.status === 'RECHTGEZET' && !x.verrekend)
    .reduce((t, x) => t + Math.round(x.rechtgezet * 100), 0);
  const voor = await boeken();
  assert.equal((await post('/api/office/commercie/ronde', {}, kantoor)).status, 200);
  assert.equal(await saldo() - naBetalen, 100, 'het verschil staat er');
  const na = await boeken();
  assert.equal(voor.omzet - na.omzet, open, 'de omzet van de zaak daalt met wat zij betaalde');
  assert.ok(voor.aangifte > na.aangifte, 'en de btw-aangifte daalt mee, via de creditnota');
  assert.ok(Math.abs((voor.overzicht - na.overzicht) - (voor.aangifte - na.aangifte)) <= 1, 'evenveel als het maandoverzicht');
  const r = await post('/api/annuleer', { soort: 'order', ref: bon.ref }, a);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(await saldo() - naBetalen, Math.round(bon.total * 100), 'samen precies wat er is betaald');
  assert.equal(r.body.terugbetaald, Math.round(bon.total * 100 - 100) / 100);
  /* ook de rest gaat van de factuur af, en een tweede ronde doet niets meer */
  let eind;
  for (let i = 0; i < 2; i++) {
    const c = (await post('/api/office/commercie/ronde', {}, kantoor)).body.uitslag.verkoopcredit;
    assert.deepEqual([c.mislukt, i ? c.creditnotas : c.creditnotas > 0], [0, i ? 0 : true], JSON.stringify(c));
    eind = await boeken();
    assert.ok(Math.abs(eind.overzicht - eind.aangifte) <= 3, 'overzicht ' + eind.overzicht + ', aangifte ' + eind.aangifte);
  }
  assert.ok(eind.aangifte < na.aangifte);
});

test('door de schermen: melden, erkennen, rechtzetten, en de zaak betaalt het lid',
  { skip: geenBrowser(pw) }, async () => {
  const a = await lid(), g = (await gerechten())[1];
  const bon = await bestel(a, g.id, 1, true);
  const gezien = g.price - 2, fouten = [];
  const open = async (pad, opslag, breed) => {
    const ctx = await browser.newContext({ viewport: { width: breed || 420, height: 900 } });
    await ctx.addInitScript((o) => { for (const [k, v] of Object.entries(o)) localStorage.setItem(k, v); },
      { rtg_cookieinfo_v1: '1', rtg_lang: 'nl', ...opslag });
    /* zoals de andere schermtoetsen: het welkomstgesprek is hier niet het onderwerp */
    await ctx.route('**/api/onboarding/status', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ klaar: true }) }));
    const page = await ctx.newPage();
    letOpFouten(page, fouten);
    await page.goto(base + pad, { waitUntil: 'domcontentloaded' });
    return page;
  };
  const beeld = async (page, naam, sel) => { if (process.env.PG_BEELD) { await page.locator(sel).first().scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(process.env.PG_BEELD, naam + '.png') }); } };
  const saldo = async () => { const w = (await post('/api/pay/overzicht', {}, a)).body; assert.ok(Number.isFinite(w.saldo), JSON.stringify(w).slice(0, 200)); return w.saldo; };

  const app = await open('/apps/app.html', { rtg_member_token: a });
  await app.waitForFunction(() => typeof window.openTab === 'function' || document.querySelector('[data-tab]'), null, { timeout: 20000 });
  await app.evaluate(() => { const t = document.querySelector('[data-tab="terplaatse"],[data-goto="terplaatse"]'); if (t) t.click(); });
  const kaartje = app.locator('.myorder[data-ref="' + bon.ref + '"]');
  await kaartje.locator('.js-pgmeld').click({ timeout: 15000 });
  await kaartje.locator('[name=gezien]').fill(String(gezien).replace('.', ','));
  await kaartje.locator('[name=bewijs]').fill('Op het bord aan de deur, vanavond');
  await beeld(app, 'lid-formulier', '.js-pgform');
  await kaartje.locator('[type=submit]').click();
  await app.waitForSelector('#prijsMeldingen [data-pm]', { timeout: 15000 });
  assert.match(await app.locator('#prijsMeldingen').innerText(), /De zaak kijkt ernaar/);
  assert.equal(await kaartje.locator('.js-pgmeld').count(), 0, 'alles op deze bon is gemeld');
  await beeld(app, 'lid-melding', '#prijsMeldingen');

  const zaak = await open('/apps/leverancier.html', { rtg_sup_token: sup });
  const zk = zaak.locator('#prijsMeldingen [data-pm]', { hasText: g.name }).first();
  await zk.waitFor({ state: 'attached', timeout: 20000 });
  if (!await zk.isVisible()) await zaak.evaluate(() => document.querySelector('.tabbar [data-tab="home"]').click());
  assert.match(await zk.innerText(), /Op het bord aan de deur/);
  await beeld(zaak, 'zaak', '#prijsMeldingen');
  await zk.locator('.js-pgja').click();
  await zaak.waitForFunction(() => /RTG kijkt het na en daarna betaalt u/.test(document.querySelector('#prijsMeldingen').textContent), null, { timeout: 15000 });
  const nu = (await kaart()).find(m => m.id === g.id);
  assert.deepEqual([nu.price, nu.publiekePrijs], [gezien, gezien], 'de prijs op de kaart is meegegaan');

  const bo = await open('/apps/backoffice.html', { rtg_office_token: kantoor }, 1280);
  const rij = bo.locator('#prijsgarantie .vrow', { hasText: g.name }).first();
  await rij.waitFor({ state: 'attached', timeout: 20000 });
  /* panelen staan standaard dicht (shared/focus.js); de kop opent hem en draagt de teller */
  if (!await rij.isVisible()) await bo.locator('.panel', { has: bo.locator('#prijsgarantie') }).locator('h2').click();
  await rij.waitFor({ timeout: 5000 });
  await beeld(bo, 'kantoor', '#prijsgarantie');
  await rij.locator('[data-pg="rechtzetten"]').click();
  await rij.locator('[data-pg]').waitFor({ state: 'detached', timeout: 15000 });

  /* De zaak betaalt. Zonder saldo wacht het lid, en zeggen de schermen dat ook. */
  const pot = async () => (await post('/api/supplier/pay/overzicht', {}, sup)).body.saldo;
  const ronde = async () => assert.equal((await post('/api/office/commercie/ronde', {}, kantoor)).status, 200);
  const mijn = async () => (await post('/api/member/prijsgarantie', {}, a)).body.meldingen[0];
  const ziet = async (page, sel, tekst) => {
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector(sel, { state: 'attached', timeout: 20000 });
    assert.match(await page.locator(sel).first().textContent(), tekst);
  };
  const voor = await saldo();
  assert.equal((await post('/api/supplier/pay/rekening', { iban: 'NL91 ABNA 0417 1643 00', naam: 'Kikunoi' }, sup)).status, 200);
  assert.equal((await post('/api/supplier/pay/uitbetaal', { idem: 'pg-uit' }, sup)).status, 200);
  assert.equal(await pot(), 0, 'de zaak heeft haar saldo net laten uitbetalen');
  await ronde();
  assert.deepEqual([(await mijn()).status, (await mijn()).verrekend, await saldo()], ['RECHTGEZET', false, voor]);
  await ziet(app, '#prijsMeldingen [data-pm]', /zodra de zaak het heeft betaald/);
  await ziet(zaak, '#prijsMeldingen [data-pm="' + (await mijn()).id + '"]', /zodra dat toereikend is/);
  await bo.reload({ waitUntil: 'domcontentloaded' });
  await rij.waitFor({ state: 'attached', timeout: 20000 });
  assert.match(await rij.textContent(), /nog niet betaald door de zaak: Onvoldoende saldo/);

  // een andere bestelling vult het saldo van de zaak; bij de volgende ronde gaat het verschil naar het lid
  await bestel(await lid(), g.id, 1, true);
  const wacht = (await post('/api/supplier/prijsgarantie', {}, sup)).body.meldingen.filter(m => m.status === 'RECHTGEZET' && !m.verrekend);
  const potVoor = await pot();
  await ronde(); await ronde();   // twee keer: er wordt een keer betaald
  assert.equal((await saldo()) - voor, 200, 'het lid heeft het verschil');
  assert.equal(potVoor - await pot(), wacht.reduce((t, m) => t + Math.round(m.rechtgezet * 100), 0), 'en de zaak betaalde het');
  await ziet(app, '#prijsMeldingen [data-pm]', /Rechtgezet op uw RTG Pay-saldo/);
  await ziet(zaak, '#prijsMeldingen [data-pm="' + (await mijn()).id + '"]', /Betaald van uw RTG Pay-saldo/);
  assert.deepEqual(fouten, []);
});
