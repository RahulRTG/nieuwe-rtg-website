/* Twee onafhankelijke App Store-instances claimen op dezelfde PostgreSQL-rij.
   De verliezer en een reeds geladen oude staat mogen geen tweede lid toelaten. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { verplicht } = require('./infra');
const url = process.env.DATABASE_URL || process.env.PG_URL;
verplicht('pg', !!url, 'vereist een afzonderlijke PostgreSQL-testdatabase');
const { maakDistributie } = require('../server/kern/appstore/distributie');
test('app-uitnodigingen claimen en herroepen atomair over twee PostgreSQL-instances', { timeout: 120000 }, async () => {
  const { maakPg } = require('../server/pg');
  const { merge3 } = require('../server/db/merge');
  const kluis = require('../server/kluis');
  const nieuw = () => maakPg({ merge3, kluis, log: { warn() {} }, url });
  const a = nieuw(), b = nieuw();
  try {
    await a.pool.query('DROP TABLE IF EXISTS kv');
    await a.pool.query('DROP SEQUENCE IF EXISTS kv_ver_seq');
    await a.schema();
    await a.flush({ appstore: { apps: { app: { sleutel: 'app', org: 'ORG', toegang: [] },
      ander: { sleutel: 'ander', org: 'ANDER', toegang: [] } }, versies: {}, journaal: [] } }, true);
    const dataA = await a.laadAlles(), dataB = await b.laadAlles();
    const bouw = (pg, data) => maakDistributie({ S: () => data.appstore,
      app: key => data.appstore.apps[key], versie: () => null, uitgever: () => ({ status: 'toegelaten' }),
      nu: () => '2030-01-01T00:00:00.000Z', norm: s => String(s).toUpperCase(), store: 'postgres',
      bewerkCollectie: (sleutel, werk) => pg.bewerkCollectie(sleutel, data, werk) });
    const da = bouw(a, dataA), db = bouw(b, dataB);
    const u = await da.nodigUit('ORG', 'app', 'tester', 1);
    assert.equal(u.status, 200);
    assert.equal((await db.aanvaard('alice', 'ander', u.code)).status, 404);
    const race = await Promise.all([da.aanvaard('alice', 'app', u.code), db.aanvaard('bob', 'app', u.code)]);
    assert.deepEqual(race.map(r => r.status).sort(), [200, 404]);
    const winnaar = race[0].status === 200 ? 'alice' : 'bob';
    const ander = winnaar === 'alice' ? db : da;
    assert.equal((await ander.aanvaard(winnaar, 'app', u.code)).status, 200);
    let stand = (await a.laadAlles()).appstore;
    assert.equal(stand.apps.app.toegang[0].key, winnaar);
    assert.equal(stand.journaal.filter(r => r.wat === 'app-uitnodiging-aanvaard').length, 1);
    assert.equal(JSON.stringify(stand).includes(u.code), false);
    assert.equal((await db.intrekken('ANDER', 'app', u.id)).status, 404);
    assert.equal((await db.intrekken('ORG', 'app', u.id)).status, 200);
    assert.equal((await da.aanvaard(winnaar, 'app', u.code)).status, 404);
    const tweede = await da.nodigUit('ORG', 'app', 'tweede', 1);
    const [claim, herroep] = await Promise.all([
      da.aanvaard('carol', 'app', tweede.code), db.intrekken('ORG', 'app', tweede.id)
    ]);
    assert.ok([200, 404].includes(claim.status)); assert.equal(herroep.status, 200);
    assert.equal((await da.aanvaard('carol', 'app', tweede.code)).status, 404);
    stand = (await a.laadAlles()).appstore;
    assert.ok(stand.apps.app.toegang.every(r => r.ingetrokken));
  } finally { await Promise.all([a.pool.end(), b.pool.end()]); }
});
