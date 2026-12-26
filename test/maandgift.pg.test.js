/* ============================================================================
   DE MAANDGIFT OP EEN ECHTE POSTGRESQL.

   Waarom naast test/rtfos-gift-maand.test.js: in PostgreSQL landt werk waarop
   niet gewacht wordt in een dode kopie zodra de requestcommit sluit. In het
   geheugen ziet zo'n gift er goed uit; in productie is hij weg. Deze toets
   leest daarom alles terug via een TWEEDE verbinding en na een SIGKILL.

   GEZIEN ZAKKEN (22 december 2026): zonder `await` op de gift in
   kern/maandgift-haak.js, en zonder de rem `alleenSaldo` in kern/pay/dekking.js.
   Daarvoor moest de boeking in de proef echte tijd kosten en moest er een bank
   klaarstaan die een tekort dekt; zonder die twee slaagde hij met de fout erin.

   Kaartprovider en 30%-afdracht zijn synthetisch; dit is geen bewijs over een
   live betaaldienst.

   Draai los: DATABASE_URL=postgres://... node --test test/maandgift.pg.test.js
   ========================================================================== */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const crypto = require('node:crypto'), { fork } = require('node:child_process');
const url = process.env.DATABASE_URL || process.env.PG_URL;
const skip = require('./infra').vereist('pg', !!url, 'de maandgiftketen vereist echte PostgreSQL');

