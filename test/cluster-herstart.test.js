/* Coördinatorfixtures voor de echte clusterroute. Opslag en HTTP-transport zijn
   expliciete testgrenzen: geen volledige failover, echte database of sleutelproef.
   Ze bewijzen dat een uitgestelde/mislukte start geen overname bevestigt en dat
   een oudere afronding nooit een nieuwere promote of demote overschrijft. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maakCluster = require('../server/opzet/clusterbesturing');
const oudeSleutel = process.env.RTG_CLUSTER_KEY;
process.env.RTG_CLUSTER_KEY = 'cluster-herstart-fixture';
test.after(() => {
  if (oudeSleutel === undefined) delete process.env.RTG_CLUSTER_KEY;
  else process.env.RTG_CLUSTER_KEY = oudeSleutel;
});

function uitgesteld() {
  let resolve, reject;
  const promise = new Promise((ja, nee) => { resolve = ja; reject = nee; });
  return { promise, resolve, reject };
}
function fixture(t, postgres = false) {
  t.mock.method(console, 'log', () => {});
  const db = { writable: false, leider: false }, spoor = [], starts = [], pgStarts = [];
  let route;
  maakCluster({ app: { post(pad, handler) { assert.equal(pad, '/api/cluster/:actie'); route = handler; } },
    veiligGelijk: (a, b) => a === b, db,
    load() { spoor.push('load'); }, migreerLokaleToegang() { spoor.push('migraties'); },
    initRealtime() { spoor.push('realtime'); },
    startSqliteSync() { spoor.push('start'); const start = uitgesteld(); starts.push(start); return start.promise; },
    startPostgres() { if (!postgres) return Promise.resolve(false); spoor.push('postgres'); const start = uitgesteld(); pgStarts.push(start); return start.promise; },
    backupData() { spoor.push('backup'); } });
  function vraag(actie, query = {}, sleutel = 'cluster-herstart-fixture') {
    const res = { code: 200, body: undefined,
      status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
    const klaar = route({ params: { actie }, query, get: () => sleutel }, res);
    return { res, klaar };
  }
  return { db, spoor, starts, pgStarts, vraag };
}

test('promotie bevestigt en maakt backup pas na de bestaande herstelstart', async t => {
  const f = fixture(t), q = f.vraag('promote');
  assert.deepEqual(f.spoor, ['load', 'migraties', 'realtime', 'start']);
  assert.equal(q.res.body, undefined);
  f.starts[0].resolve(); await q.klaar;
  assert.equal(q.res.code, 200);
  assert.deepEqual(q.res.body, { ok: true, active: true, leider: true });
  assert.deepEqual(f.spoor, ['load', 'migraties', 'realtime', 'start', 'backup']);
});

test('mislukte herstelstart bevestigt niets en zet het proces terug op standby', async t => {
  const f = fixture(t), q = f.vraag('promote');
  f.starts[0].reject(new Error('ledger onbereikbaar')); await q.klaar;
  assert.equal(q.res.code, 500);
  assert.match(q.res.body.error, /herstellen.*ledger onbereikbaar/);
  assert.deepEqual(f.db, { writable: false, leider: false });
  assert.equal(f.spoor.includes('backup'), false);
});

for (const mislukt of [false, true]) {
  test('demotie blijft gelden na ' + (mislukt ? 'mislukte' : 'geslaagde') + ' oudere start', async t => {
    const f = fixture(t), oud = f.vraag('promote');
    const demotie = f.vraag('demote'); await demotie.klaar;
    assert.deepEqual(demotie.res.body, { ok: true, active: false, leider: false });
    if (mislukt) f.starts[0].reject(new Error('oude fout')); else f.starts[0].resolve();
    await oud.klaar;
    assert.equal(oud.res.code, 409);
    assert.deepEqual(f.db, { writable: false, leider: false });
    assert.equal(f.spoor.includes('backup'), false);
  });
}

test('mislukte oudere promotie zet een geslaagde nieuwere overname niet terug', async t => {
  const f = fixture(t), oud = f.vraag('promote'), nieuw = f.vraag('promote', { leider: '0' });
  f.starts[1].resolve(); await nieuw.klaar;
  assert.deepEqual(nieuw.res.body, { ok: true, active: true, leider: false });
  f.starts[0].reject(new Error('oude bron')); await oud.klaar;
  assert.equal(oud.res.code, 409);
  assert.deepEqual(f.db, { writable: true, leider: false });
  assert.equal(f.spoor.filter(x => x === 'backup').length, 1);
});

test('geslaagde oudere promotie bevestigt geen tweede overname', async t => {
  const f = fixture(t), oud = f.vraag('promote', { leider: '0' }), nieuw = f.vraag('promote');
  f.starts[1].resolve(); await nieuw.klaar;
  f.starts[0].resolve(); await oud.klaar;
  assert.equal(oud.res.code, 409);
  assert.deepEqual(f.db, { writable: true, leider: true });
  assert.equal(f.spoor.filter(x => x === 'backup').length, 1);
});

test('onbevoegde clusteropdracht leest of start geen opslag', async t => {
  const f = fixture(t), q = f.vraag('promote', {}, 'onjuiste-fixturesleutel');
  await q.klaar;
  assert.equal(q.res.code, 404);
  assert.deepEqual(f.spoor, []);
  assert.deepEqual(f.db, { writable: false, leider: false });
});

for (const uitkomst of ['goed', 'fout', 'demotie']) {
  test('PostgreSQL-promotie wacht op migraties: ' + uitkomst, async t => {
    const f = fixture(t, true), q = f.vraag('promote');
    f.starts[0].resolve(); await new Promise(r => setImmediate(r));
    assert.equal(f.pgStarts.length, 1, 'de bestaande PostgreSQL-start moet worden aangeroepen');
    assert.equal(q.res.body, undefined);
    assert.equal(f.spoor.includes('backup'), false);
    if (uitkomst === 'demotie') await f.vraag('demote').klaar;
    if (uitkomst === 'fout') f.pgStarts[0].reject(new Error('toegangsmigratie mislukt'));
    else f.pgStarts[0].resolve(true);
    await q.klaar;
    assert.equal(q.res.code, uitkomst === 'goed' ? 200 : uitkomst === 'fout' ? 500 : 409);
    assert.equal(f.db.writable, uitkomst === 'goed');
    assert.equal(f.spoor.includes('backup'), uitkomst === 'goed');
  });
}
