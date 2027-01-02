'use strict';
/* Twee echte processen met eigen caches. Het journaal is een bevestigende
   fixture; deze proef kwalificeert de machtigingscommit, niet het audittransport. */
if (process.env.RTG_SERVICE_MACHTIGING_WORKER === '1') {
  const pg = require('../server/pg').maakPg({ url: process.env.DATABASE_URL,
    merge3: require('../server/db/merge').merge3, kluis: require('../server/kluis'), log: { warn() {} } });
  const db = { data: {}, writable: true }, crypto = require('node:crypto');
  let geschreven = Promise.resolve();
  const save = () => { geschreven = geschreven.then(() => pg.flush(db.data, true)); geschreven.catch(() => {}); };
  const zaken = require('../server/kern/service/zaak')({ db, save, crypto });
  const machtiging = require('../server/kern/service/machtiging')({ db, save, crypto, zaken,
    inzagelog: { noteerVast: async () => ({ ok: true }) },
    bewerkCollectie: (s, w, opties) => pg.bewerkCollectie(s, db.data, w, null, opties) });
  process.on('message', async m => {
    try {
      let uit;
      if (m.op === 'schema') uit = await pg.schema();
      if (m.op === 'laad') { db.data = await pg.laadAlles(); uit = true; }
      if (m.op === 'verleen') {
        const z = zaken.open({ melder: 'zaak-X', onderwerp: 'zaak', titel: 'Werkruimte reageert niet' }).zaak;
        await geschreven;
        uit = await machtiging.verleen({ zaakId: z.id, mens: 'nadia', reden: 'De werkruimte reageert niet sinds gisteren',
          capabilities: ['organisatie.stand'], bevestigd: ['organisatie.stand'] });
      }
      if (m.op === 'mag') uit = await machtiging.magNu(m.id, 'organisatie.stand', { zaakId: m.zaak, mens: 'nadia' });
      if (m.op === 'intrek') uit = await machtiging.trekIn(m.id, { door: 'nadia' });
      if (m.op === 'snapshot') uit = machtiging.vind(m.id);
      if (m.op === 'sluit') { await pg.sluit(); process.send({ n: m.n, uit: true }, () => process.disconnect()); return; }
      await geschreven;
      process.send({ n: m.n, uit });
    } catch (e) { process.send({ n: m.n, fout: e.message }); }
  });
} else {
  const test = require('node:test'), assert = require('node:assert/strict'), { fork } = require('node:child_process');
  const url = process.env.DATABASE_URL || process.env.PG_URL;
  require('./infra').verplicht('pg', !!url, 'Servicemachtiging vereist echte PostgreSQL');
  test('servicemachtiging herleest intrekking en bevestigt opslag vóór operationele vrijgave', { timeout: 60000 }, async t => {
    const iso = await require('./lib/living-world-pg-database')(url), workers = [];
    function worker() {
      const p = fork(__filename, [], { env: { ...process.env, DATABASE_URL: iso.url, RTG_SERVICE_MACHTIGING_WORKER: '1' },
        stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
      const wacht = new Map(); let teller = 0;
      p.stderr.on('data', () => {});
      p.on('message', m => {
        const x = wacht.get(m.n); if (!x) return;
        wacht.delete(m.n); clearTimeout(x.grens);
        m.fout ? x.reject(Error(m.fout)) : x.resolve(m.uit);
      });
      p.on('exit', () => { for (const x of wacht.values()) { clearTimeout(x.grens); x.reject(Error('Serviceworker gesloten')); } wacht.clear(); });
      const call = (op, body = {}) => new Promise((resolve, reject) => {
        const n = ++teller, grens = setTimeout(() => { wacht.delete(n); reject(Error('Serviceworker antwoordt niet')); }, 15000);
        wacht.set(n, { resolve, reject, grens }); p.send({ n, op, ...body });
      });
      const w = { p, call }; workers.push(w); return w;
    }
    const a = worker(), b = worker();
    const pg = require('../server/pg').maakPg({ url: iso.url, merge3: require('../server/db/merge').merge3,
      kluis: require('../server/kluis'), log: { warn() {} } });
    try {
      await a.call('schema');
      await t.test('een achterlopende procescache heropent geen ingetrokken machtiging', async () => {
        const v = await a.call('verleen'), m = v.machtiging;
        assert.ok(v.ok); await b.call('laad');
        assert.equal((await b.call('mag', { id: m.id, zaak: m.zaak })).mag, true);
        assert.equal((await a.call('intrek', { id: m.id })).ok, true);
        assert.equal((await b.call('snapshot', { id: m.id })).ingetrokken, false, 'de proef begint echt met een oude cache');
        assert.equal((await b.call('mag', { id: m.id, zaak: m.zaak })).mag, false);
        const c = worker(); await c.call('laad');
        assert.equal((await c.call('mag', { id: m.id, zaak: m.zaak })).mag, false, 'ook na herstart blijft toegang dicht');
      });
      await t.test('een al wachtende inzage passeert de eerdere intrekking niet', async () => {
        const m = (await a.call('verleen')).machtiging;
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
          assert.fail('De echte processen bereikten de gedeelde machtigingsgrens niet');
        }
        try {
          await slot.query('BEGIN');
          await slot.query('SELECT pg_advisory_xact_lock(hashtext($1)::bigint)', ['serviceMachtigingen']);
          intrekking = a.call('intrek', { id: m.id }); intrekking.catch(() => {});
          await wachtOpAantal(1);
          inzage = b.call('mag', { id: m.id, zaak: m.zaak }); inzage.catch(() => {});
          await wachtOpAantal(2);
          await slot.query('COMMIT');
          assert.equal((await intrekking).ok, true);
          assert.equal((await inzage).mag, false);
        } finally {
          await slot.query('ROLLBACK'); slot.release();
          await Promise.allSettled([intrekking, inzage].filter(Boolean));
        }
      });
      await t.test('een mislukte duurzame opslag geeft geen toestemming terug', async () => {
        const v = await a.call('verleen'), m = v.machtiging;
        await b.call('laad');
        const voor = (await pg.laadAlles()).serviceMachtigingen.find(x => x.id === m.id).gebruikt.length;
        await pg.pool.query("CREATE FUNCTION service_commit_stuk() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.key = 'serviceMachtigingen' THEN RAISE EXCEPTION 'synthetische servicecommitfout'; END IF; RETURN NEW; END $$");
        await pg.pool.query('CREATE CONSTRAINT TRIGGER service_commit_stuk AFTER INSERT OR UPDATE ON kv DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION service_commit_stuk()');
        try {
          await assert.rejects(b.call('mag', { id: m.id, zaak: m.zaak }), /synthetische servicecommitfout/);
          assert.equal((await pg.laadAlles()).serviceMachtigingen.find(x => x.id === m.id).gebruikt.length, voor);
        } finally { await pg.pool.query('DROP TRIGGER service_commit_stuk ON kv'); }
        assert.equal((await a.call('mag', { id: m.id, zaak: m.zaak })).mag, true);
      });
    } finally {
      for (const w of workers) {
        if (w.p.exitCode !== null || w.p.signalCode !== null) continue;
        try { await w.call('sluit'); } catch { w.p.kill(); }
      }
      await pg.sluit(); await iso.close();
    }
  });
}
