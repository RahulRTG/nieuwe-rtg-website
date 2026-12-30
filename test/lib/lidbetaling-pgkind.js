/* Eigen PostgreSQL-database; echte request-COW, Pay, punten en lid-factories.
   De provider is niet nodig: dit geval start met bestaand walletsaldobewijs.
   De HTTP-antwoordpoort moet alle geld- en lidcollecties samen bevestigen. */
'use strict';
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { Pool } = require('../../server/pgwire');
const [soort, tegoedArg, weigering] = process.argv.slice(2);
const tegoed = Number(tegoedArg), collectie = soort === 'rit' ? 'rides' : 'orders';
const ref = 'PG-' + soort, key = 'k:ALFA', idem = soort + ':' + ref;
const dbm = require('../../server/db'), { db } = dbm;
const zaak = { code: 'PROEF', name: 'Proefzaak', type: 'taxi', settings: {} };
const onderwerp = { ref, customerKey: key, customerCodename: 'ALFA', customerTier: 'business',
  supplierCode: zaak.code, supplierName: zaak.name, paid: false, status: 'wacht-op-betaling',
  at: new Date().toISOString(), total: 20, quote: 20, betaalMoment: 'achteraf',
  type: 'taxi', from: 'A', to: 'B', passengers: 1, items: [{ name: 'Proef', qty: 1, price: 20 }] };
db.data = { suppliers: [zaak], orders: collectie === 'orders' ? [onderwerp] : [],
  rides: collectie === 'rides' ? [onderwerp] : [], boekingen: [],
  punten: { [key]: { saldo: 0, tegoedCenten: tegoed, historie: [] } },
  paySaldi: { 'lid:ALFA': 10000, 'extern:oplaad': -10000 }, payBoekingen: [] };
