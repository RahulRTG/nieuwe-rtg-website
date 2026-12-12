'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { fork } = require('node:child_process'), path = require('node:path');
const url = process.env.DATABASE_URL || process.env.PG_URL;
const skip = require('./infra').vereist('pg', !!url, 'Zakelijke crashproef vereist PostgreSQL');
const maak = require('./lib/werkcontext-pg-worker');

for (const ontvangst of [false, true]) for (const fase of ['voor-commit', 'na-commit'])
test('zakelijke SIGKILL ' + fase + ' bewaart geen halve handeling; ontvangst ' + ontvangst,
{ skip, timeout: 30000 }, async t => {
  const iso = await require('./lib/living-world-pg-database')(url), engines = []; let child;
  t.after(async () => {
    if (child && child.exitCode === null && child.signalCode === null)
      await new Promise(resolve => { child.once('exit', resolve); child.kill('SIGKILL'); });
    await Promise.allSettled(engines.map(h => h.pg.sluit())); await iso.close();
  });
  const h = await maak(iso.url, null, ontvangst); engines.push(h);
  await h.bewerk({ tenants: 'kaart', werkruimtes: 'kaart' }, v => {
    v.tenants.T = { org: 'T', werkruimtes: ['W'], contract: { pakket: 'proef', apiPerUur: 10 } };
    v.werkruimtes.W = { code: 'W', leden: { L: { id: 'L', rtgKey: 'user-42',
      status: 'actief', rollen: [{ id: 'projectleider' }] } }, handelplannen: { P: {
      id: 'P', handeling: 'taak.maak', werkruimte: 'W', lidId: 'L', door: 'Pia',
      bedoeling: 'maak taak Controle', samenvatting: 'Controle', at: new Date().toISOString(),
      token: 'testbevestiging', velden: { titel: 'Controle' }
    } } };
  }, { duurzaam: true });
  if (ontvangst) await require('./lib/werkcontext-pg-seed')(h);
  const voor = structuredClone(h.data);
  child = fork(path.join(__dirname, 'lib/werkcontext-pg-worker.js'), [], {
    env: { ...process.env, DATABASE_URL: iso.url, RTG_ENC_KEY: '', WERKCONTEXT_ONTVANGST: ontvangst ? '1' : '0' }, silent: true });
  await new Promise((resolve, reject) => {
    child.once('error', reject); child.once('exit', code => reject(Error('Worker vroeg gestopt: ' + code)));
    child.once('message', m => m.ready ? resolve() : reject(Error(JSON.stringify(m))));
  });
  const einde = new Promise(resolve => child.once('exit', (code, signal) => resolve({ code, signal })));
  let antwoord = false; child.on('message', () => { antwoord = true; });
  child.send({ crash: fase, bevestiging: 'testbevestiging' });
  assert.deepEqual(await einde, { code: null, signal: 'SIGKILL' });
  assert.equal(antwoord, false, 'geen succes aan de aanroeper geleverd');
  const vers = await maak(iso.url, null, ontvangst); engines.push(vers);
  if (fase === 'voor-commit') {
    assert.deepEqual(vers.data, voor, 'quotum, plan en werkruimte samen teruggerold');
    assert.equal((await vers.doe('testbevestiging')).body.ok, true);
  } else {
    assert.equal(vers.data.tenants.T.contract.teller.n, 1);
    assert.equal(vers.data.werkruimtes.W.actiebonnen.length, 1);
    if (ontvangst) {
      assert.equal(vers.opslag.bewijsVoor('user-42').length, 1);
      assert.equal(vers.opslag.idemLees('user-42', 'idem-123456').result.actiebon.id,
        vers.data.werkruimtes.W.actiebonnen[0].id);
    }
    const bon = structuredClone(vers.data.werkruimtes.W.actiebonnen[0]);
    // Nog geen brokerreplay: een verbruikt plan wordt geweigerd, niet heropend.
    const opnieuw = await vers.doe('testbevestiging');
    assert.equal(opnieuw.status, 404); assert.equal(opnieuw.body.actiebon, undefined);
    assert.deepEqual(vers.data.werkruimtes.W.actiebonnen[0], bon);
  }
  const eind = await maak(iso.url, null, ontvangst); engines.push(eind);
  const w = eind.data.werkruimtes.W;
  assert.equal(Object.keys(w.taken).length, 1); assert.deepEqual(w.handelplannen, {});
  assert.equal(w.actiebonnen.length, 1); assert.equal(w.journaal.length, 1);
  assert.equal(w.actiebonnen[0].resultaat.id, Object.keys(w.taken)[0]);
  assert.equal(eind.data.tenants.T.contract.teller.n, fase === 'voor-commit' ? 1 : 2);
  if (ontvangst) {
    assert.equal(eind.opslag.bewijsVoor('user-42').length, 1);
    assert.equal(eind.opslag.bewijsIntegriteitVoor('user-42').valid, true);
    assert.equal(eind.opslag.idemLees('user-42', 'idem-123456').result.actiebon.id, w.actiebonnen[0].id);
  }
});
