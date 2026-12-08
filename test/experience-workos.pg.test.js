'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { fork } = require('node:child_process'), path = require('node:path');
const url = process.env.DATABASE_URL || process.env.PG_URL;
const skip = require('./infra').vereist('pg', !!url, 'Zakelijke brokerketen vereist PostgreSQL');
const maak = require('./lib/experience-workos-pg-worker');

async function stand(t, grens = 100) {
  const iso = await require('./lib/living-world-pg-database')(url), engines = [], kinderen = [];
  t.after(async () => {
    for (const c of kinderen) if (c.exitCode === null && c.signalCode === null)
      await new Promise(resolve => { c.once('exit', resolve); c.kill('SIGKILL'); });
    await Promise.allSettled(engines.map(h => h.pg.sluit())); await iso.close();
  });
  const vers = async () => { const h = await maak(iso.url); engines.push(h); return h; };
  const h = await vers();
  await h.bewerk({ tenants: 'kaart', werkruimtes: 'kaart' }, v => {
    v.tenants.T = { org: 'T', werkruimtes: ['W'], contract: { pakket: 'proef', apiPerUur: grens } };
    v.werkruimtes.W = { code: 'W', leden: { L: { id: 'L', naam: 'Pia', rtgKey: 'user-42',
      status: 'actief', rollen: [{ id: 'projectleider' }] } } };
  }, { duurzaam: true });
  const p = await h.preview(); assert.equal(p.status, 200); assert.equal(p.body.ok, true);
  const body = { previewId: p.body.preview.id, idempotencyKey: 'werk-broker-001', confirmed: true };
  async function worker() {
    const c = fork(path.join(__dirname, 'lib/experience-workos-pg-worker.js'), [], {
      env: { ...process.env, DATABASE_URL: iso.url, RTG_ENC_KEY: '' }, silent: true });
    kinderen.push(c);
    await new Promise((resolve, reject) => {
      c.once('error', reject); c.once('exit', code => reject(Error('Worker vroeg gestopt: ' + code)));
      c.once('message', m => m.ready ? resolve() : reject(Error(JSON.stringify(m))));
    });
    return c;
  }
  const run = c => new Promise((resolve, reject) => {
    c.once('message', m => m.result ? resolve(m.result) : reject(Error(m.error)));
    c.once('exit', code => { if (code) reject(Error('Worker gestopt: ' + code)); });
    c.send({ body });
  });
  return { h, vers, worker, run, body, p: p.body.preview };
}
function controle(h) {
  const w = h.data.werkruimtes.W, bewijs = h.leesRuwBewijs();
  assert.equal(h.experience.evidence('user-42').evidence.length, 0, 'geen zakelijke inhoud via de persoonlijke ingang');
  assert.equal(Object.keys(w.taken).length, 1); assert.equal(w.actiebonnen.length, 1);
  assert.equal(w.journaal.length, 1); assert.deepEqual(w.handelplannen, {});
  assert.equal(bewijs.evidence.length, 1); assert.equal(bewijs.integrity.valid, true);
  assert.equal(bewijs.evidence[0].result.actiebon.id, w.actiebonnen[0].id);
  return w.actiebonnen[0];
}

test('echte brokerpreview, bevestiging en geautoriseerde replay delen de drie-collectiepoort', { skip, timeout: 30000 }, async t => {
  const s = await stand(t);
  const weigering = await s.h.execute({ ...s.body, confirmed: false });
  assert.equal(weigering.status, 409); assert.equal(weigering.body.code, 'CONFIRMATION_REQUIRED');
  assert.equal(s.h.data.werkruimtes.W.taken, undefined);
  assert.ok(s.h.data.werkruimtes.W.handelplannen[s.p.parameters.planId]);
  const uit = await s.h.execute(s.body); assert.equal(uit.body.ok, true);
  const h = await s.vers(), opnieuw = await h.execute(s.body);
  assert.equal(opnieuw.body.replay, true); assert.equal(opnieuw.body.evidence.id, uit.body.evidence.id);
  controle(h);
  const bewijs = await h.bewijs();
  assert.equal(bewijs.status, 200); assert.equal(bewijs.body.evidence.length, 1);
  assert.equal(bewijs.body.evidence[0].result.actiebon.id, uit.body.actiebon.id);
  assert.equal(bewijs.body.integrity.independentlyVerifiable, false);
  await h.bewerk('werkruimtes', ws => { ws.W.leden.L.rollen = []; }, { duurzaam: true });
  const geweigerd = await h.execute(s.body);
  assert.equal(geweigerd.status, 403); assert.equal(geweigerd.body.evidence, undefined);
  const geweigerdeInzage = await h.bewijs();
  assert.equal(geweigerdeInzage.status, 403); assert.equal(geweigerdeInzage.body.evidence, undefined);
  controle(await s.vers());
});

