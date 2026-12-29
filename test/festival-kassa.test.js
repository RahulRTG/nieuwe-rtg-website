/* DE FESTIVALKASSA TERWIJL ER GELD ONDERWEG IS.

   Een verkoop heeft twee stappen: de plek vastzetten en daarna betalen. Betalen duurt, en in dat gat gebeurt
   er van alles: iemand tikt nog eens, een collega laat de plek los, de bank antwoordt niet. Hier draait de
   echte route (server/routes/festival/verkoop.js) op de echte kern, met een betaallaag die wacht tot de toets
   haar laat antwoorden. Wat er vaststaat:

    1. Tijdens een lopende betaling laat een tweede tik de plek niet los en rekent niemand anders haar af.
    2. Wie betaalt, krijgt zijn pas, ook als er intussen getikt is.
    3. Zegt de betaallaag nee, dan is de plek meteen vrij.
    4. Is de uitkomst onbekend, dan blijft de plek bezet en maakt dezelfde betaalcode het af. Een andere niet.
    5. Een verkoop is een betaling: de sleutel is bij elke poging dezelfde.
    6. Er wordt niets afgeschreven voor een pas die er toch niet kan komen.
    7. Een kassa die uitvalt houdt de verkoop een minuut vast, en niet voorgoed.

   Draai los: node --test test/festival-kassa.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const web = require('../server/web');
const { schoon, eigenVeld } = require('../server/kern/util');

async function kassa(t, { prijs = 40, voorraad = 1 } = {}) {
  const db = { data: {} };
  const festival = require('../server/kern/festival')({ db, save() {}, crypto, schoon });
  const fid = festival.festivalNieuw('ZAAK1', { naam: 'Testival' }).festival.id;
  const eid = festival.editieNieuw(fid, { jaar: 2027 }).editie.id;
  const dag = festival.dagZet(fid, eid, { datum: '2027-07-02', open: '12:00', sluit: '02:00' }).dag.id;
  const product = festival.productZet(fid, eid, { naam: 'Vroege vogel', prijs, voorraad,
    rechten: [{ soort: 'festival.entree', dagen: [dag] }] }).product.id;

  // de betaallaag: elke vraag wacht tot de toets antwoordt
  const bank = { gevraagd: [], open: new Set(), antwoord: null };
  const pay = {
    kasStand: code => (bank.open.has(code) ? { maxCenten: 1 } : null),
    kasInt: vraag => new Promise((ja, nee) => {
      const v = Object.assign({ ja, nee }, vraag); bank.gevraagd.push(v);
      if (bank.antwoord) ja(bank.antwoord(v));
    })
  };
  const app = web(); app.use(web.json());
  require('../server/routes/festival/verkoop')(
    { app, festival, logActivity() {}, pay, supplierAuth: (req, res, next) => { req.supplier = { code: 'ZAAK1' }; req.actor = 'Kassa'; next(); } },
    { mijn: () => festival.festivalVind(fid), editieVan: () => eid, geenFestival: { status: 404, error: 'geen' },
      stuur: (res, r) => res.status(r.status || 200).json(r) });
  const srv = await new Promise(r => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  t.after(() => new Promise(r => srv.close(r)));
  const post = async (pad, body) => {
    const r = await fetch(`http://127.0.0.1:${srv.address().port}/api/festival/${pad}`, { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
    return { status: r.status, body: await r.json() };
  };
  const verkoop = () => eigenVeld(festival.editieVind(fid, eid).verkopen, id);
  const id = (await post('verkoop', { product, koper: 'Kobalt' })).body.verkoop.id;
  const betaal = (payCode = 'KC.A') => post('verkoop/rond', { id, methode: 'rtgpay', payCode });
  const ruimte = async () => (await post('ruimte', { product })).body.ruimte;
  const wacht = async n => {
    for (let i = 0; i < 400 && bank.gevraagd.length < n; i++) await new Promise(r => setTimeout(r, 5));
    assert.equal(bank.gevraagd.length, n, 'zoveel keer is de betaallaag gevraagd');
    return bank.gevraagd[n - 1];
  };
  return { festival, fid, eid, product, dag, id, bank, post, betaal, ruimte, verkoop, wacht,
    contant: () => post('verkoop/rond', { id, methode: 'contant' }), los: () => post('verkoop/los', { id }) };
}
const BETAALD = { ok: true, van: 'Kobalt', centen: 4000 };

test('tikt iemand nog eens terwijl de betaling loopt, dan blijft de plek van wie betaalt en komt zijn pas', async t => {
  const k = await kassa(t);
  const eerste = k.betaal();
  const vraag = await k.wacht(1);
  assert.deepEqual([vraag.centen, vraag.supplierCode], [4000, 'ZAAK1']);
  for (const [wat, doe] of [['dezelfde code', () => k.betaal()], ['een andere code', () => k.betaal('KC.B')],
    ['contant', k.contant], ['loslaten', k.los]]) {
    const r = await doe();
    assert.deepEqual([r.status, r.body.code], [409, 'betaling-loopt'], wat);
    assert.notEqual(r.body.losgelaten, true, wat);
  }
  assert.equal(k.bank.gevraagd.length, 1, 'er wordt een keer betaald');
  assert.equal(await k.ruimte(), 0);
  vraag.ja(BETAALD);
  const r = await eerste;
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.match(r.body.pas.code, /^FP\./); assert.equal(r.body.verkoop.betaald.betaler, 'Kobalt');
  assert.equal(k.verkoop().stand, 'betaald'); assert.equal(k.verkoop().betaling, undefined);
  assert.equal(await k.ruimte(), 0);
});

test('zegt de betaallaag nee, dan is de plek meteen vrij', async t => {
  const k = await kassa(t);
  k.bank.antwoord = () => ({ status: 402, error: 'Te weinig saldo.' });
  const r = await k.betaal();
  assert.deepEqual([r.status, r.body.losgelaten], [402, true]);
  assert.equal(k.verkoop().stand, 'losgelaten'); assert.equal(await k.ruimte(), 1);
});

test('een storing waarbij de code nog niet is aangenomen heeft niets gekost: ook dan is de plek vrij', async t => {
  const k = await kassa(t);
  k.bank.open.add('KC.A');
  k.bank.antwoord = () => ({ status: 503, error: 'Betalen staat uit.' });
  const r = await k.betaal();
  assert.deepEqual([r.status, r.body.losgelaten], [503, true]);
  assert.equal(await k.ruimte(), 1);
});

for (const [wat, antwoord] of [['wordt nog verwerkt', { status: 409, code: 'KASCODE_BEZIG', error: 'Deze betaling wordt nog verwerkt.' }],
  ['is niet bevestigd', { status: 503, code: 'KASCLAIM_HERVATBAAR', error: 'De betaling is niet bevestigd.' }]]) {
  test('de betaling ' + wat + ': de plek blijft bezet, en alleen dezelfde betaalcode maakt haar af', async t => {
    const k = await kassa(t);
    k.bank.antwoord = () => antwoord;
    const r = await k.betaal();
    assert.deepEqual([r.status, r.body.losgelaten], [antwoord.status, false]);
    assert.equal(await k.ruimte(), 0);
    for (const doe of [() => k.betaal('KC.B'), k.contant, k.los]) assert.equal((await doe()).body.code, 'betaling-loopt');
    assert.equal(k.bank.gevraagd.length, 1, 'niemand anders is om geld gevraagd');
    k.bank.antwoord = () => BETAALD;
    const af = await k.betaal();
    assert.equal(af.status, 200, JSON.stringify(af.body)); assert.ok(af.body.pas.code);
    assert.equal(new Set(k.bank.gevraagd.map(v => v.idem)).size, 1, 'een verkoop is een betaling');
    assert.ok(k.bank.gevraagd[0].idem);
  });
}

test('valt de kassa uit tijdens het betalen, dan houdt dat de verkoop een minuut vast; daarna maakt dezelfde code haar af', async t => {
  const k = await kassa(t);
  const { festival, fid, eid, id } = k, op = s => new Date(Date.parse('2027-07-01T10:00:00Z') + s * 1000).toISOString();
  k.verkoop().tot = op(30); // de reservering zelf loopt bijna af
  const claim = (code, s) => festival.verkoopClaim(fid, eid, { id, code, moment: op(s) });
  const een = claim('KC.A', 0);
  assert.equal(een.ok, true); assert.equal(een.centen, 4000);
  assert.equal(claim('KC.A', 59).code, 'betaling-loopt');
  assert.equal(claim('KC.B', 61).code, 'betaling-loopt', 'een andere code zou een tweede betaling zijn');
  const twee = claim('kc.a ', 61);
  assert.equal(twee.ok, true, 'de plek is van wie betaalt, ook nu de reservering zelf is afgelopen');
  const rond = claimId => festival.verkoopRond(fid, eid, { id, claim: claimId, moment: op(62), betaald: { methode: 'rtgpay', betaler: 'Kobalt', centen: 4000 } });
  assert.equal(rond(een.claim).code, 'betaling-loopt', 'de oude poging geeft geen tweede pas uit');
  assert.equal(rond(twee.claim).ok, true);
  assert.equal(Object.keys(festival.editieVind(fid, eid).passen).length, 1);
});

test('een verlopen reservering of een pas die er niet kan komen kost niemand geld', async t => {
  const k = await kassa(t);
  k.verkoop().tot = '2020-01-01T00:00:00.000Z';
  const laat = await k.betaal();
  assert.equal(laat.status, 409); assert.match(laat.body.error, /verlopen/);
  const m = await kassa(t);
  m.festival.editieVind(m.fid, m.eid).dagen = []; // de dag waar het recht op stond is weg
  const kan = await m.betaal();
  assert.equal(kan.status, 400); assert.match(kan.body.error, /dag die niet bestaat/);
  assert.deepEqual([k.bank.gevraagd.length, m.bank.gevraagd.length], [0, 0]);
});

test('contant blijft contant: geen betaallaag, het bedrag uit de reservering, en een keer', async t => {
  const k = await kassa(t);
  const r = await k.contant();
  assert.equal(r.status, 200); assert.deepEqual([r.body.verkoop.betaald.methode, r.body.verkoop.betaald.centen], ['contant', 4000]);
  assert.equal(k.bank.gevraagd.length, 0);
  assert.equal((await k.contant()).status, 409);
  assert.equal(Object.keys(k.festival.editieVind(k.fid, k.eid).passen).length, 1);
});
