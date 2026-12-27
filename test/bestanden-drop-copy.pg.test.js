/* COPY plus existing request audit on an isolated real PostgreSQL database. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { Pool } = require('../server/pgwire');
const source = process.env.DATABASE_URL || process.env.PG_URL;
const skip = require('./infra').vereist('pg', !!source, 'COPY requires a real PostgreSQL test server');
test('COPY source receipt, recipient object and request audit commit atomically on PostgreSQL', { skip, timeout: 120000 }, async t => {
  const iso = await require('./lib/living-world-pg-database')(source);
  const pool = new Pool({ connectionString: iso.url, max: 2 });
  try {
    const read = async key => {
      const r = await pool.query('SELECT val FROM kv WHERE key=$1 AND NOT weg', [key]);
      return r.rows[0] ? JSON.parse(r.rows[0].val) : undefined;
    };
    const result = await require('./lib/bestanden-drop-copy-http')(t,
      { RTG_STORE: 'postgres', DATABASE_URL: iso.url, PG_URL: '' }, async ({ accept, srv, inventory }) => {
        const before = await read('bestanden');
        await pool.query("CREATE FUNCTION drop_copy_audit_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic copy audit refusal'; END $$");
        await pool.query("CREATE TRIGGER drop_copy_audit_failure BEFORE INSERT OR UPDATE ON kv FOR EACH ROW WHEN (NEW.key IN ('handelingLog','apiSpoor')) EXECUTE FUNCTION drop_copy_audit_failure()");
        const denied = await accept(); assert.equal(denied.status, 503, JSON.stringify(denied));
        assert.deepEqual(await read('bestanden'), before, 'failed audit must roll back BOTH boards and receipt');
        await pool.query('DROP TRIGGER drop_copy_audit_failure ON kv');
        await require('./helper').wachtOpWaarde(async () => (await fetch(srv.base + '/api/ready')).status === 200,
          { ms: 15000, stap: 100, wat: 'COPY source writable after injected audit failure' });
        assert.equal((await inventory()).length, 0);
      });
    const all = await read('bestanden'), boards = Object.values(all);
    const intent = boards.map(b => b.dropIntents?.[result.body.intentId]).find(Boolean);
    assert.deepEqual(intent.receipt, result.receipt);
    assert.equal(intent.requests.filter(r => r.action === 'accept').length, 1);
    assert.equal(boards.flatMap(b => b.items || []).filter(it => it.id === result.receipt.object.id).length, 1);
    const audit = (await read('handelingLog')).filter(r => r.pad === '/api/bestanden/drop/accept' && r.stand === 'vastgelegd' && /bestanden/.test(r.collecties || ''));
    assert.ok(audit.length > 0);
  } finally { await pool.end(); await iso.close(); }
});
