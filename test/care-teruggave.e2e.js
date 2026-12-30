/* ANNULEREN MET GELD TERUG, OP BEIDE SCHERMEN: het lid ziet vooraf wat er met het
   geld gebeurt, de manager stelt de termijn in en betaalt terug, en het saldo klopt.
   Draai los: node --test test/care-teruggave.e2e.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { startServer, stop, letOpFouten, laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const pw = laadPlaywright();
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-ct-'));
let srv, base, lid, sup, browser;
const api = (pad, body, t) => fetch(base + '/api/' + pad, { method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: 'Bearer ' + t } : {}) },
  body: JSON.stringify(body || {}) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const dag = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

test.before(async () => {
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP, DEMO_SUPPLIER: 'CLARA' } }); base = srv.base;
  lid = (await api('login', { tier: 'rtg' })).body.token;
  sup = (await api('supplier/login', { username: 'rahul', password: 'Imran' })).body.token;
  if (!geenBrowser(pw)) browser = await pw.chromium.launch(browserOpties(pw));
});
test.after(async () => {
  if (browser) await browser.close();
  stop(srv && srv.child);
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
});
test('het lid ziet vooraf wat er met zijn geld gebeurt en krijgt het terug; de zaak doet het ook zelf', { skip: geenBrowser(pw) }, async () => {
  let vraag = '';
  const open = async (pad, opslag, fouten) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await ctx.addInitScript(o => { for (const [k, v] of Object.entries(o)) localStorage.setItem(k, v); }, { rtg_lang: 'nl', rtg_cookieinfo_v1: '1', ...opslag });
    await ctx.route('**/api/onboarding/status', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"klaar":true}' }));
    const page = await ctx.newPage(); page.setDefaultTimeout(15000);
    page.on('dialog', d => { vraag = d.message(); d.accept(); }); letOpFouten(page, fouten);
    await page.goto(base + pad, { waitUntil: 'domcontentloaded' });
    return page;
  };
  const beeld = async (page, naam, sel) => { if (process.env.CT_BEELD) { await page.locator(sel).first().scrollIntoViewIfNeeded(); await page.screenshot({ path: process.env.CT_BEELD + naam + '.png' }); } };
  const fouten = [];
  const leiding = (await api('supplier/roster', { code: 'CLARA' })).body.staff.find(x => x.role === 'manager');
  const pda = (await api('supplier/login', { code: 'CLARA', staffId: leiding.id, pin: '1234' })).body.token;
  const gewoon = (await api('supplier/roster', { code: 'CLARA' })).body.staff.find(x => x.role !== 'manager');
  const balie = (await api('supplier/login', { code: 'CLARA', staffId: gewoon.id, pin: '5678' })).body.token;
  assert.ok(balie, 'een medewerker zonder managersrol');
  for (const pad of ['/api/supplier/care/terugbetaal', '/api/supplier/care/termijn']) {
    assert.equal((await api(pad.slice(5), { uren: 12 }, lid)).status, 401, pad);
    assert.equal((await api(pad.slice(5), { uren: 12 }, balie)).status, 403, pad + ': geld van de zaak is voor de manager');
  }
  assert.equal((await api('supplier/care/termijn', { uren: 200 }, pda)).status, 400);
  assert.equal((await api('supplier/care/termijn', { uren: 12 }, pda)).body.annuleerUren, 12);
  const boek = async i => {
    const b = (await api('care', {}, lid)).body.aanbieders.find(x => x.id === 'clara').behandelingen[0];
    const r = await api('care/boek', { aanbiederId: 'clara', behandelingId: b.id, datum: dag(3), tijd: b.tijden[i] }, lid);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal((await api('care/betaal', { ref: r.body.boeking.ref }, lid)).status, 200);
    return r.body.boeking;
  };
  const een = await boek(0), twee = await boek(1);
  const saldo = async () => (await api('pay/overzicht', {}, lid)).body;
  const voor = await saldo();

  const app = await open('/apps/app.html?pas=rtg', { rtg_member_token: lid, rtg_actieve_tab: JSON.stringify({ tab: 'zorg', t: Date.now() }) }, fouten);
  const knop = '[data-care-annul="' + een.ref + '"]';
  await app.waitForSelector(knop, { timeout: 20000 });
  await beeld(app, 'lid-voor', knop);
  await app.click(knop);
  await app.waitForSelector('[data-care-terug]', { timeout: 15000 });
  assert.match(vraag, /krijgt alles terug als u annuleert voor/, 'gezegd voor het annuleren');
  assert.equal(await app.getAttribute('[data-care-terug]', 'data-care-terug'), 'betaald');
  await beeld(app, 'lid-na', '[data-care-terug]');

  const zaak = await open('/apps/personeel.html', { rtg_pda_token: pda, rtg_pda_code: 'CLARA' }, fouten);
  await zaak.waitForSelector('#zbTermijn', { state: 'attached', timeout: 20000 });
  await zaak.locator('[data-trm-diep]:visible').first().click();
  await zaak.locator('#tabZorgbalie').click();
  await zaak.click('[data-zbdag="' + dag(3) + '"]');
  const terug = '[data-zbterug="' + twee.ref + '"]';
  await zaak.waitForSelector(terug, { timeout: 15000 });
  const kop = zaak.locator('#zorgbalieWrap .card:has(#zbTermijn) .k');
  await kop.click(); // een kaart is op de PDA dichtgeklapt
  await zaak.fill('#zbTermijn input', '48');
  await beeld(zaak, 'zaak', '#zbTermijn');
  await zaak.click('#zbTermijn button');
  await zaak.waitForFunction(() => /geld terug tot 48/.test(document.querySelector('#zorgbalieWrap').textContent), null, { timeout: 10000 });
  await zaak.click(terug);
  await zaak.waitForSelector(terug, { state: 'detached', timeout: 15000 });
  assert.match(vraag, /uit uw saldo/);
  const mijn = (await api('care/mijn', {}, lid)).body;
  assert.deepEqual(mijn.terug.map(t => t.status), ['betaald', 'betaald']);
  const na = await saldo();
  assert.equal(typeof na.saldo, 'number', JSON.stringify(na).slice(0, 300));
  assert.equal(na.saldo - voor.saldo, (een.prijs + twee.prijs) * 100, 'precies beide bedragen staan weer in RTG Pay');
  assert.deepEqual(fouten, [], 'geen scriptfouten');
});
