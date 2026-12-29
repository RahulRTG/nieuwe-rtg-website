/* HET GELDMODEL: een knop met drie standen (server/kern/bankregie/geldmodel.js).
   A een partner bewaart het geld, B direct naar de zaak, C alleen binnen RTG.
   Draai los: node --test test/geldmodel.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { startServer, stop } = require('./helper');
const { maakBankregie } = require('../server/kern/bankregie');

let srv, base, token;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-geldmodel-'));
const api = (pad, body, tok = token) => fetch(base + '/api/' + pad, { method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify(body || {})
}).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const zet = (model, extra) => api('office/bank/terugstorting', { model, ...extra });
const beeld = async () => (await api('office/bank')).body.regie;
const terugstorting = async () => (await api('office/bank/bevoegdheid')).body.terugstorting;

test.before(async () => {
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  require('../scripts/lib/proefvrijgave').standMetBesluiten(TMP, ['emoney.b3']);
  base = srv.base;
  token = (await api('auth/login', { login: 'roellie.i@gmail.com', password: 'Imran', pasApp: 'business' }, '')).body.token;
  assert.equal((await api('pay/oplaad', { centen: 20000, idem: 'gm-1' })).status, 200);
  await api('pay/rekening', { iban: 'NL91ABNA0417164300', naam: 'A. Vos' });
});
test.after(() => { stop(srv && srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('A is de beginstand en het bord toont alle drie de modellen', async () => {
  const b = await beeld();
  assert.equal(b.geldmodel.stand, 'partner');
  assert.deepEqual(b.geldmodel.modellen.map(m => m.letter), ['A', 'B', 'C']);
  assert.ok(b.geldmodel.tegoed.centen >= 20000);
});

test('B: geen nieuw saldo, wel besteden en terugvragen; een herhaling krijgt haar oude antwoord', async () => {
  assert.equal((await zet('direct')).status, 200);
  assert.equal(await terugstorting(), 'open');
  const dicht = await api('pay/oplaad', { centen: 1000, idem: 'gm-2' });
  assert.equal(dicht.status, 409);
  assert.match(dicht.body.error, /rechtstreeks/);
  assert.equal((await api('pay/oplaad', { centen: 20000, idem: 'gm-1' })).status, 200, 'de oplading van voor de omzetting staat vast');
  const o = (await api('pay/overzicht')).body;
  assert.equal(o.saldo, 20000, 'en er is niets bijgekomen');
  assert.match(o.opladenUit, /rechtstreeks/);
  assert.equal((await api('pay/terug', { centen: 1000, idem: 'gm-3' })).status, 200);
});

test('C: eerst het tegoed gezien, dan pas dicht', async () => {
  const r = await zet('gesloten');
  assert.equal(r.status, 409);
  assert.match(r.body.error, /190\.00 euro/);
  assert.equal((await beeld()).geldmodel.stand, 'direct', 'een weigering verandert niets');
  assert.equal((await zet('gesloten', { tegoedGezien: true })).status, 200);
  assert.equal(await terugstorting(), 'gesloten');
  assert.equal((await api('pay/terug', { centen: 1000, idem: 'gm-4' })).status, 503);
  assert.equal((await api('pay/oplaad', { centen: 1000, idem: 'gm-5' })).status, 200, 'opladen kan weer');
});

test('de RTG Rekening voor leden past alleen bij A', async () => {
  assert.equal((await api('office/bank/leden', { aan: true })).status, 409);
  assert.equal((await zet('partner')).status, 200);
  assert.equal((await api('office/bank/leden', { aan: true })).status, 200);
  assert.equal((await zet('direct')).status, 409);
  assert.equal((await api('office/bank/leden', { aan: false })).status, 200);
});

test('een onbekend model en een gewone inlog veranderen niets', async () => {
  for (const m of ['', 'open', 'constructor', null, ['direct']]) assert.equal((await zet(m)).status, 400);
  assert.ok([401, 403].includes((await api('office/bank/terugstorting', { model: 'direct' }, 'onzin')).status));
  assert.equal((await beeld()).geldmodel.stand, 'partner');
});

test('een oude kast met alleen de terugstortstand houdt zijn positie', () => {
  const regie = data => maakBankregie({ db: { data: { bankregie: data } }, save() {}, bijeen: f => f() });
  assert.equal(regie({ terugstorting: 'gesloten' }).bankregieOverzicht().geldmodel.stand, 'gesloten');
  assert.equal(regie({ terugstorting: 'open' }).bankregieOverzicht().geldmodel.stand, 'partner');
  assert.equal(regie({ geldmodel: 'direct', terugstorting: 'gesloten' }).bankTerugstorting(), 'open');
});

test('direct betalen loopt nooit via een gewone provider zonder partneraccount', async () => {
  const maak = require('../server/kern/directpay/betalen');
  for (const AANBIEDER of ['stripe', 'mollie', 'adyen']) {
    const r = await maak({ betaal: { AANBIEDER }, ensure() {}, centenVan: Number, MIN_CENTEN: 50, MAX_CENTEN: 100000,
      findSupplier: () => ({ code: 'Z', name: 'Z' }) }).betaalDirect({ key: 'k', supplierCode: 'Z', bedragCenten: 500 });
    assert.equal(r.status, 503, AANBIEDER);
  }
});
