/* Echte PostgreSQL, de echte verzoekpoort en de echte Pay. De rail is een double
   die op het moment van bellen met een EIGEN verbinding leest wat er vaststaat. */
'use strict';
const assert = require('node:assert/strict'), crypto = require('node:crypto');
const { Pool } = require('../../server/pgwire');
const dbm = require('../../server/db'), { db } = dbm;
db.data = { suppliers: [{ code: 'Z', name: 'Proefzaak', settings: {},
  uitbetaal: { iban: 'NL91ABNA0417164300', naam: 'Proefzaak', bruikbaarVanaf: 1 } }],
  payBoekingen: [], betaalOpdrachten: [] };
(async () => {
  await dbm.startPostgres();
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  const kluis = require('../../server/kluis');
  const lees = async () => Object.fromEntries((await pool.query('SELECT key,val FROM kv WHERE NOT weg')).rows
    .map(r => [r.key, JSON.parse(kluis.ontsleutel(r.val))]));
  const gezien = [];
  const op = require('../../server/kern/betaalopdracht')({ d: () => db.data, save: dbm.save, crypto, nu: () => Date.now(),
    inBundel: dbm.inBundel,
    railInzenden: async o => { const w = await lees();
      gezien.push({ saldo: w.paySaldi['partner:Z'], rij: (w.betaalOpdrachten || []).find(x => x.id === o.id) || null });
      db.data.railMeting = { at: 1 }; dbm.save();     // de rail houdt zelf ook iets bij, zoals in server.js
      return { id: 'RAIL-' + gezien.length, status: 'ingepland' }; } });
  const { pay } = require('../../server/kern/pay')({ db, save: dbm.save, bijeen: dbm.bijeen,
    economischeBoekingEenmaal: dbm.economischeBoekingEenmaal, payBoekingenVoegToe: dbm.payBoekingenVoegToe, crypto,
    betaal: { AANBIEDER: 'simulatie' }, schoon: x => String(x || ''), vrijgave: require('../../scripts/lib/proefvrijgave').proefVrijgave(),
    keyVanCodenaam: () => null, sseToCustomer() {}, betaaldienstKosten: () => 0, betaalOpdrachten: op,
    findSupplier: () => db.data.suppliers[0] });
  const web = require('../../server/web'), app = web();
  app.use(dbm.postgresVerzoekMiddleware()); app.use(web.json());
  app.post('/begin', (_req, res) => { db.data.paySaldi = { 'partner:Z': 9000, 'extern:oplaad': -9000 }; dbm.save(); res.json({ ok: true }); });
  app.post('/uit', async (req, res) => {
    const r = await pay.partnerUitbetaal({ supplierCode: 'Z', idem: req.body.idem });
    if (req.body.weiger) return res.status(503).json({ error: 'proef: dit verzoek gaat niet door' });
    return res.status(r.status || 200).json(r);
  });
  const srv = await new Promise(k => { const s = app.listen(0, '127.0.0.1', () => k(s)); });
  const post = async (b, pad = '/uit') => { const r = await fetch('http://127.0.0.1:' + srv.address().port + pad, { method: 'POST',
    headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); return { status: r.status, body: await r.json() }; };
  const wacht = async fn => { for (let i = 0; i < 200; i++) { if (await fn()) return; await new Promise(k => setTimeout(k, 20)); } assert.fail('duurde te lang'); };

  // het beginsaldo langs een gewoon verzoek, zodat het op schijf staat
  assert.equal((await post({}, '/begin')).status, 200);
  assert.equal((await post({ idem: 'a', weiger: true })).status, 503);
  await new Promise(k => setTimeout(k, 200));
  assert.equal(gezien.length, 0, 'een verzoek dat niet vaststaat, belt de bank niet');
  assert.equal((await lees()).paySaldi['partner:Z'], 9000);

  const ja = await post({ idem: 'a' });
  assert.equal(ja.status, 200, JSON.stringify(ja.body));
  assert.ok(['GEBOEKT', 'INGEDIEND'].includes(ja.body.opdrachtStatus));
  const stand = async () => ((await lees()).betaalOpdrachten || []).find(x => x.id === ja.body.opdrachtId);
  await wacht(async () => { const o = await stand(); return o && o.status === 'INGEDIEND' && o.settlementRef === 'RAIL-1'; });
  assert.equal(gezien.length, 1);
  assert.ok(gezien[0].saldo < 9000, 'op het moment van bellen stond de afboeking al op schijf');
  assert.equal(gezien[0].rij && gezien[0].rij.ledgerRef.length > 0, true, 'en de opdracht ook');
  assert.ok(gezien[0].rij.beurt, 'met de beurt van dit proces');

  const weer = await post({ idem: 'a' });
  assert.equal(weer.body.opdrachtStatus, 'INGEDIEND', 'een herhaling leest de stand van nu');
  assert.equal(gezien.length, 1, 'en belt niet nog eens');
  assert.equal(dbm.postgresSchrijfStand().writeHealthy, true, 'de schrijfpoort bleef voor iedereen open');
  process.stdout.write(JSON.stringify({ ok: true }) + '\n', () => process.exit(0));
})().catch(e => { console.error(e.stack); process.exit(1); });
