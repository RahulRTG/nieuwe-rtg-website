'use strict';
/* Echte productie-accountmodus en PostgreSQL, met een onafhankelijke lezer.
   De vaste testidentiteit vervangt auth; de volledige routerpoort heeft een
   eigen HTTP-proef. Dit bewijst geen productie-inrichting of live loonbetaling. */
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const crypto = require('node:crypto'), { fork } = require('node:child_process');
const url = process.env.DATABASE_URL || process.env.PG_URL;
const skip = require('./infra').vereist('pg', !!url, 'aanname-accountcommit vereist echte PostgreSQL');

async function proef(t, intrekken) {
  const iso = await require('./lib/living-world-pg-database')(url);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-aanname-accountpg-'));
  const { Pool } = require('../server/pgwire'), pool = new Pool({ connectionString: iso.url, max: 1 });
  const workers = [], env = { ...process.env, NODE_ENV: 'production', DATABASE_URL: iso.url, PG_URL: '',
    RTG_STORE: 'postgres', REDIS_URL: '', RTG_ENC_KEY: '', RTG_KLOK: '',
    RTG_VAULT_KEY: crypto.randomBytes(32).toString('hex'), RTG_VAULT_RING: '',
    RTG_SECRET_KEY: crypto.randomBytes(32).toString('hex'), RTG_EXTERNE_AI_UIT: '1' };
  async function start(naam) {
    const child = fork(path.join(__dirname, 'fixtures/aanname-accountcommit-pg.cjs'), [], {
      cwd: path.join(__dirname, '..'), env: { ...env, RTG_DATA_DIR: path.join(tmp, naam) },
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
    workers.push(child); let log = '';
    child.stdout.on('data', b => { log += b; }); child.stderr.on('data', b => { log += b; });
    const info = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('Aannameworker startte niet: ' + log)), 30000);
      const klaar = fn => value => { clearTimeout(timer); fn(value); };
      child.once('error', klaar(reject)); child.once('message', klaar(resolve));
      child.once('exit', klaar(c => reject(Error('Aannameworker stopte (' + c + '): ' + log))));
    });
    return { child, base: 'http://127.0.0.1:' + info.port, memberId: info.memberId, log: () => log };
  }
  async function stop(child) {
    if (child.exitCode !== null || child.signalCode !== null) return;
    await new Promise(resolve => { child.once('exit', resolve); child.kill('SIGKILL'); });
  }
  async function api(w, pad, timeout = 20000) {
    const r = await fetch(w.base + pad, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: '{}', signal: AbortSignal.any([t.signal, AbortSignal.timeout(timeout)]) });
    return { status: r.status, body: await r.json() };
  }
  const inspectie = async w => {
    const r = await fetch(w.base + '/inspectie'), d = await r.json();
    assert.equal(r.status, 200, JSON.stringify(d) + '\n' + w.log().slice(-3000));
    return d;
  };
  async function lees() {
    const staff = (await pool.query("SELECT id,member_id,active FROM supplier_staff WHERE supplier_code='AANNAMEPG' ORDER BY id")).rows;
    const kv = (await pool.query("SELECT key,val FROM kv WHERE key IN ('concern','staffInvites') AND NOT weg")).rows;
    const data = Object.fromEntries(kv.map(r => [r.key, JSON.parse(r.val)]));
    return { staff, data };
  }
  const goed = r => { assert.equal(r.status, 200, JSON.stringify(r)); return r.body; };
  let w, memberId, staffId, employment, entiteit;
  try {
    w = await start('eerste'); memberId = w.memberId;
    assert.equal((await inspectie(w)).accountsTransactioneel, true);
    entiteit = goed(await api(w, '/voorbereid')).entiteit;
    await t.test('databaseweigering tijdens activering publiceert geen actieve plek of arbeidsrelatie', async () => {
      await pool.query(`CREATE FUNCTION fixture_aanname_stop() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN IF NEW.supplier_code='AANNAMEPG' AND NEW.active=1 THEN
          RAISE EXCEPTION 'fixture: accountactivering geweigerd'; END IF; RETURN NEW; END $$`);
      await pool.query('CREATE TRIGGER fixture_aanname_stop BEFORE INSERT OR UPDATE ON supplier_staff FOR EACH ROW EXECUTE FUNCTION fixture_aanname_stop()');
      let r;
      try { r = await api(w, '/aanname'); }
      finally {
        await pool.query('DROP TRIGGER fixture_aanname_stop ON supplier_staff');
        await pool.query('DROP FUNCTION fixture_aanname_stop()');
      }
      assert.equal(r.status, 503, JSON.stringify(r));
      const d = await lees();
      assert.equal(d.staff.filter(s => Number(s.active) === 1).length, 0, 'geen actieve plek in PostgreSQL');
      assert.equal(Object.keys(d.data.concern?.employments || {}).length, 0,
        'geen arbeidsrelatie na afgewezen accountcommit');
    });
    await t.test(intrekken ? 'intrekking vóór activeringscommit houdt de personeelsplek gesloten'
      : 'herhaling herstelt dezelfde aanname en bevestigt account en dienstverband duurzaam', async () => {
      await stop(w.child); w = await start('na-schrijffout');
      assert.equal((await inspectie(w)).staff.length, 0, 'de koude cache volgt de geweigerde activering');
      // Beide workers lezen dezelfde inactieve plek. De tweede commit eerst;
      // de eerste moet een conflict melden, zonder een tweede plek of 503.
      goed(await api(w, '/pauzeer-activering'));
      const bereikt = new Promise((resolve, reject) => {
        const timer = setTimeout(() => { w.child.off('message', hoor); reject(Error('Activeringspauze niet bereikt')); }, 15000);
        const hoor = m => { if (m?.soort === 'activering-klaar') {
          clearTimeout(timer); w.child.off('message', hoor); resolve();
        } };
        w.child.on('message', hoor);
      });
      const lopend = api(w, '/aanname', 60000);
      lopend.catch(() => {}); // hieronder afwachten, ook als het wachten op IPC faalt
      let ander, tweede;
      try {
        await bereikt; ander = await start('tweede-schrijver');
        tweede = goed(await api(ander, intrekken ? '/intrek-uitnodiging' : '/aanname'));
      } finally { w.child.send({ soort: 'hervat-activering' }); }
      const conflict = await lopend;
      if (intrekken) {
        assert.equal(conflict.status, 409);
        const d = await lees();
        assert.equal(d.staff.filter(s => Number(s.active) === 1).length, 0,
          'ingetrokken uitnodiging activeert geen personeelsplek');
        assert.equal(Object.keys(d.data.concern?.employments || {}).length, 0);
        await stop(w.child); w = await start('koud-na-intrekking');
        assert.equal((await api(w, '/aanname')).status, 403);
        assert.equal((await inspectie(w)).staff.length, 0);
        return;
      }
      const r = goed(await api(w, '/aanname')); staffId = r.staffId; employment = r.dienstverband.employment;
      assert.equal(tweede.staffId, staffId); assert.equal(tweede.dienstverband.employment, employment);
      await stop(ander.child);
      assert.equal(conflict.status, 409, 'gelijktijdige activering blijft een conflict, geen opslagstoring');
      assert.ok(staffId); assert.ok(employment);
      const d = await lees();
      assert.equal(d.staff.length, 1, 'geen achtergelaten tweede personeelsplek');
      assert.equal(Number(d.staff[0].id), Number(staffId));
      assert.equal(Number(d.staff[0].member_id), Number(memberId));
      assert.equal(Number(d.staff[0].active), 1);
      const i = await inspectie(w); assert.equal(i.werk.werkplekken.length, 1);
      assert.equal(i.werk.werkplekken[0].employment, employment);
      assert.equal(r.dienstverband.entiteit, entiteit);
    });
    if (intrekken) return;
    await t.test('SIGKILL en koude cache behouden de identiteit; retry maakt niets opnieuw', async () => {
      const voor = await lees(); await stop(w.child); w = await start('herstart');
      assert.equal(Number(w.memberId), Number(memberId));
      assert.equal((await inspectie(w)).staff.length, 1);
      const r = goed(await api(w, '/aanname'));
      assert.equal(r.staffId, staffId); assert.equal(r.dienstverband.employment, employment);
      assert.equal(r.herhaald, true); assert.deepEqual(await lees(), voor);
    });
    await t.test('beëindigen en intrekken blijven na retry en koude herstart gesloten', async () => {
      goed(await api(w, '/beeindig'));
      const afgesloten = (await lees()).data.concern.employments[employment];
      assert.ok(afgesloten.beeindigd); assert.ok(afgesloten.tot);
      const r = goed(await api(w, '/aanname'));
      assert.equal(r.dienstverband.employment, employment); assert.equal(r.dienstverband.beeindigd, true);
      goed(await api(w, '/intrek')); await stop(w.child); w = await start('ingetrokken');
      assert.equal((await api(w, '/aanname')).status, 403);
      assert.equal((await inspectie(w)).staff.length, 0);
      // De einddatum is inclusief. Herhaling bewaart het beëindigingsbesluit;
      // een personeelsintrekking verandert geen juridische einddatum.
      assert.deepEqual((await lees()).data.concern.employments[employment], afgesloten);
      assert.equal((await lees()).staff.filter(s => Number(s.active) === 1).length, 0);
    });
  } finally {
    for (const child of workers) await stop(child);
    await pool.end(); await iso.close(); fs.rmSync(tmp, { recursive: true, force: true });
  }
}
for (const intrekken of [false, true]) test('aanname: productie-accountcommit met ' +
  (intrekken ? 'gelijktijdige intrekking' : 'gelijktijdig herstel en herstart'),
{ skip, timeout: 120000 }, t => proef(t, intrekken));