test('brokerafrondingsfout rolt taak, plan, ontvangst en quotum gezamenlijk terug', { skip, timeout: 30000 }, async t => {
  const s = await stand(t), voor = structuredClone(s.h.data);
  s.h.fouten.naBroker = true;
  await assert.rejects(s.h.execute(s.body), /Testfout na brokerafronding/);
  const h = await s.vers(); assert.deepEqual(h.data, voor);
  assert.equal((await h.execute(s.body)).body.ok, true); controle(await s.vers());
});

test('twee echte processen bevestigen dezelfde brokerpreview zonder dubbel domeineffect', { skip, timeout: 30000 }, async t => {
  const s = await stand(t), a = await s.worker(), b = await s.worker(), slot = await s.h.pg.pool.connect();
  let resultaten;
  try {
    await slot.query('BEGIN');
    await slot.query('SELECT pg_advisory_xact_lock(hashtext($1)::bigint)', ['experiencePlatform']);
    resultaten = Promise.all([s.run(a), s.run(b)]);
    let n = 0; const einde = Date.now() + 5000;
    while (Date.now() < einde && n < 2) {
      n = (await s.h.pg.pool.query("SELECT count(*)::int AS n FROM pg_locks WHERE locktype='advisory' AND NOT granted AND database=(SELECT oid FROM pg_database WHERE datname=current_database())")).rows[0].n;
      if (n < 2) await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.equal(n, 2, 'beide processen staan aan dezelfde opslaggrendel');
  } finally { await slot.query('ROLLBACK'); slot.release(); }
  const uit = await resultaten;
  assert.deepEqual(uit.map(x => x.status), [200, 200]);
  assert.deepEqual(uit.map(x => x.body.replay).sort(), [false, true]);
  assert.equal(uit[0].body.evidence.id, uit[1].body.evidence.id);
  controle(await s.vers());
});

for (const fase of ['voor-commit', 'na-commit'])
test('echte broker herstelt na SIGKILL ' + fase + ' met dezelfde ontvangst', { skip, timeout: 30000 }, async t => {
  const s = await stand(t), voor = structuredClone(s.h.data), c = await s.worker();
  let antwoord = false; c.on('message', () => { antwoord = true; });
  const einde = new Promise(resolve => c.once('exit', (code, signal) => resolve({ code, signal })));
  c.send({ body: s.body, crash: fase });
  assert.deepEqual(await einde, { code: null, signal: 'SIGKILL' }); assert.equal(antwoord, false);
  const h = await s.vers();
  if (fase === 'voor-commit') assert.deepEqual(h.data, voor);
  const uit = await h.execute(s.body);
  assert.equal(uit.body.ok, true); assert.equal(uit.body.replay, fase === 'na-commit');
  const eind = await s.vers(), bon = controle(eind);
  assert.equal(uit.body.actiebon.id, bon.id);
  assert.equal(eind.data.tenants.T.contract.teller.n, fase === 'voor-commit' ? 2 : 3);
});

test('zakelijke broker gebruikt de actuele quota- en identiteitsgrens ook bij replay', { skip, timeout: 30000 }, async t => {
  const s = await stand(t, 2);
  assert.equal((await s.h.execute(s.body)).body.ok, true);
  const uit = await s.h.execute(s.body);
  assert.equal(uit.status, 429); assert.equal(uit.body.evidence, undefined);
  const verkeerd = await s.h.execute({ ...s.body, werkruimte: 'ANDER' });
  assert.notEqual(verkeerd.status, 200); assert.equal(verkeerd.body.evidence, undefined);
  controle(await s.vers());
});
