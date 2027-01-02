'use strict';
// Twee onafhankelijke processen. Kluis en journaal zijn synthetische fixtures.
if (process.env.RTG_METIER_PROEF_WORKER === '1') {
  const pg = require('../server/pg').maakPg({ url: process.env.DATABASE_URL,
    merge3: require('../server/db/merge').merge3, kluis: require('../server/kluis'), log: { warn() {} } });
  const db = { data: {}, writable: true }; let geschreven = Promise.resolve();
  const save = () => { geschreven = geschreven.then(() => pg.flush(db.data, true)); geschreven.catch(() => {}); };
  const bewijs = require('../server/kern/metier/bewijs')({ db, save,
    bewerkCollectie: (s, w, o) => pg.bewerkCollectie(s, db.data, w, null, o),
    findSupplier: () => ({ name: 'Zaak' }), keyVanCodenaam: async () => ({ key: 'user-1', codename: 'Valk' }),
    accounts: { getUserById: () => ({ id: 1 }), realNameOf: () => 'SYNTHETISCHE-PRIVE-NAAM' },
    inzagelog: { noteerVast: async () => { if (pauze) { process.send({ audit: true }); await pauze; } return { ok: true }; } } });
  let pauze, hervat;
  process.on('message', async m => {
    try {
      let uit;
      if (m.op === 'pauze') { pauze = new Promise(r => { hervat = r; }); uit = true; }
      if (m.op === 'hervat') { const klaar = hervat; pauze = null; klaar(); uit = true; }
      if (m.op === 'schema') uit = await pg.schema();
      if (m.op === 'laad') { db.data = await pg.laadAlles(); uit = true; }
      if (m.op === 'verleen') uit = await bewijs.geefVrij('user-1', 'ZAAK', 'Sollicitatie');
      if (m.op === 'intrek') uit = await bewijs.trekIn('user-1', 'ZAAK');
      if (m.op === 'naam') uit = await bewijs.naamVoorZaak('ZAAK', 'Valk', { authority: () => true });
      if (m.op === 'snapshot') uit = bewijs.magKijken('user-1', 'ZAAK');
      if (m.op === 'sluit') { await pg.sluit(); process.send({ n: m.n, uit: true }, () => process.disconnect()); return; }
      await geschreven; process.send({ n: m.n, uit });
    } catch (e) { process.send({ n: m.n, fout: e.message }); }
  });
} else {
  const test = require('node:test'), assert = require('node:assert/strict'), { fork } = require('node:child_process');
  const url = process.env.DATABASE_URL || process.env.PG_URL;
  require('./infra').verplicht('pg', !!url, 'Métier-intrekking vereist echte PostgreSQL');
  test('een ingetrokken werkgeversnaam blijft dicht voor een achterlopende procescache', { timeout: 60000 }, async t => {
    const iso = await require('./lib/living-world-pg-database')(url), workers = [];
    function worker() {
      const p = fork(__filename, [], { env: { ...process.env, DATABASE_URL: iso.url, RTG_METIER_PROEF_WORKER: '1' }, stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
      const wacht = new Map(); let teller = 0, audit;
      const wachtAudit = () => new Promise(r => { audit = r; });
      p.stderr.on('data', () => {});
      p.on('message', m => { if (m.audit) { audit(); return; } const x = wacht.get(m.n); if (!x) return; wacht.delete(m.n); clearTimeout(x.grens); m.fout ? x.reject(Error(m.fout)) : x.resolve(m.uit); });
      p.on('exit', () => { for (const x of wacht.values()) { clearTimeout(x.grens); x.reject(Error('Worker gesloten')); } wacht.clear(); });
      const call = (op) => new Promise((resolve, reject) => {
        const n = ++teller, grens = setTimeout(() => { wacht.delete(n); reject(Error('Worker antwoordt niet')); }, 15000);
        wacht.set(n, { resolve, reject, grens }); p.send({ n, op });
      });
      const w = { p, call, wachtAudit }; workers.push(w); return w;
    }
    const a = worker(), b = worker();
    const pg = require('../server/pg').maakPg({ url: iso.url, merge3: require('../server/db/merge').merge3,
      kluis: require('../server/kluis'), log: { warn() {} } });
    try {
      await a.call('schema'); assert.equal((await a.call('verleen')).ok, true); await b.call('laad');
      assert.equal((await b.call('naam')).status, 200);
      assert.equal((await a.call('intrek')).ok, true);
      assert.equal(await b.call('snapshot'), true, 'de test heeft werkelijk een oude cache');
      const r = await b.call('naam');
      assert.equal(r.status, 403); assert.doesNotMatch(JSON.stringify(r), /SYNTHETISCHE-PRIVE-NAAM/);
      const c = worker(); await c.call('laad');
      assert.equal((await c.call('naam')).status, 403, 'intrekking blijft na herstart dicht');
      for (const opnieuw of [false, true]) await t.test('intrekken tijdens audit, herverlening=' + opnieuw, async () => {
        await a.call('verleen'); await b.call('pauze');
        const audit = b.wachtAudit(), bezig = b.call('naam');
        await audit; await a.call('intrek');
        if (opnieuw) await a.call('verleen');
        await b.call('hervat');
        const antwoord = await bezig;
        assert.equal(antwoord.status, 403); assert.equal(antwoord.naam, undefined);
      });
      await t.test('een al wachtende inzage passeert de eerdere intrekking niet', async () => {
        await a.call('verleen');
        await b.call('laad');
        const slot = await pg.pool.connect();
        let intrekking, inzage;
        async function wachtOpAantal(aantal) {
          const einde = Date.now() + 5000;
          while (Date.now() < einde) {
            const r = await pg.pool.query(`SELECT count(*)::int AS n FROM pg_locks
              WHERE locktype = 'advisory' AND NOT granted
              AND database = (SELECT oid FROM pg_database WHERE datname = current_database())`);
            if (r.rows[0].n >= aantal) return;
            await new Promise(resolve => setTimeout(resolve, 10));
          }
          assert.fail('De echte processen bereikten de gedeelde naamtoestemmingsgrens niet');
        }
        try {
          await slot.query('BEGIN');
          await slot.query('SELECT pg_advisory_xact_lock(hashtext($1)::bigint)', ['metier']);
          intrekking = a.call('intrek'); intrekking.catch(() => {});
          await wachtOpAantal(1);
          inzage = b.call('naam'); inzage.catch(() => {});
          await wachtOpAantal(2);
          await slot.query('COMMIT');
          assert.equal((await intrekking).ok, true);
          assert.equal((await inzage).status, 403);
        } finally {
          await slot.query('ROLLBACK'); slot.release();
          await Promise.allSettled([intrekking, inzage].filter(Boolean));
        }
      });
      await t.test('commitfout bevestigt geen intrekking of naamuitgifte', async () => {
        await a.call('verleen');
        const voor = (await pg.laadAlles()).metier;
        await pg.pool.query("CREATE FUNCTION metier_commit_stuk() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.key = 'metier' THEN RAISE EXCEPTION 'synthetische metiercommitfout'; END IF; RETURN NEW; END $$");
        await pg.pool.query('CREATE CONSTRAINT TRIGGER metier_commit_stuk AFTER INSERT OR UPDATE ON kv DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION metier_commit_stuk()');
        try {
          await assert.rejects(a.call('intrek'), /synthetische metiercommitfout/);
          await assert.rejects(b.call('naam'), /synthetische metiercommitfout/);
          assert.deepEqual((await pg.laadAlles()).metier, voor, 'geen half auditspoor of intrekking');
        } finally { await pg.pool.query('DROP TRIGGER metier_commit_stuk ON kv'); }
        assert.equal((await b.call('naam')).status, 200);
        assert.doesNotMatch(JSON.stringify((await pg.laadAlles()).metier), /SYNTHETISCHE-PRIVE-NAAM/);
      });
    } finally {
      for (const w of workers) { try { await w.call('sluit'); } catch { w.p.kill(); } }
      await pg.sluit(); await iso.close();
    }
  });
}
