/* Real PostgreSQL fault injection at the existing request-audit boundary.
   No alternate Drop store or artificial successful commit is used. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { Pool } = require('../server/pgwire');
const source = process.env.DATABASE_URL || process.env.PG_URL;
const skip = require('./infra').vereist('pg', !!source, 'REQUEST requires an isolated PostgreSQL test server');
test('REQUEST and separate COPY answer roll back on audit failure and concurrent retries share one receipt', { skip, timeout: 120000 }, async () => {
  const iso = await require('./lib/living-world-pg-database')(source);
  const pool = new Pool({ connectionString: iso.url, max: 2 });
  try {
    const read = async key => {
      const r = await pool.query('SELECT val FROM kv WHERE key=$1 AND NOT weg', [key]);
      return r.rows[0] ? JSON.parse(r.rows[0].val) : undefined;
    };
    const seen = [];
    const result = await require('./lib/bestanden-drop-request-http')(
      { RTG_STORE: 'postgres', DATABASE_URL: iso.url, PG_URL: '' }, async ({ phase, accept, srv }) => {
        const before = await read('bestanden'); seen.push(phase);
        await pool.query("CREATE FUNCTION drop_request_audit_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic request audit refusal'; END $$");
        await pool.query("CREATE TRIGGER drop_request_audit_failure BEFORE INSERT OR UPDATE ON kv FOR EACH ROW WHEN (NEW.key IN ('handelingLog','apiSpoor')) EXECUTE FUNCTION drop_request_audit_failure()");
        await accept(503);
        assert.deepEqual(await read('bestanden'), before, phase + ': no acknowledgement, copy metadata or receipt may survive audit failure');
        await pool.query('DROP TRIGGER drop_request_audit_failure ON kv');
        await pool.query('DROP FUNCTION drop_request_audit_failure()');
        await require('./helper').wachtOpWaarde(async () => (await fetch(srv.base + '/api/ready')).status === 200,
          { ms: 15000, stap: 100, wat: 'REQUEST source writable after injected audit failure' });
      });
    assert.deepEqual(seen, ['request', 'answer']);
    const boards = Object.values(await read('bestanden'));
    const intents = boards.flatMap(board => Object.values(board.dropIntents || {}));
    for (const intent of [result.request, result.answer]) {
      assert.deepEqual(intents.find(r => r.id === intent.intentId).receipt, intent.receipt);
    }
    assert.equal(boards.flatMap(board => board.items || []).filter(file => file.id === result.answer.receipt.object.id).length, 1);
    const request = intents.find(r => r.id === result.request.intentId);
    assert.equal(request.epoch, 1, 'only later explicit request closure increments its epoch');
    assert.ok(request.revokedAt);
    const audit = (await read('handelingLog')).filter(r => r.pad === '/api/bestanden/drop/accept' && r.stand === 'vastgelegd' && /bestanden/.test(r.collecties || ''));
    assert.ok(audit.length >= 2, 'both distinct effects have committed owner audit');
  } finally { await pool.end(); await iso.close(); }
});
