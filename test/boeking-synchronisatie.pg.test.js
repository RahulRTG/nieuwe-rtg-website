/* Echte PostgreSQL in een eigen database, per geval twee verse opslagmotoren.
   Alleen schrijflanen en poll: geen request-, geldrail-, crash- of
   capaciteitsbewijs. Lokale mutaties tijdens COMMIT worden gecontroleerd
   ingevoegd nadat de echte server COMMIT heeft bevestigd; SQL blijft echt. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const url = process.env.DATABASE_URL || process.env.PG_URL;
require('./infra').verplicht('pg', !!url, 'boekingen-synchronisatie vereist echte geïsoleerde PostgreSQL');
const kopie = v => JSON.parse(JSON.stringify(v));
const rij = (ref, extra = {}) => ({ ref, status: 'aangevraagd', paid: false,
  wanneer: '2027-01-04 09:00', ...extra });
const conflict = { code: 'BOEKING_MERGE_CONFLICT' };

/* Observeert de echte verbinding; alleen de naQuery-haak bepaalt wanneer een
   gewone lokale mutatie optreedt. Geen nagebootste queryresultaten of commit. */
function observeer(pg, naQuery = () => {}) {
  const connect = pg.pool.connect, calls = [];
  pg.pool.connect = async function (...args) {
    const c = await connect.apply(this, args), query = c.query, release = c.release;
    c.query = async function (sql, ...rest) {
      calls.push(String(sql));
      const antwoord = await query.call(this, sql, ...rest);
      naQuery(String(sql)); return antwoord;
    };
    c.release = function (...rest) { c.query = query; c.release = release; return release.apply(this, rest); };
    return c;
  };
  return { calls, stop() { pg.pool.connect = connect; } };
}

