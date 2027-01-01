'use strict';
/* PG-poort; geen HTTP- of crashproef. */
const test = require('node:test'), assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const url = process.env.DATABASE_URL || process.env.PG_URL;
const skip = require('./infra').vereist('pg', !!url, 'meervoudige collectietransactie vereist PG');
const kopie = v => JSON.parse(JSON.stringify(v));

test('getypeerde collectiepoort: PG-atomiciteit en versheid',
{ skip, timeout: 60000 }, async t => {
const iso = await require('./lib/living-world-pg-database')(url), instanties = [];
const { maakPg } = require('../server/pg'), { merge3 } = require('../server/db/merge');
const kluis = require('../server/kluis'), keten = require('../server/lib/keten');
function nieuw() {
  const pg = maakPg({ url: iso.url, merge3, kluis, log: { warn() {} } });
  instanties.push(pg); return pg;
}
const a = nieuw(), b = nieuw(), dataA = {}, dataB = {};
const type = { aanvragen: 'lijst', ontvangsten: 'kaart' }, idem = randomUUID(); let creaties = 0;
const ontvangst = { id: 'ontvangst-1', aanvraagId: 'aanvraag-1', at: '2026-10-22T12:00:00.000Z' };
function eenmaal(w) {
  assert.ok(Array.isArray(w.aanvragen));
  assert.equal(Array.isArray(w.ontvangsten), false);
  if (w.ontvangsten[idem]) return kopie(w.ontvangsten[idem]);
  assert.deepEqual(w.aanvragen, []); assert.deepEqual(w.ontvangsten, {});
  creaties++;
  w.aanvragen.push({ id: ontvangst.aanvraagId });
  w.ontvangsten[idem] = kopie(ontvangst); return kopie(ontvangst);
}
const ruw = async keys => (await a.pool.query(
  `SELECT key,val,ver,weg FROM kv WHERE key IN (${keys.map((_, i) => '$' + (i + 1))}) ORDER BY key`, keys)).rows;
async function lees(k) {
  const [r] = await ruw([k]); return r && !r.weg ? JSON.parse(kluis.ontsleutel(r.val)) : undefined;
}
const lokaal = (pg, data) => kopie({ data, toegepast: [...pg._staat.toegepast], json: [...pg._staat.laatsteJson] });
async function zet(k, v) {
  await a.pool.query(`INSERT INTO kv(key,val,ver) VALUES($1,$2,nextval('kv_ver_seq'))
    ON CONFLICT(key) DO UPDATE SET val=EXCLUDED.val,ver=EXCLUDED.ver,weg=false`,
  [k, kluis.versleutel(JSON.stringify(v))]);
}
async function wisTrigger() { await a.pool.query('DROP TRIGGER IF EXISTS meervoudig_fout ON kv'); }
try {
  await a.schema();
  assert.equal((await a.pool.query('SELECT key FROM kv')).rows.length, 0);

  await t.test('een vaste collectie geeft op twee instanties dezelfde rijen en levende stand als het gewone type', async () => {
    const vast = { vRegels: 'vastelijst', vKaart: 'vastekaart' }, los = { gRegels: 'lijst', gKaart: 'kaart' };
    const r = i => ({ id: 'r' + i, n: i, diep: [i, null, { t: 'é"' + i }] });
    const live = [{}, {}], pgs = [a, b];
    const gelijk = (x, y, wat) => assert.equal(JSON.stringify(x), JSON.stringify(y), wat);
    for (let i = 0; i < 40; i++) {
      const wie = i % 5 === 4 ? 1 : 0, pg = pgs[wie], d = live[wie];
      const stap = (l, k) => {
        if (i % 4 === 3 && l.length) l[0] = { ...kopie(l[0]), n: -i }; else l.unshift(r(i));
        k['k' + (i % 7)] = r(i); if (i % 6 === 5) delete k['k' + (i % 3)];
        return l.length;
      };
      if (i % 9 === 8 && d.vRegels) for (const v of ['vRegels', 'gRegels']) d[v][0].lokaal = i;
      const p = [pg.bewerkCollectie(vast, d, w => stap(w.vRegels, w.vKaart), null, { duurzaam: true }),
        pg.bewerkCollectie(los, d, w => stap(w.gRegels, w.gKaart), null, { duurzaam: true })];
      const [x, y] = await Promise.all(p);
      assert.equal(x, y);
      gelijk(await lees('vRegels'), await lees('gRegels'), 'rij ' + i); gelijk(await lees('vKaart'), await lees('gKaart'), 'kaart ' + i);
      gelijk(d.vRegels, d.gRegels, 'live ' + i); gelijk(d.vKaart, d.gKaart, 'livekaart ' + i);
    }
    // Lokaal werk terwijl de database bezig is, blijft staan: de publicatie kijkt opnieuw.
    const d = live[0], bezig = a.bewerkCollectie(vast, d, w => { w.vRegels.unshift(r(900)); }, null, { duurzaam: true });
    d.vRegels.push(r(901)); await bezig;
    assert.deepEqual([d.vRegels.some(x => x.id === 'r900'), d.vRegels.some(x => x.id === 'r901')], [true, true]);
    const voor = await ruw(Object.keys(vast));
    await assert.rejects(a.bewerkCollectie(vast, d, w => { w.vRegels[1].n = 5; }, null, { duurzaam: true }), TypeError);
    assert.deepEqual(await ruw(Object.keys(vast)), voor);
    d.vRegels[0].n = 1; // de levende stand is nooit bevroren
  });

  await t.test('duurzame optie overschrijft async sessiebeleid en herbevestigt bestaande ontvangsten', async () => {
    const connect = a.pool.connect.bind(a.pool), data = {}, type = { duurzaamProef: 'kaart' };
    let instellingen = [];
    a.pool.connect = async () => {
      const client = await connect();
      await client.query('SET synchronous_commit = off');
      const query = client.query.bind(client), release = client.release.bind(client);
      client.query = async (...args) => {
        const uit = await query(...args);
        if (String(args[0]).startsWith('SELECT current_setting')) instellingen.push(uit.rows[0]);
        return uit;
      };
      client.release = (...args) => { client.query = query; client.release = release; return release(...args); };
      return client;
    };
    try {
      const werk = s => { if (!s.duurzaamProef.id) s.duurzaamProef.id = 'ontvangst'; return s.duurzaamProef.id; };
      assert.equal(await a.bewerkCollectie(type, data, werk, null, { duurzaam: true }), 'ontvangst');
      const eerste = (await ruw(['duurzaamProef']))[0];
      assert.equal(await a.bewerkCollectie(type, data, werk, null, { duurzaam: true }), 'ontvangst');
      const tweede = (await ruw(['duurzaamProef']))[0];
      assert.ok(Number(tweede.ver) > Number(eerste.ver), 'no-op bevestigt door een eigen WAL-schrijving');
      assert.equal(kluis.ontsleutel(tweede.val), kluis.ontsleutel(eerste.val));
      assert.deepEqual(instellingen, [{ commit: 'on', fsync: 'on', pages: 'on' }, { commit: 'on', fsync: 'on', pages: 'on' }]);
      await assert.rejects(a.bewerkCollectie(type, data, s => { s.duurzaamProef.id = 'fout'; throw Error('callback'); }, null, { duurzaam: true }), /callback/);
      assert.equal(data.duurzaamProef.id, 'ontvangst');
      assert.equal((await lees('duurzaamProef')).id, 'ontvangst');
    } finally { a.pool.connect = connect; }
  });

  await t.test('race: lege containers, één creatie en ontvangst', async () => {
    const slot = await a.pool.connect(); let lopend, gewacht = false;
    try {
      await slot.query('BEGIN');
      await slot.query('SELECT pg_advisory_xact_lock(hashtext($1)::bigint)', ['aanvragen']);
      lopend = Promise.allSettled([
        a.bewerkCollectie(type, dataA, eenmaal), b.bewerkCollectie(type, dataB, eenmaal)
      ]);
      const einde = Date.now() + 5000;
      while (Date.now() < einde) {
        const q = await a.pool.query(`SELECT count(*)::int AS n FROM pg_locks
          WHERE locktype='advisory' AND NOT granted
          AND database=(SELECT oid FROM pg_database WHERE datname=current_database())`);
        if (q.rows[0].n >= 2) { gewacht = true; break; }
        await new Promise(resolve => setTimeout(resolve, 10));
      }
    } finally { await slot.query('ROLLBACK'); slot.release(); }
    const uit = await lopend;
    for (const r of uit) {
      assert.equal(r.status, 'fulfilled', r.reason && r.reason.stack);
      assert.deepEqual(r.value, ontvangst);
    }
    assert.equal(gewacht, true, 'beide transacties wachtten op het PG-slot');
    assert.equal(creaties, 1);
    assert.deepEqual(await lees('aanvragen'), [{ id: ontvangst.aanvraagId }]);
    assert.deepEqual(await lees('ontvangsten'), { [idem]: ontvangst });
    assert.deepEqual(dataA, dataB);
  });

  await t.test('onbekende cache leest beide actuele collecties', async () => {
    const c = nieuw(), data = {}, voor = await ruw(Object.keys(type));
    assert.equal(c._staat.laatsteJson.size, 0);
    assert.deepEqual(await c.bewerkCollectie(type, data, eenmaal), ontvangst);
    assert.equal(creaties, 1);
    assert.deepEqual(await ruw(Object.keys(type)), voor);
    assert.deepEqual(data.aanvragen, [{ id: ontvangst.aanvraagId }]);
    assert.deepEqual(data.ontvangsten, { [idem]: ontvangst });
  });

  await t.test('tweede write faalt: DB/RAM/caches ongewijzigd', async () => {
    const data = {}, vorm = { faalAanvragen: 'lijst', faalOntvangsten: 'kaart' };
    const voor = lokaal(a, data), dbVoor = await ruw(Object.keys(vorm));
    await a.pool.query(`CREATE OR REPLACE FUNCTION meervoudig_weiger() RETURNS trigger AS $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM kv WHERE key='faalAanvragen' AND NOT weg) THEN
          RAISE EXCEPTION 'eerste write niet bereikt';
        END IF;
        RAISE EXCEPTION 'meervoudig tweede write geweigerd';
      END $$ LANGUAGE plpgsql`);
    await a.pool.query(`CREATE TRIGGER meervoudig_fout BEFORE INSERT OR UPDATE ON kv
      FOR EACH ROW WHEN (NEW.key='faalOntvangsten') EXECUTE FUNCTION meervoudig_weiger()`);
    const werk = w => { w.faalAanvragen.push({ id: 'x' }); w.faalOntvangsten.x = { id: 'x' }; return 'vast'; };
    try {
      await assert.rejects(a.bewerkCollectie(vorm, data, werk), /meervoudig tweede write geweigerd/);
      assert.deepEqual(await ruw(Object.keys(vorm)), dbVoor);
      assert.deepEqual(lokaal(a, data), voor);
    } finally { await wisTrigger(); }
    assert.equal(await a.bewerkCollectie(vorm, data, werk), 'vast');
    assert.deepEqual(await lees('faalAanvragen'), [{ id: 'x' }]);
    assert.deepEqual(await lees('faalOntvangsten'), { x: { id: 'x' } });
  });

  await t.test('auditspoor: gezamenlijke commit of rollback', async () => {
    const data = {}, vorm = { auditAanvragen: 'lijst', auditOntvangsten: 'kaart' };
    await a.commitVerzoek(data, [{ sleutel: 'handelingLog', basisBestaat: false,
      basisJson: null, waardeBestaat: true, waardeJson: '[]' }]);
    function spoor(wat) {
      const lijst = kopie(data.handelingLog);
      keten.noteerIn(lijst, { at: '2026-10-22T12:00:00.000Z', wie: 'fixture',
        pad: '/api/collectieproef', stand: 'vastgelegd', wat }, 50000);
      return { geschreven: false, wijzigingen: [{ sleutel: 'handelingLog', basisBestaat: true,
        basisJson: JSON.stringify(data.handelingLog), waardeBestaat: true, waardeJson: JSON.stringify(lijst) }] };
    }
    const werk = id => w => { w.auditAanvragen.push({ id }); w.auditOntvangsten[id] = { id }; return id; };
    const goed = spoor('eerste');
    assert.equal(await a.bewerkCollectie(vorm, data, werk('eerste'), goed, { duurzaam: true }), 'eerste');
    assert.equal(goed.geschreven, true);
    assert.equal((await lees('handelingLog')).length, 1);
    assert.equal(keten.verifieer(await lees('handelingLog')).ok, true);
    const keys = [...Object.keys(vorm), 'handelingLog'];
    const dbVoor = await ruw(keys), voor = lokaal(a, data), fout = spoor('tweede');
    await a.pool.query(`CREATE OR REPLACE FUNCTION meervoudig_weiger() RETURNS trigger AS $$
      BEGIN RAISE EXCEPTION 'meervoudig audit geweigerd'; END $$ LANGUAGE plpgsql`);
    await a.pool.query(`CREATE TRIGGER meervoudig_fout BEFORE INSERT OR UPDATE ON kv
      FOR EACH ROW WHEN (NEW.key='handelingLog') EXECUTE FUNCTION meervoudig_weiger()`);
    try {
      await assert.rejects(a.bewerkCollectie(vorm, data, werk('tweede'), fout, { duurzaam: true }), /meervoudig audit geweigerd/);
      assert.equal(fout.geschreven, false);
      assert.deepEqual(await ruw(keys), dbVoor);
      assert.deepEqual(lokaal(a, data), voor);
    } finally { await wisTrigger(); }
    const herstel = spoor('tweede');
    assert.equal(await a.bewerkCollectie(vorm, data, werk('tweede'), herstel, { duurzaam: true }), 'tweede');
    assert.equal(herstel.geschreven, true);
    assert.equal((await lees('auditAanvragen')).length, 2);
    assert.equal(Object.keys(await lees('auditOntvangsten')).length, 2);
    assert.equal((await lees('handelingLog')).length, 2);
    assert.equal(keten.verifieer(await lees('handelingLog')).ok, true);
  });

  await t.test('grafsteen weigert ook oude live-data', async () => {
    await zet('gewist', { oud: true }); await a.wisCollectie('gewist');
    const data = { gewist: { oud: true } }, vorm = { grafAanvragen: 'lijst', gewist: 'kaart' };
    const voor = lokaal(b, data), dbVoor = await ruw(Object.keys(vorm)); let riep = false;
    await assert.rejects(b.bewerkCollectie(vorm, data, () => { riep = true; }), { code: 'COLLECTIE_VERWIJDERD' });
    assert.equal(riep, false);
    assert.deepEqual(await ruw(Object.keys(vorm)), dbVoor);
    assert.deepEqual(lokaal(b, data), voor);
  });

  await t.test('DB/live/callback-typefout zonder publicatie', async () => {
    for (const bron of ['db', 'live', 'callback']) {
      const lijst = bron + 'Lijst', kaart = bron + 'Kaart', vorm = { [lijst]: 'lijst', [kaart]: 'kaart' };
      const data = bron === 'live' ? { [lijst]: {} } : {};
      if (bron === 'db') await zet(lijst, {});
      const voor = lokaal(a, data), dbVoor = await ruw(Object.keys(vorm)); let riep = false;
      await assert.rejects(a.bewerkCollectie(vorm, data, w => {
        riep = true; w[kaart].x = 1; w[lijst] = {};
      }), { code: 'COLLECTIE_TYPE' });
      assert.equal(riep, bron === 'callback');
      assert.deepEqual(await ruw(Object.keys(vorm)), dbVoor);
      assert.deepEqual(lokaal(a, data), voor);
    }
  });

  await t.test('stringinterface krijgt de collectie zelf', async () => {
    const data = {};
    assert.deepEqual(await a.bewerkCollectie('enkelvoudig', data, w => {
      assert.deepEqual(w, {}); w.teller = 1; return { teller: w.teller };
    }), { teller: 1 });
    assert.deepEqual(await lees('enkelvoudig'), { teller: 1 });
    assert.equal(await b.bewerkCollectie('enkelvoudig', {}, w => ++w.teller), 2);
    assert.deepEqual(await lees('enkelvoudig'), { teller: 2 });
  });
} finally {
  await Promise.allSettled(instanties.map(pg => pg.sluit()));
  await iso.close();
}
});

