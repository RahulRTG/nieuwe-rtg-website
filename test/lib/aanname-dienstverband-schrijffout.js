'use strict';
// Alleen de eigen lege PostgreSQL-testdatabase: weiger de echte Concern-write.
const assert = require('node:assert/strict');
const { Pool } = require('../../server/pgwire');
module.exports = async ({ databaseUrl, post, ok, staat, besluit, registreer, herlaad }) => {
  const pool = new Pool({ connectionString: databaseUrl, max: 1 });
  const raw = async () => (await pool.query("SELECT val FROM kv WHERE key='concern' AND NOT weg")).rows[0].val;
  try {
    const wie = await registreer();
    ok(await post('supplier/apply', { code: 'KIKUNOI', name: 'SQL Herstel', func: 'Balie',
      contact: 'herstel@fixture.test' }, wie.token));
    const a = (await staat()).applications.find(x => x.name === 'SQL Herstel');
    assert.ok(a);
    const voor = await raw();
    await pool.query(`CREATE FUNCTION weiger_aanname() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'test: dienstverbandcommit geweigerd'; END $$`);
    await pool.query(`CREATE TRIGGER aanname_schrijffout BEFORE INSERT OR UPDATE ON kv
      FOR EACH ROW WHEN (NEW.key = 'concern') EXECUTE FUNCTION weiger_aanname()`);
    try {
      const r = await besluit(a.id, 'aannemen');
      assert.ok([200, 503].includes(r.status), JSON.stringify(r));
      if (r.status === 200) {
        assert.equal(r.body.direct.dienstverband.gemaakt, false);
        assert.equal(r.body.direct.dienstverband.herstelbaar, true);
      }
      assert.equal(await raw(), voor, 'ook het bronbewijs wordt door SQL teruggedraaid');
    } finally {
      await pool.query('DROP TRIGGER aanname_schrijffout ON kv');
      await pool.query('DROP FUNCTION weiger_aanname()');
    }
    await herlaad();
    const r = ok(await besluit(a.id, 'aannemen'));
    assert.ok(r.direct.dienstverband.employment);
    assert.equal(ok(await besluit(a.id, 'aannemen')).direct.dienstverband.employment,
      r.direct.dienstverband.employment);
    assert.equal(ok(await post('concern/mijnwerk', {}, wie.token)).werkplekken.length, 1);
    const emps = Object.values(JSON.parse(await raw()).employments).filter(e => e.id === r.direct.dienstverband.employment);
    assert.equal(emps.length, 1);
    assert.equal(emps[0].aannamebronnen.length, 1);
  } finally { await pool.end(); }
};
