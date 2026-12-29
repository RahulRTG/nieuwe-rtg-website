/* Real PostgreSQL account participant and request commit. The contract's actor
   selection is a fixture: this does not qualify shared-session authorization. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { randomUUID } = require('node:crypto');
const { wachtOpWaarde } = require('./helper');
const url = process.env.DATABASE_URL || process.env.PG_URL;
const skip = require('./infra').vereist('pg', !!url, 'CONTINUITY storage needs isolated PostgreSQL');
test('CONTINUITY checkpoint, receipt, revocation and owner audit share the PostgreSQL account commit',
  { skip, timeout: 120000 }, async t => {
    const iso = await require('./lib/living-world-pg-database')(url);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-continuity-pg-'));
    Object.assign(process.env, { DATABASE_URL: iso.url, PG_URL: '', RTG_DATA_DIR: dir,
      NODE_ENV: 'test', RTG_MAGNAAT_TEST: '1' });
    const store = require('../server/pg').maakPg({ url: iso.url,
      merge3: require('../server/db/merge').merge3, kluis: require('../server/kluis'), log: { warn() {} } });
    await store.schema();
    const accounts = require('../server/accounts'); accounts.init(); await accounts.startPostgres();
    const S = require('../server/accounts/state'), mirror = require('../server/accounts/mirror');
    const tx = require('../server/accounts/transactie'), context = require('../server/db/verzoekcontext');
    const gebonden = require('../server/accounts/gebonden');
    let raw = {}, chain = Promise.resolve(), userId;
    const db = {};
    Object.defineProperty(db, 'data', { get: () => context.dataVoor(raw), set: v => { if (!context.zetWortel(v)) raw = v; } });
    const state = { db, getRuweData: () => raw, setRuweData: v => { raw = v; } };
    const slot = fn => { const r = chain.then(fn, fn); chain = r.catch(() => {}); return r; };
    const boundary = require('../server/db/postgres-verzoeken')({ store: 'postgres', db, state,
      motor: () => store, slot, basisKlaar: () => true }); boundary.gestart();
    const web = require('../server/web'), app = web(); app.use(boundary.middleware()); app.use(web.json());
    const source = 'SOURCE123456', target = 'TARGET123456';
    app.post('/seed', async (_req, res) => {
      tx.begin();
      const user = await accounts.createUser({ email: 'continuity-storage@example.test', password: 'synthetic-123', realName: 'Storage', tier: 'rtg' });
      userId = user.id;
      accounts.wijzigWorkspaceContinuity(userId, md => ({ bewaar: true,
        waarde: require('../server/kern/workspace-voorkeur').zet(md, { order: ['work', 'travel'], active: 'work' }) }));
      db.data.bewijs = [{ kind: 'continuity-storage-fixture' }]; context.noteerSave();
      res.json({ ok: true });
    });
    const contract = require('../server/kern/workspace-continuity-contract')({ enabled: () => true,
      authorize: c => c.key === 'user-' + userId && [source, target].includes(c.sid) });
    for (const action of ['prepare', 'offer', 'accept', 'revoke', 'read', 'status']) app.post('/' + action, async (req, res) => {
      const c = { key: 'user-' + userId, sid: ['accept', 'read'].includes(action) ? target : source };
      const result = accounts.wijzigWorkspaceContinuity(userId, md => {
        const retry = require('../server/kern/workspace-continuity-retry')(md, c, action, req.body, req.get('Idempotency-Key'));
        if (retry.error) return { bewaar: false, waarde: retry };
        const before = JSON.stringify(md.interface.continuityIntents);
        const value = contract.execute(md, c, action, req.body);
        if (value.error) return { bewaar: false, waarde: value };
        const changed = before !== JSON.stringify(md.interface.continuityIntents);
        const recorded = retry.record(value);
        if (recorded.error) return { bewaar: false, waarde: recorded };
        if (changed) {
          const audit = require('../server/kern/workspace-audit').noteer(md, { action: 'workspace.continuity.' + action,
            owner: 'workspace', phase: 'completed', workspaceId: value.intentId }, c.key, new Date().toISOString());
          assert.equal(audit.error, undefined);
        }
        return { bewaar: changed || recorded.changed, waarde: value };
      });
      if (!result.error && ['prepare', 'offer', 'accept', 'revoke'].includes(action)) {
        db.data.bewijs = (db.data.bewijs || []).concat([{ action, intentId: result.intentId }]); context.noteerSave();
      }
      res.status(result.error ? result.status : 200).json(result);
    });
    const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    const base = 'http://127.0.0.1:' + server.address().port;
    const post = async (action, body = {}, status = 200) => {
      const r = await fetch(base + '/' + action, { method: 'POST', headers: { 'Content-Type': 'application/json',
        'Idempotency-Key': body.operationId || body.intentId || randomUUID() }, body: JSON.stringify(body) });
      const value = await r.json(); assert.equal(r.status, status, JSON.stringify(value)); return value;
    };
    const row = async () => (await store.pool.query('SELECT id, member_state FROM users WHERE id=$1', [userId])).rows[0];
    const saved = async () => JSON.parse(gebonden.lees('member_state', await row()));
    const confirm = i => ({ intentId: i.intentId, expectedVersion: i.version, confirmationDigest: i.confirmationDigest });
    const realCommit = mirror.commitAccountWijzigingen;
    let draft, offered, accepted;
    try {
      await post('seed');
      await t.test('non-production shared writes require a real request and publish only after commit', async () => {
        assert.throws(() => accounts.wijzigWorkspaceContinuity(userId, () => ({ bewaar: false })), { code: 'PG_ACCOUNTS_GEEN_REQUEST' });
        draft = await post('prepare', { operationId: randomUUID(), targetSession: target, expectedRevision: 1 });
        offered = await post('offer', confirm(draft));
        assert.equal((await saved()).interface.continuityIntents[draft.intentId].state, 'OFFERED');
      });
      await t.test('an account created inside the request commit is not written a second time by the mirror queue', async () => {
        const before = await row();
        await store.pool.query('CREATE TABLE continuity_echo (id bigint)');
        await store.pool.query("CREATE FUNCTION continuity_echo_trg() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN INSERT INTO continuity_echo VALUES (NEW.id); RETURN NEW; END $$");
        await store.pool.query('CREATE TRIGGER continuity_echo_trg BEFORE INSERT OR UPDATE ON users FOR EACH ROW EXECUTE FUNCTION continuity_echo_trg()');
        // An account outside a request does use the queue; the queue writes in order, so its arrival closes the round.
        const other = await accounts.createUser({ email: 'continuity-queue@example.test', password: 'synthetic-123', realName: 'Queue', tier: 'rtg' });
        const seen = async () => (await store.pool.query('SELECT id FROM continuity_echo')).rows.map(r => Number(r.id));
        await wachtOpWaarde(async () => (await seen()).includes(other.id));
        const echo = (await seen()).filter(id => id !== other.id);
        await store.pool.query('DROP TRIGGER continuity_echo_trg ON users'); await store.pool.query('DROP FUNCTION continuity_echo_trg()'); await store.pool.query('DROP TABLE continuity_echo');
        assert.deepEqual(echo, []); assert.deepEqual(await row(), before);
      });
      await t.test('backend failure after the account write rolls back receipt and audit together', async () => {
        const before = await saved(), collection = (await store.pool.query("SELECT val FROM kv WHERE key='bewijs'")).rows[0].val; let reached = false;
        mirror.commitAccountWijzigingen = async (client, changes) => {
          await realCommit(client, changes); reached = true;
          const inTx = (await client.query('SELECT id, member_state FROM users WHERE id=$1', [userId])).rows[0];
          assert.equal(JSON.parse(gebonden.lees('member_state', inTx)).interface.continuityIntents[draft.intentId].state, 'ACCEPTED');
          await client.query('SELECT pg_terminate_backend(pg_backend_pid())').catch(() => {});
          throw Object.assign(new Error('synthetic commit interruption'), { code: 'ECONNRESET' });
        };
        try { await post('accept', confirm(offered), 503); } finally { mirror.commitAccountWijzigingen = realCommit; }
        assert.equal(reached, true); assert.deepEqual(await saved(), before);
        assert.equal((await store.pool.query("SELECT val FROM kv WHERE key='bewijs'")).rows[0].val, collection);
        assert.deepEqual(accounts.getMemberState(userId, { streng: true }), before);
        assert.equal(tx.bezet(), false);
        await accounts.startPostgres(); await boundary.herstelNu();
      });
      await t.test('retry commits one receipt and one accept audit', async () => {
        accepted = await post('accept', confirm(offered));
        assert.deepEqual(await post('accept', confirm(offered)), accepted);
        const md = await saved();
        assert.deepEqual(md.interface.continuityIntents[draft.intentId].receipt, accepted.receipt);
        assert.equal(md.interface.continuityIntents[draft.intentId].requests.filter(e => e.action === 'accept').length, 1);
        const audit = require('../server/kern/workspace-audit').lees(md);
        assert.equal(audit.filter(x => x.action === 'workspace.continuity.accept').length, 1);
      });
      await t.test('a current read is validated without writing the account row', async () => {
        await store.pool.query("CREATE FUNCTION continuity_no_update() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'read must not update account'; END $$");
        await store.pool.query('CREATE TRIGGER continuity_no_update BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION continuity_no_update()');
        try { assert.equal((await post('status', { intentId: draft.intentId })).status, 'ACCEPTED'); }
        finally { await store.pool.query('DROP TRIGGER continuity_no_update ON users'); await store.pool.query('DROP FUNCTION continuity_no_update()'); }
      });
      await t.test('a stale account snapshot cannot replace a durable revocation', async () => {
        const old = await row(); const ref = { intentId: draft.intentId };
        await post('revoke', ref);
        const durable = await row(), revoked = await saved();
        assert.equal(revoked.interface.continuityIntents[draft.intentId].epoch, 1);
        assert.deepEqual(revoked.interface.continuityIntents[draft.intentId].receipt, accepted.receipt);
        S.db.prepare('UPDATE users SET member_state=? WHERE id=?').run(old.member_state, userId);
        await post('accept', confirm(offered), 409);
        assert.equal((await row()).member_state, durable.member_state);
        await accounts.startPostgres(); await boundary.herstelNu();
        await post('read', ref, 410);
        assert.equal((await post('status', ref)).status, 'REVOKED');
      });
    } finally {
      mirror.commitAccountWijzigingen = realCommit; boundary.stop();
      await new Promise(resolve => { server.close(resolve); server.closeAllConnections(); });
      await accounts.flushBijAfsluiten(); await store.sluit(); S.db.close();
      await iso.close(); fs.rmSync(dir, { recursive: true, force: true });
    }
  });
