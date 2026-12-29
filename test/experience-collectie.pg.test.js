'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { fork } = require('node:child_process'), path = require('node:path');
const url = process.env.DATABASE_URL || process.env.PG_URL;
const skip = require('./infra').vereist('pg', !!url, 'Experience-meerprocesproef vereist PostgreSQL');

test('twee echte processen bevestigen dezelfde attention eenmaal; nieuw proces herhaalt dezelfde ontvangst',
{ skip, timeout: 30000 }, async t => {
  const iso = await require('./lib/living-world-pg-database')(url);
  const { maakPg } = require('../server/pg');
  const admin = maakPg({ url: iso.url, merge3: require('../server/db/merge').merge3,
    kluis: require('../server/kluis'), log: { warn() {} } });
  const children = [], engines = [];
  t.after(async () => {
    for (const c of children) if (c.exitCode === null && c.signalCode === null) {
      await new Promise(resolve => { c.once('exit', resolve); c.kill('SIGKILL'); });
    }
    await Promise.allSettled([...engines, admin].map(pg => pg.sluit()));
    await iso.close();
  });
  await admin.schema();
  const h = await require('./lib/experience-pg-worker')(iso.url); engines.push(h.pg);
  const key = 'pg-actor', boot = h.experience.bootstrap({ key, world: 'work' });
  const p = h.experience.preview(key, { intent: 'attention.acknowledge', version: 1,
    contextId: boot.currentContext.id,
    parameters: { world: 'work', attentionId: boot.projection.attention[0].id } }, null, () => null);
  assert.equal(p.ok, true);
  // buiten een verzoek legt niemand de preview vast, en een stap die niets doet ook niet: hier uitdrukkelijk
  await h.bewerkCollectie({ experiencePlatform: 'kaart' }, () => null, { duurzaam: true, nuVast: true });
  const opdracht = { key, body: { previewId: p.preview.id, confirmed: true, idempotencyKey: 'pg-zelfde-001' } };
  async function worker() {
    const c = fork(path.join(__dirname, 'lib/experience-pg-worker.js'), [], {
      env: { ...process.env, DATABASE_URL: iso.url, RTG_ENC_KEY: '' }, silent: true
    });
    children.push(c);
    await new Promise((resolve, reject) => {
      c.once('error', reject); c.once('exit', code => reject(Error('worker vroeg gestopt: ' + code)));
      c.once('message', m => m.ready ? resolve() : reject(Error(JSON.stringify(m))));
    });
    return () => new Promise((resolve, reject) => {
      c.once('message', m => m.result ? resolve(m.result) : reject(Error(m.error)));
      c.send(opdracht);
    });
  }
  const eerste = await worker(), tweede = await worker(), slot = await admin.pool.connect();
  let resultaten;
  try {
    await slot.query('BEGIN');
    await slot.query("SELECT pg_advisory_xact_lock(hashtext('experiencePlatform')::bigint)");
    resultaten = Promise.all([eerste(), tweede()]);
    let wachtenden = 0;
    const einde = Date.now() + 5000;
    while (Date.now() < einde && wachtenden < 2) {
      wachtenden = (await admin.pool.query("SELECT count(*)::int AS n FROM pg_locks WHERE locktype='advisory' AND NOT granted AND database=(SELECT oid FROM pg_database WHERE datname=current_database())")).rows[0].n;
      if (wachtenden < 2) await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.equal(wachtenden, 2, 'beide processen wachten op dezelfde databasegrendel');
  } finally { await slot.query('ROLLBACK'); slot.release(); }
  const uit = await resultaten;
  assert.ok(uit.every(x => x.ok), JSON.stringify(uit));
  assert.equal(uit.filter(x => x.replay).length, 1);
  assert.equal(uit[0].evidence.id, uit[1].evidence.id);
  const derde = await worker(), replay = await derde();
  assert.equal(replay.replay, true); assert.equal(replay.evidence.id, uit[0].evidence.id);
  const vers = await require('./lib/experience-pg-worker')(iso.url); engines.push(vers.pg);
  assert.equal(vers.experience.evidence(key).evidence.length, 1);
  assert.equal(vers.experience.evidence(key).integrity.valid, true);
  assert.equal(vers.experience.evidence('ander').evidence.length, 0);
  assert.equal(vers.experience.bootstrap({ key, world: 'work' }).projection.attention[0].lifecycle, 'ACKNOWLEDGED');
});

test('PostgreSQL: echte HTTP-attentionketen bewaart status en bewijs over een harde herstart',
{ skip, timeout: 60000 }, async t => {
  const fs = require('node:fs'), os = require('node:os');
  const { startServer, stopHard, stopNet } = require('./helper');
  const iso = await require('./lib/living-world-pg-database')(url);
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-experience-pg-http-'));
  let srv, token;
  t.after(async () => {
    if (srv) await stopHard(srv.child);
    await iso.close(); fs.rmSync(map, { recursive: true, force: true });
  });
  const start = async () => { srv = await startServer({ env: {
    DATABASE_URL: iso.url, PG_URL: '', RTG_STORE: 'postgres', RTG_DATA_DIR: map,
    RTG_ENC_KEY: '', REDIS_URL: '', SMTP_URL: '', RTG_AI_UIT: '1'
  } }); };
  const leesPasgeschiedenis = async () => {
    const h = await require('./lib/experience-pg-worker')(iso.url);
    try { return h.db.data.pasOvergangen || {}; }
    finally { await h.pg.sluit(); }
  };
  const api = async (pad, body = {}) => {
    const r = await fetch(srv.base + pad, { method: 'POST', signal: AbortSignal.timeout(15000),
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: JSON.stringify(body) });
    const data = await r.json(); assert.equal(r.status, 200, pad + ': ' + JSON.stringify(data)); return data;
  };
  await start();
  const seedOvergangen = await leesPasgeschiedenis();
  assert.ok(Object.keys(seedOvergangen).length > 0, 'demo-opstart bewaart pasgeschiedenis in PostgreSQL');
  for (const rijen of Object.values(seedOvergangen)) {
    assert.equal(rijen.length, 1, 'geen dubbele seed-overgang');
    assert.equal(rijen[0].bron, 'aanmaak');
  }
  const registratie = await api('/api/auth/register', { name: 'PG Experience', email: 'pg-experience@rtg.test',
    phone: '0612345678', password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg' });
  token = registratie.token; assert.ok(token);
  assert.equal(registratie.state.user.tier, 'guest', 'een aanvraag verleent geen betaald recht');
  const gratis = await fetch(srv.base + '/api/experience/bootstrap', { method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: '{}' });
  assert.equal(gratis.status, 403);
  await stopNet(srv.child); srv = null;
  // Expliciete historische betaalde testpersona, alleen in deze eigen database.
  // Dit is opslagbewijs; geen claim over betaling of toelating.
  const pool = new (require('../server/pgwire').Pool)({ connectionString: iso.url, max: 1 });
  try {
    const betaald = await pool.query("UPDATE users SET tier='rtg' WHERE codename=$1 AND tier='guest'",
      [registratie.state.user.codename]);
    assert.equal(betaald.rowCount, 1);
  } finally { await pool.end(); }
  await start();
  await api('/api/agenda/toevoegen', { titel: 'PG attention', datum: new Date().toISOString().slice(0, 10), tijd: '23:45' });
  const b = await api('/api/experience/bootstrap', { world: 'work' });
  const item = b.projection.attention.find(a => a.title === 'PG attention'); assert.ok(item);
  const p = await api('/api/experience/intent/preview', { intent: 'attention.acknowledge', version: 1,
    contextId: b.currentContext.id, parameters: { world: 'work', attentionId: item.id } });
  const opdracht = { previewId: p.preview.id, confirmed: true, idempotencyKey: 'pg-http-attention-001' };
  const uit = await api('/api/experience/intent/execute', opdracht);
  assert.equal(uit.attention.lifecycle, 'ACKNOWLEDGED');
  await stopHard(srv.child); srv = null; await start();
  const naHerstart = await leesPasgeschiedenis();
  for (const [key, rijen] of Object.entries(seedOvergangen))
    assert.deepEqual(naHerstart[key], rijen, 'herstart bewaart seed-overgang zonder duplicatie');
  const replay = await api('/api/experience/intent/execute', opdracht);
  assert.equal(replay.evidence.id, uit.evidence.id);
  const bewijs = await api('/api/experience/evidence');
  assert.equal(bewijs.evidence.filter(e => e.id === uit.evidence.id).length, 1);
  assert.equal(bewijs.integrity.valid, true);
  const vers = await api('/api/experience/bootstrap', { world: 'work' });
  assert.equal(vers.projection.attention.find(a => a.id === item.id).lifecycle, 'ACKNOWLEDGED');
});
