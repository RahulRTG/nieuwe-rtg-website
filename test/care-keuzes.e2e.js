/* ZORG AAN BEIDE KANTEN: de wachtlijst, de toestemming om vast te leggen en de
   gemiste afspraak. De server kon dit al; tot 29 december 2026 had geen enkel
   scherm er een knop voor.

   Draai los: node --test test/care-keuzes.e2e.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { startServer, stop, letOpFouten, laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const pw = laadPlaywright();
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-ck-'));
let srv, base, lid, ander, sup, browser;
const api = (pad, body, t) => fetch(base + '/api/' + pad, { method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: 'Bearer ' + t } : {}) },
  body: JSON.stringify(body || {}) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const dag = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

test.before(async () => {
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP, DEMO_SUPPLIER: 'CLARA' } }); base = srv.base;
  lid = (await api('login', { tier: 'rtg' })).body.token;
  ander = (await api('login', { tier: 'business' })).body.token;
  sup = (await api('supplier/login', { username: 'rahul', password: 'Imran' })).body.token;
  if (!geenBrowser(pw)) browser = await pw.chromium.launch(browserOpties(pw));
});
test.after(async () => {
  if (browser) await browser.close();
  stop(srv && srv.child);
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
});
async function boek(token, datum, i = 0) {
  const a = (await api('care', {}, token)).body.aanbieders.find(x => x.id === 'clara');
  const b = a.behandelingen[0];
  const r = await api('care/boek', { aanbiederId: a.id, behandelingId: b.id, datum, tijd: b.tijden[i] }, token);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal((await api('care/betaal', { ref: r.body.boeking.ref }, token)).status, 200);
  return r.body.boeking.ref;
}

test('een vrijgekomen tijd geeft bericht; een afspraak die al is geweest is niet meer te annuleren', async () => {
  const ref = await boek(ander, dag(2));
  assert.equal((await api('care/wachtlijst/zet', { aanbiederId: 'clara' }, lid)).status, 200);
  const rij = (await api('care/wachtlijst', {}, lid)).body.lijsten[0];
  assert.equal(rij.aanbiederId, 'clara');
  assert.equal((await api('care/annuleer', { ref }, ander)).body.wachtlijstGewekt, 1);
  assert.equal((await api('care/wachtlijst/af', { id: rij.id }, ander)).status, 404, 'niet die van een ander');
  assert.equal((await api('care/wachtlijst/af', { id: rij.id }, lid)).status, 200);

  const gemist = await boek(ander, dag(0), 0);
  assert.equal((await api('supplier/care/nietverschenen', { ref: gemist }, sup)).status, 200);
  assert.equal((await api('care/annuleer', { ref: gemist }, ander)).status, 409);
});

test('lid en behandelaar doen het allebei op hun eigen scherm', { skip: geenBrowser(pw) }, async () => {
  const ref = await boek(lid, dag(0), 1);
  const open = async (pad, opslag, fouten) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await ctx.addInitScript(o => { for (const [k, v] of Object.entries(o)) localStorage.setItem(k, v); }, { rtg_lang: 'nl', rtg_cookieinfo_v1: '1', ...opslag });
    await ctx.route('**/api/onboarding/status', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"klaar":true}' }));
    const page = await ctx.newPage(); letOpFouten(page, fouten);
    await page.goto(base + pad, { waitUntil: 'domcontentloaded' });
    return page;
  };
  const beeld = async (page, naam, sel) => { if (process.env.CK_BEELD) { await page.locator(sel).first().scrollIntoViewIfNeeded(); await page.screenshot({ path: process.env.CK_BEELD + naam + '.png' }); } };
  const fouten = [];
  const leiding = (await api('supplier/roster', { code: 'CLARA' })).body.staff.find(x => x.role === 'manager');
  const pda = (await api('supplier/login', { code: 'CLARA', staffId: leiding.id, pin: '1234' })).body.token;
  assert.ok(pda, 'een persoonlijke werkplek; de gedeelde login opent dit scherm niet');
  const zaak = await open('/apps/personeel.html', { rtg_pda_token: pda, rtg_pda_code: 'CLARA' }, fouten);
  await zaak.waitForSelector('[data-zbweg="' + ref + '"]', { state: 'attached', timeout: 20000 });
  assert.equal(await zaak.locator('[data-zbmeet]').count(), 0, 'zonder toestemming is er geen knop');
  assert.match(await zaak.textContent('#zorgbalieWrap'), /geen no-show-cijfer/);

  const app = await open('/apps/app.html?pas=rtg', { rtg_member_token: lid, rtg_actieve_tab: JSON.stringify({ tab: 'zorg', t: Date.now() }) }, fouten);
  await app.waitForSelector('.view[data-view="zorg"].active', { timeout: 20000 });
  await app.click('[data-care-wachtop="clara"]');
  await app.waitForSelector('[data-care-wachtaf]', { timeout: 10000 });
  await app.click('[data-care-vastaan="clara"]');
  await app.waitForSelector('[data-care-vastuit]', { timeout: 10000 });
  await beeld(app, 'lid', '[data-care-wachtaf]');

  await zaak.reload({ waitUntil: 'domcontentloaded' });
  await zaak.waitForSelector('[data-zbmeet="' + ref + '"]', { state: 'attached', timeout: 20000 });
  /* de weg die een medewerker loopt: voorpagina, alle werkfuncties, zorgbalie */
  await zaak.locator('[data-trm-diep]:visible').first().click();
  await zaak.locator('#tabZorgbalie').click();
  await zaak.click('[data-zbmeet="' + ref + '"]');
  await zaak.fill('[data-zbform] [name=waarde]', '71,5');
  await zaak.evaluate(() => window.dispatchEvent(new Event('focus')));
  await beeld(zaak, 'zaak', '[data-zbform]');
  await zaak.click('[data-zbform] button');
  await zaak.waitForSelector('[data-zbform]', { state: 'detached', timeout: 10000 });
  const db = (await api('care/vastleggen/mijn', {}, lid)).body.vastleggingen;
  assert.equal(db.length, 1);
  const metingen = JSON.stringify((await api('metingen', {}, lid)).body);
  assert.match(metingen, /71\.5/, 'de meting staat in het dossier van het lid');

  await app.click('[data-care-vastuit]');
  await app.waitForSelector('[data-care-vastaan="clara"]', { timeout: 10000 });
  assert.equal((await api('supplier/care/vastleggen', { ref, onderwerp: 'gewicht', waarde: 70 }, sup)).status, 403, 'na stoppen kan er niets meer bij');
  assert.deepEqual(fouten, [], 'geen scriptfouten');
});
