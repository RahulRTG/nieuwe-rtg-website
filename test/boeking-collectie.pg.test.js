/* Echte PostgreSQL, eigen database, twee aparte opslaginstanties/pools met
   bewust achterlopende caches. Alleen de collectiepoort vóór haar callback:
   geen HTTP-, achtergrondlane-, poll-, late-publicatie- of crashbewijs.
   Betaalvelden zijn bronfixtures, geen bewijs van een uitgevoerde geldbetaling. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const url = process.env.DATABASE_URL || process.env.PG_URL;
require('./infra').verplicht('pg', !!url, 'boekingen-collectiepoort vereist echte geïsoleerde PostgreSQL');
const kopie = v => JSON.parse(JSON.stringify(v));
const rij = (ref, extra = {}) => ({ ref, supplierCode: 'PG-VAK', customerKey: 'lid:' + ref,
  service: { id: 'uur', duurMin: 60 }, wanneer: '2027-01-04 09:00', price: 25,
  status: 'wacht-op-betaling', paid: false, ...extra });

test('PG-boekingen: verse fysieke rijen begrenzen de collectiecallback', { timeout: 60000 }, async t => {
  const iso = await require('./lib/living-world-pg-database')(url), instanties = [];
  const { maakPg } = require('../server/pg'), { merge3 } = require('../server/db/merge');
  const kluis = require('../server/kluis'), keten = require('../server/lib/keten');
  function nieuw() {
    const pg = maakPg({ url: iso.url, merge3, kluis, log: { warn() {} } });
    instanties.push(pg); return pg;
  }
  const a = nieuw(), b = nieuw(), type = { boekingen: 'lijst' };
  const ruw = async () => (await a.pool.query(
    "SELECT key,val,ver,weg,bijgewerkt::text FROM kv WHERE key IN ('boekingen','handelingLog') ORDER BY key")).rows;
  async function lees(k) {
    const bron = (await ruw()).find(r => r.key === k);
    assert.ok(bron && !bron.weg); return JSON.parse(kluis.ontsleutel(bron.val));
  }
  const lokaal = (pg, data) => kopie({ data, toegepast: [...pg._staat.toegepast], json: [...pg._staat.laatsteJson] });
  async function zet(k, waarde) {
    await a.pool.query(`INSERT INTO kv(key,val,ver) VALUES($1,$2,nextval('kv_ver_seq'))
      ON CONFLICT(key) DO UPDATE SET val=EXCLUDED.val,ver=EXCLUDED.ver,weg=false,bijgewerkt=now()`,
    [k, kluis.versleutel(JSON.stringify(waarde))]);
  }
  async function begin(basis) {
    await zet('boekingen', basis); await zet('handelingLog', []);
    const [dataA, dataB] = await Promise.all([a.laadAlles(), b.laadAlles()]);
    assert.deepEqual(dataA.boekingen, basis); assert.deepEqual(dataB, dataA);
    assert.deepEqual(a._staat.toegepast, b._staat.toegepast);
    return { dataA, dataB, versie: b._staat.toegepast.get('boekingen') };
  }
  function spoor(data, wat) {
    const lijst = kopie(data.handelingLog);
    keten.noteerIn(lijst, { at: '2026-12-20T12:00:00.000Z', wie: 'fixture',
      pad: '/api/boeking-collectieproef', stand: 'vastgelegd', wat }, 50000);
    return { geschreven: false, wijzigingen: [{ sleutel: 'handelingLog', basisBestaat: true,
      basisJson: JSON.stringify(data.handelingLog), waardeBestaat: true, waardeJson: JSON.stringify(lijst) }] };
  }
  async function actueleRij(dataA, extra, wat) {
    const audit = spoor(dataA, wat);
    await a.bewerkCollectie(type, dataA, w => Object.assign(w.boekingen[0], extra), audit);
    assert.equal(audit.geschreven, true); assert.equal(keten.verifieer(await lees('handelingLog')).ok, true);
  }
  async function cacheIsBron(pg, data) {
    for (const bron of await ruw()) {
      const json = kluis.ontsleutel(bron.val);
      assert.equal(pg._staat.toegepast.get(bron.key), Number(bron.ver));
      assert.equal(pg._staat.laatsteJson.get(bron.key), json);
      assert.deepEqual(data[bron.key], JSON.parse(json));
    }
  }
  try {
    await a.schema();
    assert.equal((await a.pool.query('SELECT key FROM kv')).rows.length, 0);
    const gevallen = [
      ['actuele capaciteitsclaim', { wanneer: '2027-01-04 10:00' }, { status: 'aangevraagd' }],
      ['actuele betaalstand', { status: 'geannuleerd' },
        { status: 'aangevraagd', paid: true, paidAt: '2026-12-20T11:00:00.000Z' }],
      ['actuele annulering', { wanneer: '2027-01-04 10:00' }, { status: 'geannuleerd' }]
    ];
    for (const [naam, ons, hun] of gevallen) {
      await t.test(naam + ': stale lokale delta weigert vóór callback zonder bron-, versie-, cache- of auditwijziging', async () => {
        const basis = [rij('A')], { dataA, dataB, versie } = await begin(basis);
        Object.assign(dataB.boekingen[0], ons);
        await actueleRij(dataA, hun, naam);
        assert.ok(a._staat.toegepast.get('boekingen') > versie);
        assert.equal(b._staat.toegepast.get('boekingen'), versie, 'B heeft de nieuwe fysieke rij nog niet geladen');
        assert.equal(b._staat.laatsteJson.get('boekingen'), JSON.stringify(basis));
        const bronVoor = await ruw(), lokaalVoor = lokaal(b, dataB), audit = spoor(dataB, 'geweigerde lokale delta');
        let callbacks = 0;
        await assert.rejects(b.bewerkCollectie(type, dataB, () => { callbacks++; }, audit),
          { code: 'BOEKING_MERGE_CONFLICT' });
        assert.equal(callbacks, 0); assert.equal(audit.geschreven, false);
        assert.deepEqual(await ruw(), bronVoor); assert.deepEqual(lokaal(b, dataB), lokaalVoor);
        assert.deepEqual(await lees('boekingen'), [{ ...basis[0], ...hun }]);
        assert.equal((await lees('handelingLog')).length, 1);
        await cacheIsBron(a, dataA);
      });
    }

    await t.test('onafhankelijke refs: tweede instance behoudt beide hele rijen en publiceert alleen de gezamenlijke commit', async () => {
      const basis = [rij('A'), rij('B')], { dataA, dataB, versie } = await begin(basis);
      dataB.boekingen[0].wanneer = '2027-01-04 10:00';
      const auditA = spoor(dataA, 'B betaald');
      await a.bewerkCollectie(type, dataA, w => Object.assign(w.boekingen[1], { paid: true, status: 'aangevraagd' }), auditA);
      assert.equal(auditA.geschreven, true);
      assert.equal(b._staat.toegepast.get('boekingen'), versie);
      const verwacht = [kopie(dataB.boekingen[0]), kopie(dataA.boekingen[1])];
      const auditB = spoor(dataB, 'A andere tijd'); let callbacks = 0;
      assert.equal(await b.bewerkCollectie(type, dataB, w => {
        callbacks++; assert.deepEqual(w.boekingen, verwacht); return 'behouden';
      }, auditB, { nuVast: true }), 'behouden');   // zonder nuVast legt een stap die niets doet niets vast
      assert.equal(callbacks, 1); assert.equal(auditB.geschreven, true);
      assert.deepEqual(await lees('boekingen'), verwacht); await cacheIsBron(b, dataB);
      assert.equal((await lees('handelingLog')).length, 2);
      assert.equal(keten.verifieer(await lees('handelingLog')).ok, true);
      assert.ok(b._staat.toegepast.get('boekingen') > a._staat.toegepast.get('boekingen'));
      assert.equal(dataA.boekingen[0].wanneer, basis[0].wanneer, 'A blijft nu bewust achter; geen pollclaim');
    });

    await t.test('echte audittriggerfout rolt de voorafgaande boekingenwrite en versie terug; expliciete herkansing slaagt', async () => {
      const basis = [rij('A'), rij('B')], { dataA, dataB } = await begin(basis);
      dataB.boekingen[0].wanneer = '2027-01-04 10:00';
      await a.bewerkCollectie(type, dataA, w => { w.boekingen[1].paid = true; }, spoor(dataA, 'B betaald'));
      const verwacht = [kopie(dataB.boekingen[0]), kopie(dataA.boekingen[1])];
      const bronVoor = await ruw(), lokaalVoor = lokaal(b, dataB), audit = spoor(dataB, 'A andere tijd');
      let callbacks = 0;
      const werk = w => { callbacks++; assert.deepEqual(w.boekingen, verwacht); return 'vast'; };
      // De trigger ziet binnen dezelfde echte transactie eerst de gewijzigde
      // boekingenrij. Alleen dan veroorzaakt hij de bedoelde auditfout.
      const boekingVersie = Number(bronVoor.find(r => r.key === 'boekingen').ver);
      await a.pool.query(`CREATE FUNCTION boeking_audit_weiger() RETURNS trigger AS $$
        BEGIN
          IF NOT EXISTS (SELECT 1 FROM kv WHERE key='boekingen' AND ver > ${boekingVersie}) THEN
            RAISE EXCEPTION 'boekingenwrite niet bereikt';
          END IF;
          RAISE EXCEPTION 'boeking audit bewust geweigerd';
        END $$ LANGUAGE plpgsql`);
      await a.pool.query(`CREATE TRIGGER boeking_audit_fout BEFORE INSERT OR UPDATE ON kv
        FOR EACH ROW WHEN (NEW.key='handelingLog') EXECUTE FUNCTION boeking_audit_weiger()`);
      try {
        await assert.rejects(b.bewerkCollectie(type, dataB, werk, audit, { nuVast: true }), /boeking audit bewust geweigerd/);
        assert.equal(callbacks, 1); assert.equal(audit.geschreven, false);
        assert.deepEqual(await ruw(), bronVoor); assert.deepEqual(lokaal(b, dataB), lokaalVoor);
        assert.equal((await lees('handelingLog')).length, 1);
      } finally { await a.pool.query('DROP TRIGGER boeking_audit_fout ON kv'); }
      assert.equal(await b.bewerkCollectie(type, dataB, werk, audit, { nuVast: true }), 'vast');
      assert.equal(callbacks, 2); assert.equal(audit.geschreven, true);
      assert.deepEqual(await lees('boekingen'), verwacht); await cacheIsBron(b, dataB);
      assert.equal((await lees('handelingLog')).length, 2);
      assert.equal(keten.verifieer(await lees('handelingLog')).ok, true);
    });
  } finally {
    await Promise.allSettled(instanties.map(pg => pg.sluit()));
    await iso.close();
  }
});
