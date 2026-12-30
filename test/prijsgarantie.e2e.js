/* ============================================================================
   DE LEDENPRIJSGARANTIE, van de bon tot het geld.

   test/prijsmelding.test.js toetst de regels; hier loopt de hele keten door de
   echte schermen: het lid meldt vanaf zijn betaalde bestelling, de zaak zegt nee
   met een reden, een medewerker van RTG geeft het lid gelijk en zet recht, en de
   commerciele ronde schrijft het verschil bij op het tegoed van DAT lid. Dat
   laatste ging mis: de melding droeg de sessiesleutel in plaats van de codenaam,
   en dan boekt de ronde op een rekening die van niemand is.

   Draai los: node --test test/prijsgarantie.e2e.js
   ========================================================================== */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { startServer, stop, letOpFouten, laadPlaywright, browserOpties, geenBrowser, maakBetaaldRtgTestaccount, pasAppAdres } = require('./helper');

const pw = laadPlaywright(), skip = geenBrowser(pw);
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-pg-'));
let srv, browser, lid, manager, balie, office, gast;
const post = (p, b, t) => fetch(srv.base + p, { method: 'POST',
  headers: Object.assign({ 'Content-Type': 'application/json' }, t ? { Authorization: 'Bearer ' + t } : {}),
  body: JSON.stringify(b || {}) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const goed = async (p, b, t) => { const r = await post(p, b, t); assert.equal(r.status, 200, p + ' ' + JSON.stringify(r.body).slice(0, 200)); return r.body; };
const nieuwLid = async (n, betaald) => {
  const login = 'pg' + n + '@example.test', password = 'geheim12345';
  await goed('/api/auth/register', { name: 'Prijs Proef ' + n, email: login, phone: '061234570' + n, password, geboortedatum: '1990-01-01', geslacht: 'v', tier: 'rtg', pasApp: 'rtg' });
  if (betaald) maakBetaaldRtgTestaccount(TMP, login);
  return (await goed('/api/auth/login', { login, password, pasApp: 'rtg' })).token;
};
const bestel = async (token, qty) => {
  const o = (await goed('/api/order', { supplierCode: 'KIKUNOI', items: [{ id: 'm1', qty }] }, token)).order;
  await goed('/api/order/pay', { ref: o.ref }, token);
  return o;
};

test.before(async () => {
  srv = await startServer({ env: { NODE_ENV: 'test', RTG_DEMO: '1', RTG_AI_UIT: '1', SMTP_URL: '', RTG_DATA_DIR: TMP } });
  lid = await nieuwLid(1, true); gast = await nieuwLid(2, false);
  const rooster = (await goed('/api/supplier/roster', { code: 'KIKUNOI' })).staff;
  const inlog = async (s, pin) => (await goed('/api/supplier/login', { code: 'KIKUNOI', staffId: s.id, pin })).token;
  manager = await inlog(rooster.find(s => s.role === 'manager'), '1234');
  balie = await inlog(rooster.find(s => s.role !== 'manager'), '5678');
  office = (await goed('/api/auth/login', { login: 'roellie.i@gmail.com', password: 'Imran', pasApp: 'business' })).token;
  if (!skip) browser = await pw.chromium.launch(browserOpties(pw));
});
test.after(async () => {
  try { if (browser) await browser.close(); }
  finally { if (srv) await stop(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); }
});

async function scherm(sleutel, token, width, adres) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  await ctx.addInitScript(([k, t]) => { localStorage.setItem(k, t); localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1'); }, [sleutel, token]);
  const page = await ctx.newPage(), fouten = letOpFouten(page, []);
  await page.goto(adres, { waitUntil: 'domcontentloaded' });
  return { ctx, page, fouten };
}
const foto = (page, naam) => process.env.RTG_FOTOMAP ? page.screenshot({ path: path.join(process.env.RTG_FOTOMAP, naam + '.png') }) : null;

for (const width of [390, 1280]) {
  test('van de bon tot het tegoed, door de drie schermen (' + width + ')', { skip }, async () => {
    const o = await bestel(lid, 2), stuk = o.items[0].price, zag = stuk - 1.5;
    const voor = (await goed('/api/pay/overzicht', {}, lid)).saldo;

    // 1. het lid meldt vanaf zijn eigen bestelling en vult alleen de geziene prijs in
    const a = await scherm('rtg_member_token', lid, width, await pasAppAdres(srv.base, lid) + '#tab=terplaatse');
    await a.page.waitForSelector('#gate', { state: 'hidden', timeout: 30000 });
    await a.page.evaluate(() => { const g = document.getElementById('onbGate'); if (g) g.remove(); });
    const kaart = a.page.locator('.myorder[data-ref="' + o.ref + '"]');
    await kaart.locator('.js-oprijs').waitFor({ timeout: 30000 }).catch(async e => { await foto(a.page, 'pg-vast'); throw e; });
    await kaart.locator('.js-oprijs').click();
    await kaart.getByLabel('De prijs die u zag (per stuk, in euro)').fill(String(zag).replace('.', ','));
    await kaart.getByLabel('Waar en wanneer zag u die prijs?').fill('Op het bord bij de deur, vanmiddag');
    await foto(a.page, 'pg-lid-' + width);
    await kaart.getByRole('button', { name: 'Stuur melding' }).click();
    const mijn = a.page.locator('#prijsMeldingen .myorder', { hasText: 'wacht op de zaak' });
    await mijn.waitFor({ timeout: 15000 });
    await foto(a.page, 'pg-lid-na-' + width);
    assert.deepEqual(a.fouten, []); await a.ctx.close();
    const m = (await goed('/api/member/prijsgarantie', {}, lid)).meldingen.find(x => x.ref === o.ref);
    assert.equal(m.betaald, stuk * 2, 'de betaalde prijs komt van de bon');
    assert.equal(m.verschil, 3);

    // 2. de zaak is het er niet mee eens en zegt waarom
    const b = await scherm('rtg_sup_token', manager, width, srv.base + '/apps/leverancier.html');
    await b.page.waitForSelector('#app.active', { timeout: 30000 });
    await b.page.waitForFunction((id) => {
      if (document.querySelector('.view[data-view="facturen"].active [data-pgs="' + id + '"]')) return true;
      const k = document.querySelector('[data-goto2="facturen"]'); if (k) k.click();
      return false;
    }, m.id, { timeout: 30000, polling: 700 });
    const rij = b.page.locator('[data-pgs="' + m.id + '"]');
    if (!await rij.isVisible()) await b.page.locator('#prijsMeldSup .tt-h').click();
    assert.doesNotMatch(await rij.innerText(), /user-\d/, 'de zaak ziet de codenaam');
    await rij.getByRole('button', { name: 'Klopt niet' }).click();
    await rij.getByLabel('Waarom klopt dit niet? Het lid leest dit.').fill('Dat was de lunchprijs');
    await foto(b.page, 'pg-zaak-' + width);
    await rij.getByRole('button', { name: 'Verstuur' }).click();
    await b.page.locator('[data-pgs="' + m.id + '"]', { hasText: 'RTG beslist' }).waitFor({ state: 'attached' });
    assert.deepEqual(b.fouten, []); await b.ctx.close();

    // 3. een mens van RTG geeft het lid gelijk en zet recht
    const c = await scherm('rtg_office_token', office, width, srv.base + '/apps/backoffice.html');
    const kant = c.page.locator('[data-pg="' + m.id + '"]');
    await kant.waitFor({ state: 'attached', timeout: 30000 });
    await c.page.locator('#alertList', { hasText: 'ledenprijsgarantie wachten op een besluit' }).waitFor();
    if (!await kant.isVisible()) await c.page.locator('.panel h2', { hasText: 'Ledenprijsgarantie' }).click();
    await kant.waitFor();
    assert.match(await kant.innerText(), /Dat was de lunchprijs/);
    await kant.scrollIntoViewIfNeeded(); await foto(c.page, 'pg-kantoor-' + width);
    await kant.getByRole('button', { name: 'Lid heeft gelijk' }).click();
    await kant.getByRole('button', { name: 'Zet recht' }).click();
    await kant.waitFor({ state: 'detached' });
    assert.deepEqual(c.fouten, []); await c.ctx.close();

    // 4. de ronde maakt het over, een keer, en op de rekening van dit lid
    await goed('/api/office/commercie/ronde', {}, office); await goed('/api/office/commercie/ronde', {}, office);
    assert.equal(Math.round(((await goed('/api/pay/overzicht', {}, lid)).saldo - voor)), 300);
    assert.equal((await goed('/api/member/prijsgarantie', {}, lid)).meldingen.find(x => x.id === m.id).uitbetaald, true);
  });
}

test('wat niet mag: een andermans bon, geen lagere prijs, dubbel, een gast, en de balie', async () => {
  const o = await bestel(lid, 1), regel = o.items[0].id, meld = (x, t) => post('/api/member/prijsgarantie/meld', { ref: o.ref, regel, gezien: 1, bewijs: 'bord', ...x }, t || lid);
  assert.equal((await meld({ gezien: '' })).status, 400);
  assert.equal((await meld({ gezien: o.items[0].price })).status, 400);
  assert.equal((await meld({ regel: 'bestaat-niet' })).status, 404);
  assert.equal((await meld({ ref: 'RTG-O-ANDER' })).status, 404);
  assert.equal((await meld({}, gast)).status, 403, 'een gast heeft geen ledenprijs');
  assert.equal((await meld({ ref: undefined, supplierCode: 'BESTAATNIET', betaald: 20 })).status, 404);
  // een melding buiten een bestelling om kan ook, met de prijs die het lid zelf opgeeft
  assert.equal((await goed('/api/member/prijsgarantie/meld', { supplierCode: 'KIKUNOI', omschrijving: 'Lunch', betaald: 22, gezien: 19 }, lid)).melding.verschil, 3);
  const een = await goed('/api/member/prijsgarantie/meld', { ref: o.ref, regel, gezien: 1, betaald: 9999 }, lid);
  assert.equal(een.melding.betaald, o.items[0].price, 'een meegestuurd bedrag telt niet');
  assert.equal((await meld({})).body.al, true);
  assert.equal((await post('/api/supplier/prijsgarantie/erken', { id: een.melding.id }, balie)).status, 403);
  assert.equal((await post('/api/supplier/prijsgarantie/betwist', { id: een.melding.id, reden: 'x' }, balie)).status, 403);
  assert.equal((await post('/api/office/prijsgarantie/erken', { id: een.melding.id }, lid)).status, 401);
  assert.equal((await post('/api/office/prijsgarantie/rechtzetten', { id: een.melding.id }, office)).status, 409, 'eerst gelijk, dan pas recht');
  await goed('/api/supplier/prijsgarantie/erken', { id: een.melding.id }, manager);
  assert.equal((await post('/api/office/prijsgarantie/afwijzen', { id: een.melding.id }, office)).status, 400, 'afwijzen vraagt een reden');
  await goed('/api/office/prijsgarantie/afwijzen', { id: een.melding.id, reden: 'Bestelling is al terugbetaald' }, office);

  // een besluit telt een keer: de herhaling krijgt 409 en laat de melding zoals zij was
  const twee = (await goed('/api/member/prijsgarantie/meld', { ref: o.ref, regel, gezien: 1 }, lid)).melding;
  const nu = async () => (await goed('/api/office/prijsgarantie', {}, office)).meldingen.find(x => x.id === twee.id);
  await goed('/api/supplier/prijsgarantie/betwist', { id: twee.id, reden: 'Klopt niet' }, manager);
  await goed('/api/office/prijsgarantie/erken', { id: twee.id }, office);
  const eerst = await nu();
  assert.equal((await post('/api/office/prijsgarantie/erken', { id: twee.id }, office)).status, 409);
  assert.deepEqual(await nu(), eerst);
});