/* Echte geïsoleerde PostgreSQL, twee pools en gedeelde lokale publicatiestaat.
   Alleen de terugmelding van werkelijk uitgevoerde COMMITs wordt vertraagd of
   geweigerd. Geen Pay-, provider-, HTTP- of procescrashbewijs. */
test('fysieke kaartvergelijking: PostgreSQL-winnaar, rollback en monotone paarpublicatie', { timeout: 60000 }, async t => {
  require('./infra').verplicht('pg', !!url, 'fysieke kaartvergelijking vereist een echte geïsoleerde PostgreSQL');
  const iso = await require('./lib/living-world-pg-database')(url), instanties = [];
  const { maakPg } = require('../server/pg'), { merge3 } = require('../server/db/merge');
  const kluis = require('../server/kluis'), keten = require('../server/lib/keten');
  const type = { ontvangst: 'kaart', binding: 'kaart' };
  const begin = { ontvangst: { k: { id: 'r', stand: 1 }, ander: 'blijft' }, binding: { k: { ref: 'r', stand: 1 }, ander: 7 } };
  const stand = n => ({ ontvangst: { ...begin.ontvangst, k: { id: 'r', stand: n } }, binding: { ...begin.binding, k: { ref: 'r', stand: n } } });
  const opties = (...beelden) => ({ duurzaam: true, vergelijk: { entries: { ontvangst: 'k', binding: 'k' },
    verwacht: (beelden.length ? beelden : [begin]).map(s => Object.fromEntries(Object.keys(type).map(k => [k, { aanwezig: true, waarde: kopie(s[k].k) }]))) } });
  function nieuw() { const pg = maakPg({ url: iso.url, merge3, kluis, log: { warn() {} } }); instanties.push(pg); return pg; }
  const admin = nieuw();
  const ruw = async (keys = Object.keys(type)) => (await admin.pool.query(
    `SELECT key,val,ver,weg FROM kv WHERE key IN (${keys.map((_, i) => '$' + (i + 1))}) ORDER BY key`, keys)).rows;
  const lees = async k => { const [r] = await ruw([k]); return r && !r.weg ? JSON.parse(kluis.ontsleutel(r.val)) : null; };
  const lokaal = (pg, data) => kopie({ data, json: [...pg._staat.laatsteJson], versies: [...pg._staat.toegepast] });
  async function zet(k, waarde) {
    await admin.pool.query(`INSERT INTO kv(key,val,ver) VALUES($1,$2,nextval('kv_ver_seq'))
      ON CONFLICT(key) DO UPDATE SET val=EXCLUDED.val,ver=EXCLUDED.ver,weg=false`, [k, kluis.versleutel(JSON.stringify(waarde))]);
  }
  async function fixture() {
    for (const k of Object.keys(type)) await zet(k, begin[k]);
    return { a: nieuw(), b: nieuw(), data: {}, ander: {} };
  }
  const verander = n => w => { for (const k of Object.keys(type)) w[k].k = kopie(stand(n)[k].k); return kopie(w.ontvangst.k); };
  function houdCommit(pg, verlies = false) {
    const connect = pg.pool.connect.bind(pg.pool); let eerste = true, los, bereikt;
    const wacht = new Promise(r => { bereikt = r; }), door = new Promise(r => { los = r; });
    pg.pool.connect = async () => {
      const client = await connect(); if (!eerste) return client; eerste = false;
      const query = client.query.bind(client), release = client.release.bind(client);
      client.query = async (...args) => {
        const uit = await query(...args);
        if (args[0] === 'COMMIT') { bereikt(); await door; if (verlies) throw Error('gecontroleerd antwoordverlies na echte COMMIT'); }
        return uit;
      };
      client.release = (...args) => { client.query = query; client.release = release; return release(...args); };
      return client;
    };
    return { wachtOp: p => Promise.race([wacht, p.then(() => { throw Error('Geen vertraagde COMMIT bereikt'); })]),
      los, herstel() { pg.pool.connect = connect; los(); } };
  }
  try {
    await admin.schema();
    await t.test('twee pools: één wijziging en één identieke fysieke winnaar', async () => {
      const f = await fixture(); let wijzigingen = 0;
      const werk = (w, meta) => { if (meta.vergelijking === 0) { wijzigingen++; verander(2)(w); } return kopie(w.ontvangst.k); };
      const uit = await Promise.all([
        f.a.bewerkCollectie(type, f.data, werk, null, opties(begin, stand(2))),
        f.b.bewerkCollectie(type, f.ander, werk, null, opties(begin, stand(2)))
      ]);
      assert.equal(wijzigingen, 1); assert.deepEqual(uit, [stand(2).ontvangst.k, stand(2).ontvangst.k]);
      for (const k of Object.keys(type)) {
        assert.deepEqual(await lees(k), stand(2)[k]);
        for (const [pg, data] of [[f.a, f.data], [f.b, f.ander]]) {
          assert.deepEqual(data[k], stand(2)[k]); assert.deepEqual(JSON.parse(pg._staat.laatsteJson.get(k)), stand(2)[k]);
          assert.ok(pg._staat.toegepast.get(k) > 0);
        }
      }
      const voor = { rows: await ruw(), lokaal: lokaal(f.a, f.data) }; let calls = 0;
      await assert.rejects(f.a.bewerkCollectie(type, f.data, () => calls++, null, opties()), { code: 'COLLECTIE_VERGELIJK_CONFLICT', collectieCommit: 'afgewezen' });
      assert.equal(calls, 0); assert.deepEqual({ rows: await ruw(), lokaal: lokaal(f.a, f.data) }, voor);
    });

    await t.test('stale schone cache leest fysiek; dirty kaart weigert vóór callback', async () => {
      const f = await fixture();
      await f.a.bewerkCollectie(type, f.data, () => {});
      await f.b.bewerkCollectie(type, f.ander, verander(2), null, opties());
      assert.deepEqual(f.data, begin);
      await f.a.bewerkCollectie(type, f.data, (w, meta) => { assert.equal(meta.vergelijking, 1); }, null, opties(begin, stand(2)));
      assert.deepEqual(f.data, stand(2));
      f.data.binding.lokaal = 'onbevestigd';
      const voor = { rows: await ruw(), lokaal: lokaal(f.a, f.data) };
      await assert.rejects(f.a.bewerkCollectie(type, f.data, () => assert.fail('geen callback'), null, opties(stand(2))), { code: 'COLLECTIE_VERGELIJK_LOKAAL' });
      assert.deepEqual({ rows: await ruw(), lokaal: lokaal(f.a, f.data) }, voor);
    });

    for (const geval of ['ontbrekend', 'entrymissing', 'grafsteen', 'type', 'JSON', 'versie', 'RAM-only']) await t.test('fysieke bronweigering: ' + geval, async () => {
      const f = await fixture();
      if (geval === 'ontbrekend' || geval === 'RAM-only') await admin.pool.query("DELETE FROM kv WHERE key='binding'");
      if (geval === 'RAM-only') f.data.binding = kopie(begin.binding);
      if (geval === 'entrymissing') await zet('binding', {});
      if (geval === 'grafsteen') await admin.pool.query("UPDATE kv SET weg=true WHERE key='binding'");
      if (geval === 'type') await zet('binding', []);
      if (geval === 'JSON') await admin.pool.query("UPDATE kv SET val=$1 WHERE key='binding'", [kluis.versleutel('{')]);
      if (geval === 'versie') await admin.pool.query("UPDATE kv SET ver=0 WHERE key='binding'");
      const voor = { rows: await ruw(), lokaal: lokaal(f.a, f.data) }; let calls = 0;
      await assert.rejects(f.a.bewerkCollectie(type, f.data, () => calls++, null, opties()), e => e.collectieCommit === 'afgewezen');
      assert.equal(calls, 0); assert.deepEqual({ rows: await ruw(), lokaal: lokaal(f.a, f.data) }, voor);
    });

    await t.test('omgekeerde COMMIT-antwoorden op gedeelde cache zetten geen entry of versie terug', async () => {
      const f = await fixture(); await f.a.bewerkCollectie(type, f.data, () => {});
      const h = houdCommit(f.a);
      const eerste = f.a.bewerkCollectie(type, f.data, verander(2), null, opties());
      const geweigerd = assert.rejects(eerste, { code: 'COLLECTIE_PUBLICATIE_ONZEKER', collectieCommit: 'bevestigd' });
      try {
        await h.wachtOp(eerste);
        assert.deepEqual(await lees('ontvangst'), stand(2).ontvangst, 'eerste SQL-COMMIT is echt klaar');
        assert.deepEqual(f.data, begin, 'alleen het antwoord wacht');
        assert.deepEqual(await f.a.bewerkCollectie(type, f.data, verander(3), null, opties(stand(2))), stand(3).ontvangst.k);
        const voor = lokaal(f.a, f.data), rows = await ruw();
        h.los(); await geweigerd;
        assert.deepEqual(lokaal(f.a, f.data), voor); assert.deepEqual(await ruw(), rows);
        assert.deepEqual(f.data, stand(3));
      } finally { h.herstel(); await eerste.catch(() => {}); }
    });

    await t.test('asymmetrische versievoorsprong laat beide projecties intact en vraagt herlezing', async () => {
      const f = await fixture(); await f.a.bewerkCollectie(type, f.data, () => {});
      const h = houdCommit(f.a), p = f.a.bewerkCollectie(type, f.data, verander(2), null, opties());
      const geweigerd = assert.rejects(p, { code: 'COLLECTIE_PUBLICATIE_ONZEKER', herlezen: true });
      try {
        await h.wachtOp(p);
        await f.a.bewerkCollectie('binding', f.data, w => { w.ander = 8; });
        const voor = lokaal(f.a, f.data), fysiek = await ruw();
        h.los(); await geweigerd;
        assert.deepEqual(lokaal(f.a, f.data), voor); assert.deepEqual(await ruw(), fysiek);
      } finally { h.herstel(); await p.catch(() => {}); }
    });

    await t.test('no-op winnaar overschrijft tijdelijke doelentry en behoudt onafhankelijke lokale entries', async () => {
      const f = await fixture(); await f.a.bewerkCollectie(type, f.data, () => {});
      const h = houdCommit(f.a), p = f.a.bewerkCollectie(type, f.data, w => kopie(w.ontvangst.k), null, opties());
      try {
        await h.wachtOp(p);
        f.data.ontvangst.k = { id: 'r', stand: -1, oudVeld: true }; f.data.binding.k = { ref: 'afwijkend' };
        f.data.ontvangst.later = { id: 'lokaal' }; f.data.binding.later = 'lokaal';
        h.los(); assert.deepEqual(await p, begin.ontvangst.k);
        for (const k of Object.keys(type)) {
          assert.deepEqual(f.data[k].k, begin[k].k); assert.ok(f.data[k].later);
          const [row] = await ruw([k]);
          assert.equal(f.a._staat.toegepast.get(k), Number(row.ver));
          assert.equal(f.a._staat.laatsteJson.get(k), kluis.ontsleutel(row.val));
          assert.deepEqual(await lees(k), begin[k], 'lokale andere entries zijn nog geen fysieke claim');
        }
      } finally { h.herstel(); await p.catch(() => {}); }
    });

    await t.test('echte audittriggerfout vóór COMMIT tegenover antwoordverlies na COMMIT', async () => {
      for (const grens of ['auditfout', 'antwoordverlies']) {
        const f = await fixture(); await zet('handelingLog', []);
        await f.a.bewerkCollectie('handelingLog', f.data, () => {});
        const lijst = [];
        keten.noteerIn(lijst, { at: '2026-12-20T12:00:00.000Z', wie: 'fixture', pad: '/collectie-paar', stand: 'vastgelegd', wat: grens }, 50000);
        const spoor = { wijzigingen: [{ sleutel: 'handelingLog', basisBestaat: true, basisJson: '[]', waardeBestaat: true, waardeJson: JSON.stringify(lijst) }] };
        const keys = [...Object.keys(type), 'handelingLog'], rows = await ruw(keys), lokaleVoor = lokaal(f.a, f.data);
        if (grens === 'auditfout') {
          await admin.pool.query("CREATE OR REPLACE FUNCTION paar_weiger() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'paar audit geweigerd'; END $$ LANGUAGE plpgsql");
          await admin.pool.query("CREATE TRIGGER paar_fout BEFORE INSERT OR UPDATE ON kv FOR EACH ROW WHEN (NEW.key='handelingLog') EXECUTE FUNCTION paar_weiger()");
          try {
            await assert.rejects(f.a.bewerkCollectie(type, f.data, verander(2), spoor, opties()), { collectieCommit: 'afgewezen' });
            assert.deepEqual(await ruw(keys), rows); assert.deepEqual(lokaal(f.a, f.data), lokaleVoor); assert.equal(spoor.geschreven, false);
          } finally { await admin.pool.query('DROP TRIGGER paar_fout ON kv'); }
          await f.a.bewerkCollectie(type, f.data, verander(2), spoor, opties());
          assert.equal(spoor.geschreven, true);
        } else {
          const h = houdCommit(f.a, true), p = f.a.bewerkCollectie(type, f.data, verander(2), spoor, opties());
          const geweigerd = assert.rejects(p, { collectieCommit: 'onbekend', herlezen: true });
          try {
            await h.wachtOp(p);
            assert.deepEqual(await lees('ontvangst'), stand(2).ontvangst);
            h.los(); await geweigerd; assert.deepEqual(lokaal(f.a, f.data), lokaleVoor);
            await f.a.bewerkCollectie(type, f.data, (w, meta) => { assert.equal(meta.vergelijking, 1); return kopie(w.ontvangst.k); }, null, opties(begin, stand(2)));
          } finally { h.herstel(); await p.catch(() => {}); }
        }
        for (const k of Object.keys(type)) assert.deepEqual(await lees(k), stand(2)[k]);
        assert.equal((await lees('handelingLog')).length, 1);
        assert.equal(keten.verifieer(await lees('handelingLog')).ok, true);
      }
    });
  } finally {
    await Promise.allSettled(instanties.map(pg => pg.sluit()));
    await iso.close();
  }
});