test('PG-boekingsynchronisatie: hele rijen en bevestigde publicatie', { timeout: 60000 }, async t => {
  const iso = await require('./lib/living-world-pg-database')(url);
  const { maakPg } = require('../server/pg'), { merge3 } = require('../server/db/merge');
  const kluis = require('../server/kluis');
  async function proef(werk, bekendeBasis = true) {
    const nieuw = () => maakPg({ url: iso.url, merge3, kluis, log: { warn() {} } });
    const a = nieuw(), b = nieuw(), basis = [rij('A'), rij('B')];
    const ruw = async () => (await a.pool.query(
      "SELECT val,ver,weg,bijgewerkt::text FROM kv WHERE key='boekingen'")).rows[0];
    const lees = async () => { const r = await ruw(); return r && !r.weg ? JSON.parse(kluis.ontsleutel(r.val)) : undefined; };
    const lokaal = (pg, data) => kopie({ data, json: [...pg._staat.laatsteJson], versies: [...pg._staat.toegepast] });
    async function cacheIsBron(pg, data) {
      const r = await ruw(); assert.ok(r && !r.weg);
      const json = kluis.ontsleutel(r.val);
      assert.equal(pg._staat.toegepast.get('boekingen'), Number(r.ver));
      assert.equal(pg._staat.laatsteJson.get('boekingen'), json);
      assert.deepEqual(data.boekingen, JSON.parse(json));
    }
    try {
      await a.schema(); await a.pool.query('TRUNCATE kv');
      await a.pool.query("INSERT INTO kv(key,val,ver) VALUES('boekingen',$1,nextval('kv_ver_seq'))",
        [kluis.versleutel(JSON.stringify(basis))]);
      const dataA = await a.laadAlles(), dataB = bekendeBasis ? await b.laadAlles() : {};
      if (bekendeBasis) assert.deepEqual(dataB, dataA);
      else assert.equal(b._staat.laatsteJson.size, 0);
      await werk({ a, b, dataA, dataB, basis, ruw, lees, lokaal, cacheIsBron });
    } finally { await Promise.allSettled([a.sluit(), b.sluit()]); }
  }
  try {
    await t.test('stale flush weigert een andere toestand van dezelfde ref vóór schrijven', () => proef(async p => {
      const { a, b, dataA, dataB, ruw, lokaal } = p;
      dataA.boekingen[0].paid = true; await a.flush(dataA, true);
      dataB.boekingen[0].status = 'geannuleerd';
      const bronVoor = await ruw(), lokaalVoor = lokaal(b, dataB), waarnemer = observeer(b);
      try {
        await assert.rejects(b.flush(dataB, true), conflict);
        assert.deepEqual(await ruw(), bronVoor); assert.deepEqual(lokaal(b, dataB), lokaalVoor);
        assert.equal(waarnemer.calls.some(sql => /INSERT INTO|nextval|pg_notify|^COMMIT$/.test(sql)), false);
        assert.equal(waarnemer.calls.filter(sql => sql === 'ROLLBACK').length, 1);
      } finally { waarnemer.stop(); }
    }));

    await t.test('onafhankelijke refs blijven na twee echte schrijvers geheel behouden', () => proef(async p => {
      const { a, b, dataA, dataB, lees, cacheIsBron } = p;
      dataA.boekingen[1].paid = true; await a.flush(dataA, true);
      dataB.boekingen[0].notitie = 'eigen wijziging';
      const verwacht = [kopie(dataB.boekingen[0]), kopie(dataA.boekingen[1])];
      assert.equal(await b.flush(dataB, true), 1);
      assert.deepEqual(await lees(), verwacht); await cacheIsBron(b, dataB);
      assert.equal(dataA.boekingen[0].notitie, undefined, 'A is bewust niet gepolld');
    }));

    await t.test('tweede remote wijziging na poll gebruikt de nieuwe basis; eigen ref blijft vuil tot flush', () => proef(async p => {
      const { a, b, dataA, dataB, lees, cacheIsBron } = p;
      dataB.boekingen[0].notitie = 'lokale notitie'; const eigen = kopie(dataB.boekingen[0]);
      dataA.boekingen[1].paid = true; await a.flush(dataA, true);
      await b.haalNieuwer(dataB);
      assert.deepEqual(dataB.boekingen, [eigen, dataA.boekingen[1]]);
      assert.equal(b._staat.laatsteJson.get('boekingen'), JSON.stringify(dataA.boekingen));
      dataA.boekingen[1].status = 'afgerond'; await a.flush(dataA, true);
      await b.haalNieuwer(dataB);
      assert.deepEqual(dataB.boekingen, [eigen, dataA.boekingen[1]]);
      assert.equal(b._staat.laatsteJson.get('boekingen'), JSON.stringify(dataA.boekingen));
      assert.equal(b._staat.toegepast.get('boekingen'), a._staat.toegepast.get('boekingen'));
      assert.notEqual(JSON.stringify(dataB.boekingen), b._staat.laatsteJson.get('boekingen'));
      await b.flush(dataB, true);
      assert.deepEqual(await lees(), [eigen, dataA.boekingen[1]]); await cacheIsBron(b, dataB);
    }));

    await t.test('conflicterende poll verandert lokale rij, cache en fysieke bron niet', () => proef(async p => {
      const { a, b, dataA, dataB, lokaal, ruw } = p;
      dataA.boekingen[0].paid = true; await a.flush(dataA, true);
      dataB.boekingen[0].status = 'geannuleerd';
      const voor = lokaal(b, dataB), fysiek = await ruw();
      await assert.rejects(b.haalNieuwer(dataB), conflict);
      assert.deepEqual(lokaal(b, dataB), voor); assert.deepEqual(await ruw(), fysiek);
    }));

    await t.test('echte SQL-fout rolt samengestelde flush terug; retry bewaart beide refs', () => proef(async p => {
      const { a, b, dataA, dataB, lokaal, ruw, lees, cacheIsBron } = p;
      dataA.boekingen[1].paid = true; await a.flush(dataA, true);
      dataB.boekingen[0].notitie = 'eigen wijziging';
      const verwacht = [kopie(dataB.boekingen[0]), kopie(dataA.boekingen[1])];
      const voor = lokaal(b, dataB), fysiek = await ruw();
      await a.pool.query(`CREATE FUNCTION boekingsync_weiger() RETURNS trigger AS $$
        BEGIN RAISE EXCEPTION 'boekingsync write bewust geweigerd'; END $$ LANGUAGE plpgsql`);
      await a.pool.query(`CREATE TRIGGER boekingsync_fout BEFORE INSERT OR UPDATE ON kv
        FOR EACH ROW WHEN (NEW.key='boekingen') EXECUTE FUNCTION boekingsync_weiger()`);
      try {
        await assert.rejects(b.flush(dataB, true), /boekingsync write bewust geweigerd/);
        assert.deepEqual(await ruw(), fysiek); assert.deepEqual(lokaal(b, dataB), voor);
      } finally { await a.pool.query('DROP TRIGGER boekingsync_fout ON kv'); }
      await b.flush(dataB, true);
      assert.deepEqual(await lees(), verwacht); await cacheIsBron(b, dataB);
    }));

    await t.test('onafhankelijke late RAM-ref overleeft een echte commit en blijft afzonderlijk openstaand', () => proef(async p => {
      const { a, b, dataA, dataB, lees, cacheIsBron } = p;
      dataA.boekingen[1].paid = true; await a.flush(dataA, true);
      dataB.boekingen[0].notitie = 'eigen wijziging';
      const commit = [kopie(dataB.boekingen[0]), kopie(dataA.boekingen[1])], later = rij('LATER');
      const waarnemer = observeer(b, sql => { if (sql === 'COMMIT') dataB.boekingen.unshift(later); });
      try { await b.flush(dataB, true); } finally { waarnemer.stop(); }
      assert.deepEqual(await lees(), commit);
      assert.equal(b._staat.laatsteJson.get('boekingen'), JSON.stringify(commit));
      assert.deepEqual(dataB.boekingen, [later, ...commit]);
      await b.flush(dataB, true);
      assert.deepEqual(await lees(), [later, ...commit]); await cacheIsBron(b, dataB);
    }));

    await t.test('publicatieconflict na bevestigde COMMIT blokkeert nieuwe SQL tot volledige herlaad', () => proef(async p => {
      const { a, b, dataA, dataB, basis, lees, ruw } = p;
      const basisVersie = b._staat.toegepast.get('boekingen');
      dataA.boekingen[1].paid = true; await a.flush(dataA, true);
      dataB.boekingen[0].notitie = 'eigen wijziging';
      const commit = [kopie(dataB.boekingen[0]), kopie(dataA.boekingen[1])];
      let ingevoegd = false;
      const waarnemer = observeer(b, sql => {
        if (sql === 'COMMIT' && !ingevoegd) { ingevoegd = true; dataB.boekingen[1].status = 'geannuleerd'; }
      });
      try {
        await assert.rejects(b.flush(dataB, true), conflict);
        assert.equal(ingevoegd, true); assert.deepEqual(await lees(), commit);
        assert.equal(waarnemer.calls.at(-1), 'COMMIT', 'een geslaagde commit krijgt geen schijnrollback');
        assert.equal(dataB.boekingen[1].status, 'geannuleerd');
        assert.equal(b._staat.laatsteJson.get('boekingen'), JSON.stringify(basis));
        assert.equal(b._staat.toegepast.get('boekingen'), basisVersie);
        const vast = await ruw(), aantal = waarnemer.calls.length;
        await assert.rejects(b.flush(dataB, true), conflict);
        assert.equal(waarnemer.calls.length, aantal); assert.deepEqual(await ruw(), vast);
        // De bestaande volledige herlaad levert data én beide cachekaarten.
        // Alleen die autoritatieve stand gebruiken we vervolgens opnieuw.
        const herladen = await b.laadAlles(), naLezen = waarnemer.calls.length;
        assert.deepEqual(herladen.boekingen, commit);
        assert.equal(await b.flush(herladen, true), 0);
        assert.equal(waarnemer.calls.length, naLezen, 'alleen de hangende publicatie verdwijnt, zonder SQL');
        herladen.boekingen[0].notitie = 'na herladen';
        await b.flush(herladen, true);
        assert.deepEqual(await lees(), [{ ...commit[0], notitie: 'na herladen' }, commit[1]]);
        assert.equal(waarnemer.calls.filter(sql => sql === 'COMMIT').length, 2);
      } finally { waarnemer.stop(); }
    }));

    await t.test('verse grafsteen wordt door poll en flush behouden zonder oude boekingen terug te plaatsen', async () => {
      for (const pad of ['poll', 'flush']) await proef(async p => {
        const { a, b, dataB, ruw } = p;
        dataB.boekingen[0].paid = true; assert.equal(await a.wisCollectie('boekingen'), true);
        const grafsteen = await ruw(); assert.equal(grafsteen.weg, true);
        if (pad === 'poll') await b.haalNieuwer(dataB); else await b.flush(dataB, true);
        assert.equal(Object.hasOwn(dataB, 'boekingen'), false);
        assert.equal(b._staat.laatsteJson.has('boekingen'), false);
        assert.equal(b._staat.toegepast.get('boekingen'), Number(grafsteen.ver));
        assert.deepEqual(await ruw(), grafsteen);
      });
    });

    await t.test('instance zonder cachebasis behoudt DB-keuze bij poll en onafhankelijke refs bij flush', async () => {
      for (const pad of ['poll', 'flush']) await proef(async p => {
        const { b, dataB, basis, ruw, lees, cacheIsBron } = p;
        dataB.boekingen = [rij('LOKAAL')]; const voor = await ruw();
        if (pad === 'poll') {
          await b.haalNieuwer(dataB);
          assert.deepEqual(dataB.boekingen, basis, 'bestaand beleid: onbekende oude RAM is geen mergebasis');
          assert.deepEqual(await ruw(), voor);
        } else {
          await b.flush(dataB, true);
          assert.deepEqual(await lees(), [rij('LOKAAL'), ...basis]);
        }
        await cacheIsBron(b, dataB);
      }, false);
    });
  } finally { await iso.close(); }
});