test('PG-maandgift: na een pastermijn staat de gift duurzaam vast, een keer, en zonder bijladen',
  { skip, timeout: 120000 }, async t => {
  const iso = await require('./lib/living-world-pg-database')(url);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-maandgift-pg-'));
  const { Pool } = require('../server/pgwire'), pool = new Pool({ connectionString: iso.url, max: 1 });
  const workers = [];
  const env = { ...process.env, DATABASE_URL: iso.url, PG_URL: '', RTG_STORE: 'postgres',
    REDIS_URL: '', RTG_ENC_KEY: '', RTG_KLOK: '', RTG_VAULT_KEY: crypto.randomBytes(32).toString('hex'),
    RTG_VAULT_RING: '', RTG_SECRET_KEY: crypto.randomBytes(32).toString('hex'),
    SMTP_URL: '', STRIPE_SECRET_KEY: '', MOLLIE_API_KEY: '', ADYEN_API_KEY: '' };
  async function start(naam, stand) {
    const child = fork(path.join(__dirname, 'fixtures/maandgift-pg.cjs'), [], { cwd: path.join(__dirname, '..'),
      env: { ...env, NODE_ENV: stand, RTG_DATA_DIR: path.join(tmp, naam) }, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
    workers.push(child); let log = '';
    child.stdout.on('data', b => { log += b; }); child.stderr.on('data', b => { log += b; });
    const m = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('PG-maandgift startte niet: ' + log)), 30000);
      child.once('exit', c => { clearTimeout(timer); reject(Error('PG-maandgift stopte (' + c + '): ' + log)); });
      child.once('message', x => { clearTimeout(timer); resolve(x); });
    });
    return { child, base: 'http://127.0.0.1:' + m.port, log: () => log };
  }
  const stop = child => (child.exitCode !== null || child.signalCode !== null) ? null
    : new Promise(r => { child.once('exit', r); child.kill('SIGKILL'); });
  let w;
  async function doe(actie, body = {}, mag = [200]) {
    const r = await fetch(w.base + '/' + actie, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
    const uit = await r.json();
    assert.ok(mag.includes(r.status), r.status + ' ' + actie + ': ' + JSON.stringify(uit) + w.log());
    return uit;
  }
  const inspectie = async () => (await fetch(w.base + '/inspectie')).json();
  // De onafhankelijke lezer: wat staat er ECHT in de database?
  async function lees() {
    const { rows } = await pool.query("SELECT key,val FROM kv WHERE key IN ('rtfos','paySaldi','contracten') AND NOT weg");
    const d = Object.fromEntries(rows.map(r => [r.key, JSON.parse(r.val)]));
    const gift = ((d.rtfos || {}).maandgiften || []).find(a => a.actief);
    return { d, gift, bronnen: (d.rtfos || {}).bronnen || [], saldi: d.paySaldi || {} };
  }
  /* Een volgende pastermijn: de ronde vraagt hem aan, de provider bevestigt, en
     het herstel wikkelt hem af. Precies een request per stap, zoals in het echt. */
  async function termijn(at, id) {
    await doe('klok', { at });
    assert.deepEqual((await doe('ronde')).fouten, []);
    await doe('provider/bevestig');
    assert.equal((await doe('herstel', { contractId: id })).status, 'ACTIEF');
  }
  let id, wie;
  try {
    w = await start('productie', 'production'); wie = await inspectie();
    const r = await doe('aanbod', { pas: 'rtg', frequentie: 'maand', idempotencyKey: crypto.randomUUID() }); id = r.contract.id;
    await doe('teken', { contractId: id, aanbodHash: r.contract.aanbod.hash, naam: 'PG maandgiftproef',
      akkoord: true, doorlopendeBetalingAkkoord: true });
    await doe('betaal', { contractId: id }); await doe('provider/bevestig');
    await doe('herstel', { contractId: id });
    await doe('gift/open'); await doe('saldo', { centen: 1500 });
    assert.equal((await doe('gift/zet', { euro: 12.5, stad: 'S1' })).maandgift.weg, 'pas');

    await t.test('productiestand, RTG Pay niet vrijgegeven: de termijn vervalt met een reden en er beweegt niets', async () => {
      await termijn('2026-12-13T10:00:00.000Z', id);
      const s = await lees(), i = await inspectie();
      assert.deepEqual(s.gift.termijnen.map(x => x.status), ['overgeslagen']);
      assert.match(s.gift.termijnen[0].reden, /niet aangeboden/);
      assert.equal(s.saldi[wie.lid], 1500); assert.equal(s.bronnen.length, 0); assert.equal(i.berichten.length, 1);
      assert.equal(s.d.contracten.find(c => c.id === id).status, 'ACTIEF', 'de pas merkt er niets van');
    });
    await stop(w.child); w = await start('vrijgegeven', 'test');
    await t.test('de gift staat na de termijn in de database: afspraak, saldo en bron samen', async () => {
      await termijn('2027-01-13T10:00:00.000Z', id);
      const s = await lees();
      assert.deepEqual(s.gift.termijnen.map(x => [x.status, x.centen]), [['overgeslagen', 1250], ['gegeven', 1250]]);
      assert.equal(s.saldi[wie.lid], 250); assert.equal(s.saldi[wie.rtf], 1250);
      assert.equal(s.bronnen.filter(b => b.soort === 'maandelijkse_donatie').length, 1);
    });
    await t.test('opnieuw afwikkelen, ook tegelijk, geeft niet nog eens', async () => {
      const uit = await Promise.all([1, 2, 3].map(() => doe('herstel', { contractId: id }, [200, 503])));
      assert.ok(uit.some(x => x.status === 'ACTIEF'), 'een gelijktijdig verzoek mag om een herhaling vragen, niet allemaal');
      const s = await lees();
      assert.equal(s.gift.termijnen.length, 2); assert.equal(s.saldi[wie.lid], 250); assert.equal(s.bronnen.length, 1);
    });
    await t.test('te weinig saldo: overgeslagen, niet bijgeladen, een bericht, en de pas loopt door', async () => {
      await termijn('2027-02-13T10:00:00.000Z', id);
      const s = await lees(), i = await inspectie();
      assert.deepEqual(s.gift.termijnen.map(x => x.status), ['overgeslagen', 'gegeven', 'overgeslagen']);
      assert.equal(s.saldi[wie.lid], 250); assert.equal(s.saldi[wie.rtf], 1250);
      assert.equal(i.bijgeladen, 0, 'geen poging om bij te laden'); assert.equal(i.berichten.length, 1);
      assert.equal(s.d.contracten.find(c => c.id === id).status, 'ACTIEF');
    });
    await t.test('na een SIGKILL leest een nieuwe server hetzelfde en haalt hij niets in', async () => {
      const voor = await lees(); await stop(w.child); w = await start('herstart', 'test');
      await doe('saldo', { centen: 5000 }); await doe('herstel', { contractId: id });
      const na = await lees();
      assert.deepEqual(na.gift, voor.gift); assert.equal(na.saldi[wie.lid], 5250);
    });
  } finally {
    for (const child of workers) await stop(child);
    await pool.end(); await iso.close(); fs.rmSync(tmp, { recursive: true, force: true });
  }
});
