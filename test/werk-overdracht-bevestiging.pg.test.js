/* Existing WorkOS HTTP owner and PostgreSQL request commit. The fixture uses
   development member tokens: this proves persistence, not RTG account login. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const source = process.env.DATABASE_URL || process.env.PG_URL;
const skip = require('./infra').vereist('pg', !!source, 'HANDOFF confirmation requires isolated PostgreSQL');
test('HANDOFF confirmation, assignee, history and receipt share the durable owner boundary', { skip, timeout: 120000 }, async t => {
  const iso = await require('./lib/living-world-pg-database')(source);
  const { Pool } = require('../server/pgwire'), pool = new Pool({ connectionString: iso.url, max: 2 });
  let f;
  t.after(async () => { try { if (f) await f.sluit(); } finally { await pool.end(); await iso.close(); } });
  f = await require('./lib/werk-overdracht')({ DATABASE_URL: iso.url, PG_URL: '', RTG_STORE: 'postgres',
    RTG_ENC_KEY: '', REDIS_URL: '', RTG_AI_UIT: '1', RTG_PUSH_UIT: '1' });
  const lees = async () => {
    const r = await pool.query("SELECT val FROM kv WHERE key='werkruimtes' AND NOT weg");
    return JSON.parse(r.rows[0].val)[f.eigenaar.context.werkruimte];
  };
  const voorstel = await f.invoer('voorstellen');
  assert.equal((await f.schrijf(voorstel)).status, 200);
  const neem = await f.invoer('aannemen', f.vervanger.context), before = await lees();
  assert.match(neem.confirmationDigest, /^[a-f0-9]{64}$/);
  assert.equal(before.taken[f.taakId].wieId, f.eigenaar.id);
  await f.herstart();
  assert.equal((await f.invoer('aannemen', f.vervanger.context)).confirmationDigest, neem.confirmationDigest);
  await pool.query("CREATE FUNCTION handoff_audit_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic handoff audit refusal'; END $$");
  await pool.query("CREATE TRIGGER handoff_audit_failure BEFORE INSERT OR UPDATE ON kv FOR EACH ROW WHEN (NEW.key IN ('handelingLog','apiSpoor')) EXECUTE FUNCTION handoff_audit_failure()");
  try {
    assert.equal((await f.schrijf(neem)).status, 503);
    assert.deepEqual(await lees(), before, 'failed audit leaves no assignee, history or receipt write');
  } finally { await pool.query('DROP TRIGGER handoff_audit_failure ON kv'); }
  await require('./helper').wachtOpWaarde(async () => (await fetch(f.base + '/api/ready')).status === 200,
    Boolean, { timeout: 10000, interval: 100, naam: 'HANDOFF PostgreSQL recovery' });
  const replies = await Promise.all([f.schrijf(neem), f.schrijf(neem)]);
  const confirmed = replies.find(r => r.status === 200);
  assert.ok(confirmed, JSON.stringify(replies));
  // The request CAS may reject the losing concurrent attempt. A fresh exact
  // retry must resolve the existing receipt, never perform a second handoff.
  for (const r of replies) {
    assert.ok([200, 409].includes(r.status), JSON.stringify(r.body));
    const resolved = r.status === 409 ? await f.schrijf(neem) : r;
    assert.equal(resolved.status, 200); assert.deepEqual(resolved.body, confirmed.body);
  }
  let w = await lees(), taak = w.taken[f.taakId];
  assert.equal(taak.wieId, f.vervanger.id);
  assert.equal(taak.overdrachtHistorie.filter(h => h.handeling === 'aannemen').length, 1);
  assert.equal(Object.keys(w.praktijkBonnen).length, Object.keys(before.praktijkBonnen).length + 1);
  await f.herstart(); assert.deepEqual((await f.schrijf(neem)).body, confirmed.body);
  const terug = await f.invoer('teruggeven', f.vervanger.context);
  assert.equal((await f.schrijf({ ...terug, confirmationDigest: neem.confirmationDigest })).status, 409);
  assert.equal((await lees()).taken[f.taakId].wieId, f.vervanger.id);
  assert.equal((await f.schrijf(terug)).status, 200);
  w = await lees(); taak = w.taken[f.taakId];
  assert.equal(taak.wieId, f.eigenaar.id); assert.equal(taak.overdracht, null);
  assert.equal(taak.overdrachtHistorie.length, 3);
});
