'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { fork } = require('node:child_process'), path = require('node:path');
const url = process.env.DATABASE_URL || process.env.PG_URL;
const skip = require('./infra').vereist('pg', !!url, 'Zakelijke meerprocesproef vereist PostgreSQL');

for (const ontvangst of [false, true]) for (const grens of [1, 10])
test('twee processen delen één zakelijke uitvoeringsgrens, quotum ' + grens + ', ontvangst ' + ontvangst, { skip, timeout: 30000 }, async t => {
  const iso = await require('./lib/living-world-pg-database')(url), children = [], engines = [];
  t.after(async () => {
    for (const c of children) if (c.exitCode === null && c.signalCode === null)
      await new Promise(resolve => { c.once('exit', resolve); c.kill('SIGKILL'); });
    await Promise.allSettled(engines.map(h => h.pg.sluit())); await iso.close();
  });
  const maak = require('./lib/werkcontext-pg-worker'), h = await maak(iso.url, null, ontvangst); engines.push(h);
  await h.bewerk({ tenants: 'kaart', werkruimtes: 'kaart' }, v => {
    v.tenants.T = { org: 'T', werkruimtes: ['W'], contract: { pakket: 'proef', apiPerUur: grens } };
    v.werkruimtes.W = { code: 'W', leden: { L: { id: 'L', rtgKey: 'user-42',
      status: 'actief', rollen: [{ id: 'projectleider' }] } }, handelplannen: { P: {
      id: 'P', handeling: 'taak.maak', werkruimte: 'W', lidId: 'L', door: 'Pia',
      bedoeling: 'maak taak Controle', samenvatting: 'Controle', at: new Date().toISOString(),
      token: 'testbevestiging', velden: { titel: 'Controle' }
    } } };
  }, { duurzaam: true });
  if (ontvangst) await require('./lib/werkcontext-pg-seed')(h);
  async function worker() {
    const c = fork(path.join(__dirname, 'lib/werkcontext-pg-worker.js'), [], {
      env: { ...process.env, DATABASE_URL: iso.url, RTG_ENC_KEY: '', WERKCONTEXT_ONTVANGST: ontvangst ? '1' : '0' }, silent: true });
    children.push(c);
    await new Promise((resolve, reject) => {
      c.once('error', reject); c.once('exit', code => reject(Error('Worker vroeg gestopt: ' + code)));
      c.once('message', m => m.ready ? resolve() : reject(Error(JSON.stringify(m))));
    });
    return () => new Promise((resolve, reject) => {
      c.once('message', m => m.result ? resolve(m.result) : reject(Error(m.error)));
      c.once('exit', code => { if (code) reject(Error('Worker gestopt: ' + code)); });
      c.send({ execute: true, bevestiging: 'testbevestiging' });
    });
  }
  const a = await worker(), b = await worker(), slot = await h.pg.pool.connect();
  let resultaten;
  try {
    await slot.query('BEGIN');
    await slot.query('SELECT pg_advisory_xact_lock(hashtext($1)::bigint)', [ontvangst ? 'experiencePlatform' : 'tenants']);
    resultaten = Promise.all([a(), b()]);
    let n = 0; const einde = Date.now() + 5000;
    while (Date.now() < einde && n < 2) {
      n = (await h.pg.pool.query("SELECT count(*)::int AS n FROM pg_locks WHERE locktype='advisory' AND NOT granted AND database=(SELECT oid FROM pg_database WHERE datname=current_database())")).rows[0].n;
      if (n < 2) await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.equal(n, 2, 'beide processen wachten op de eerste gedeelde collectiegrendel');
  } finally { await slot.query('ROLLBACK'); slot.release(); }
  const uit = await resultaten;
  assert.deepEqual(uit.map(x => x.status).sort(), grens === 1 ? [200, 429] : [200, 404]);
  assert.equal(uit.filter(x => x.body.ok).length, 1);
  if (grens === 10) {
    const tweede = uit.find(x => !x.body.ok);
    assert.equal(tweede.status, 404); assert.equal(tweede.body.actiebon, undefined);
  }
  const vers = await maak(iso.url, null, ontvangst); engines.push(vers);
  const w = vers.data.werkruimtes.W, teller = vers.data.tenants.T.contract.teller;
  assert.equal(teller.n, grens === 1 ? 1 : 2); assert.equal(teller.geweigerd, grens === 1 ? 1 : 0);
  assert.deepEqual(w.handelplannen, {}); assert.equal(Object.keys(w.taken).length, 1);
  assert.equal(w.actiebonnen.length, 1); assert.equal(w.journaal.length, 1);
  assert.equal(w.actiebonnen[0].resultaat.id, Object.keys(w.taken)[0]);
  if (ontvangst) {
    const bon = vers.opslag.idemLees('user-42', 'idem-123456');
    assert.equal(bon.result.actiebon.id, w.actiebonnen[0].id);
    assert.equal(vers.opslag.bewijsVoor('user-42').length, 1);
    assert.equal(vers.opslag.bewijsIntegriteitVoor('user-42').valid, true);
    assert.equal(bon.result.evidence.id, uit.find(x => x.body.ok).body.evidence.id);
  }
});

test('zakelijke opslagpoort weigert ontbrekende bevestiging en behoudt het plan', { skip, timeout: 30000 }, async t => {
  const iso = await require('./lib/living-world-pg-database')(url), engines = [];
  t.after(async () => { await Promise.allSettled(engines.map(h => h.pg.sluit())); await iso.close(); });
  const maak = require('./lib/werkcontext-pg-worker'), h = await maak(iso.url); engines.push(h);
  await h.bewerk({ tenants: 'kaart', werkruimtes: 'kaart' }, v => {
    v.tenants.T = { org: 'T', werkruimtes: ['W'], contract: { pakket: 'proef', apiPerUur: 10 } };
    v.werkruimtes.W = { code: 'W', leden: { L: { id: 'L', rtgKey: 'user-42', status: 'actief',
      rollen: [{ id: 'projectleider' }] } }, handelplannen: { P: {
      id: 'P', handeling: 'taak.maak', werkruimte: 'W', lidId: 'L', door: 'Pia',
      bedoeling: 'maak taak Controle', samenvatting: 'Controle', at: new Date().toISOString(),
      token: 'testbevestiging', velden: { titel: 'Controle' }
    } } };
  }, { duurzaam: true });
  assert.equal((await h.doe()).status, 400);
  const vers = await maak(iso.url); engines.push(vers);
  assert.ok(vers.data.werkruimtes.W.handelplannen.P);
  assert.equal(vers.data.werkruimtes.W.taken, undefined);
  assert.equal(vers.data.werkruimtes.W.actiebonnen, undefined);
  assert.equal((await vers.doe('testbevestiging')).body.ok, true);
  assert.equal(Object.keys(vers.data.werkruimtes.W.taken).length, 1);
});