let provider = 0, srv, pool;
(async () => {
  await dbm.startPostgres();
  pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  const kluis = require('../../server/kluis');
  // `max: 1`: eerst alle rijen, daarna per rij de blokken
  const blokken = require('../../server/pg/blokken')({ pool, versleutel: kluis.versleutel, ontsleutel: kluis.ontsleutel });
  const lees = async () => {
    const uit = {};
    for (const rij of (await pool.query('SELECT key,val,weg FROM kv WHERE NOT weg')).rows) {
      const r = await blokken.openLos(rij.key, rij);
      uit[rij.key] = JSON.parse(r.val.json || kluis.ontsleutel(r.val));
    }
    return uit;
  };
  const betaal = { AANBIEDER: 'simulatie', async maakBetaling() { provider++; throw new Error('Geen nieuwe providerbetaling nodig.'); } };
  const { pay } = require('../../server/kern/pay')({ db, save: dbm.save, bijeen: dbm.bijeen,
    economischeBoekingEenmaal: dbm.economischeBoekingEenmaal, payBoekingenVoegToe: dbm.payBoekingenVoegToe,
    crypto, betaal, schoon: x => String(x || ''), vrijgave: require('../../scripts/lib/proefvrijgave').proefVrijgave(),
    keyVanCodenaam: c => c === 'ALFA' ? { key } : null, sseToCustomer() {}, betaaldienstKosten: () => 0,
    betaalOpdrachten: { registreerTeruggang() {}, maak: () => ({ id: 'p' }), dienIn: async () => ({}) } });
  const punten = require('../../server/kern/ervaring/leden/punten')({ db, save: dbm.save, nu: () => new Date().toISOString() });
  const lid = require('../../server/kern/lidacties')({ db, save: dbm.save, crypto, pay, ...punten,
    schoon: x => String(x || ''), findSupplier: c => db.data.suppliers.find(s => s.code === c),
    fooiUit: () => 0, ledenvoordeelVoor: () => 0, liveCodename: () => 'ALFA',
    facturatie: { boekMetCodenaam() {} }, keuken: { boekVerkoopAf() {} },
    notifySupplier() {}, sseToSupplier() {}, sseToOffice() {}, pushLive() {} });
  const betaalLid = () => lid[{ order: 'betaalOrderVoor', rit: 'betaalRitVoor', rekening: 'betaalRekeningVoor' }[soort]](
    { key, tier: 'business' }, { ref, supplierCode: zaak.code });
  const herstel = weigering === 'herstel';
  let begin = await lees();
  const web = require('../../server/web'), app = web();
  app.use(dbm.postgresVerzoekMiddleware()); app.use(web.json());
  // De fixture laat alleen de echte Pay-uitkomst door de responsepoort gaan.
  // Zo staat bij het volgende verzoek bestaand financieel bewijs op schijf.
  if (herstel) app.post('/ontvangst', async (_req, res) => {
    const echt = pay.betaalZaak;
    try {
      pay.betaalZaak = async (...args) => { await echt(...args); throw new Error('proef: stop na Pay-ontvangst'); };
      await assert.rejects(betaalLid(), /stop na Pay-ontvangst/);
      res.json({ ok: true });
    } catch (e) { res.status(500).json({ error: e.stack }); }
    finally { pay.betaalZaak = echt; }
  });
  let afwijzen = weigering === 'ja', voorAntwoord = 0;
  app.post('/betaal', async (_req, res) => {
    try {
      const uit = await betaalLid();
      if (!uit.error) {
        voorAntwoord++;
        if (herstel) {
          const bevestigd = await lees();
          assert.equal(bevestigd[collectie].find(o => o.ref === ref).paid, true);
          assert.deepEqual(bevestigd.paySaldi, begin.paySaldi, 'herstel verplaatst geen nieuw geld');
        } else assert.deepEqual(await lees(), begin, 'vóór antwoord staat geen deel van de nieuwe betaling apart vast');
      }
      if (afwijzen) { afwijzen = false; return res.status(503).json({ error: 'Eigen proef weigert de responsecommit.' }); }
      res.status(uit.status || 200).json(uit);
    } catch (e) { res.status(500).json({ error: e.stack }); }
  });
  srv = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  const post = (pad = '/betaal') => fetch('http://127.0.0.1:' + srv.address().port + pad, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
  if (herstel) {
    const voorbereid = await post('/ontvangst'); assert.equal(voorbereid.status, 200, await voorbereid.text());
    begin = await lees();
    assert.equal(begin[collectie].find(o => o.ref === ref).paid, false);
    assert.equal(begin.paySaldi['partner:PROEF'], 2000);
    assert.ok(begin.payIdem['zaakbetaling:ALFA:' + idem].afhandeling);
  }
  if (weigering === 'ja') {
    const nee = await post(); assert.equal(nee.status, 503, await nee.text());
    assert.deepEqual(await lees(), begin, 'een geweigerde response commit geen geld, receipt, paid of punten');
  }
  const ja = await post(), antwoord = await ja.json();
  assert.equal(ja.status, 200, JSON.stringify(antwoord));
  if (soort !== 'rekening') assert.equal((antwoord.order || antwoord.ride).paid, true, 'ook het HTTP-antwoord bevat de bevestigde rij');
  else assert.deepEqual(antwoord.rekening.refs, [ref]);
  const na = await lees(), o = na[collectie].find(o => o.ref === ref);
  assert.equal(o.paid, true); assert.equal(o.payBetaaldCenten, 2000 - tegoed);
  assert.equal(o.payBijgelegdCenten, tegoed); assert.equal(na.punten[key].tegoedCenten, 0);
  assert.equal(na.punten[key].saldo, Math.floor((2000 - tegoed) / 1000));
  assert.equal(na.paySaldi['lid:ALFA'], 8000 + tegoed); assert.equal(na.paySaldi['partner:PROEF'], 2000);
  assert.equal(na.payIdem['zaakbetaling:ALFA:' + idem].lidBevestigd, true);
  assert.equal(na.payBoekingen.filter(b => b.ref === ref).length, tegoed ? 2 : 1);
  const weer = await post(); assert.equal(weer.status, soort === 'rekening' ? 404 : 409);
  assert.deepEqual(await lees(), na, 'replay verandert geen bevestigde collectie');
  assert.equal(provider, 0);
  process.stdout.write(JSON.stringify({ ok: true, voorAntwoord, provider }) + '\n');
  await new Promise(resolve => srv.close(resolve)); await pool.end();
  // De db-singleton heeft een eigen LISTEN-verbinding. Alleen deze fixture
  // eindigt hier; de ouder wacht op exit voordat de eigen database wordt gewist.
  process.exit(0);
})().catch(async e => {
  console.error(e.stack);
  if (srv) srv.close(); if (pool) await pool.end(); process.exit(1);
});
