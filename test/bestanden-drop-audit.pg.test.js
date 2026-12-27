/* Real HTTP -> member authority -> Bestanden -> PostgreSQL request audit.
   A failed audit write must roll back a Drop grant/revocation in the same commit.
   Only a newly created synthetic database is used; no production qualification. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { Pool } = require('../server/pgwire');
const { FIXTURE } = require('../server/kern/bestanden-drop-contract');
const source = process.env.DATABASE_URL || process.env.PG_URL;
const skip = require('./infra').vereist('pg', !!source, 'Drop HTTP audit requires a real PostgreSQL test server');

test('Drop acceptance and revocation commit with the existing HTTP audit or neither commits', { skip, timeout: 120000 }, async t => {
  const { startServer, stopNet, wachtOpWaarde } = require('./helper');
  const iso = await require('./lib/living-world-pg-database')(source);
  const pool = new Pool({ connectionString: iso.url, max: 2 });
  let srv;
  t.after(async () => {
    try { if (srv) await stopNet(srv.child, 10000); }
    finally { await pool.end(); await iso.close(); }
  });
  srv = await startServer({ env: { DATABASE_URL: iso.url, PG_URL: '', RTG_STORE: 'postgres',
    RTG_DROP_PILOT: '1', RTG_ENC_KEY: '', REDIS_URL: '', SMTP_URL: '', RTG_AI_UIT: '1', RTG_PUSH_UIT: '1' } });
  const api = async (route, body, token) => {
    const r = await fetch(srv.base + route, { method: 'POST', headers: {
      'Content-Type': 'application/json', Authorization: 'Bearer ' + (token || ''),
      ...require('./lib/drop-request-header')(route, body)
    }, body: JSON.stringify(body || {}) });
    return { status: r.status, data: await r.json() };
  };
  const lees = async key => {
    const r = await pool.query('SELECT val FROM kv WHERE key=$1 AND NOT weg', [key]);
    return r.rows[0] ? JSON.parse(r.rows[0].val) : undefined;
  };
  const tokens = [];
  for (const n of [1, 2]) {
    const r = await api('/api/auth/register', { name: 'Drop Audit ' + n, email: 'dropaudit' + n + '@example.test',
      phone: '061246700' + n, password: 'drop-audit-123', geboortedatum: '1990-01-01', tier: 'rtg' });
    assert.equal(r.status, 200, JSON.stringify(r)); tokens.push(r.data.token);
  }
  const [owner, recipient] = tokens;
  await require('./lib/drop-connected-members')(srv.base, owner, recipient);
  const codename = (await api('/api/state', {}, recipient)).data.state.user.codename;
  const upload = await api('/api/bestanden/upload', { naam: 'synthetic.txt',
    dataUrl: 'data:text/plain;base64,' + Buffer.from(FIXTURE).toString('base64') }, owner);
  assert.equal(upload.status, 200, JSON.stringify(upload));
  const file = (await api('/api/bestanden/mijn', {}, owner)).data.items.find(x => x.id === upload.data.id);
  const p = await api('/api/bestanden/drop/prepare', { id: file.id, operationId: randomUUID(),
    expectedVersion: file.documentVersion, recipient: codename }, owner);
  assert.equal(p.status, 200, JSON.stringify(p));
  const body = { intentId: p.data.intent.intentId, expectedVersion: 2, confirmationDigest: p.data.intent.confirmationDigest };
  assert.equal((await api('/api/bestanden/drop/offer', { ...body, expectedVersion: 1 }, owner)).status, 200);
  const issued = await api('/api/link/cap/maak', { handeling: 'bestanden.inspectie', ...body }, owner);
  assert.equal(issued.status, 200, JSON.stringify(issued));
  const scan = () => api('/api/link/los', { tekst: issued.data.token, idem: 'drop-pg-current-offer' }, recipient);
  const inspected = await scan();
  assert.equal(inspected.status, 200, JSON.stringify(inspected));
  assert.deepEqual(inspected.data.intenties.map(x => x.id), ['drop.inspectie']);
  assert.equal((await api('/api/bestanden/drop/read', { intentId: body.intentId }, recipient)).status, 404);

  const intent = async (id = body.intentId) => {
    const boards = Object.values(await lees('bestanden'));
    return boards.map(b => b.dropIntents?.[id]).find(Boolean);
  };
  const audit = async action => ((await lees('handelingLog')) || []).filter(r =>
    r.pad === '/api/bestanden/drop/' + action && r.stand === 'vastgelegd' && /bestanden/.test(r.collecties || ''));
  assert.ok((await audit('offer')).length > 0, 'existing request audit covers the source commit');
  await pool.query("CREATE FUNCTION drop_audit_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'drop audit write refused'; END $$");
  const inject = () => pool.query("CREATE TRIGGER drop_audit_failure BEFORE INSERT OR UPDATE ON kv FOR EACH ROW WHEN (NEW.key IN ('handelingLog','apiSpoor')) EXECUTE FUNCTION drop_audit_failure()");
  const repair = async () => {
    await pool.query('DROP TRIGGER drop_audit_failure ON kv');
    await wachtOpWaarde(async () => (await fetch(srv.base + '/api/ready')).status === 200,
      { ms: 15000, stap: 100, wat: 'Drop test server writable after injected audit failure' });
  };
  await t.test('audit failure cannot leave a granted intent behind', async () => {
    const before = await intent();
    await inject();
    const denied = await api('/api/bestanden/drop/accept', body, recipient);
    assert.equal(denied.status, 503, JSON.stringify(denied));
    assert.deepEqual(await intent(), before, 'source and receipt roll back with the audit write');
    assert.equal((await audit('accept')).length, 0);
    await repair();
  });
  const accepted = await api('/api/bestanden/drop/accept', body, recipient);
  assert.equal(accepted.status, 200, JSON.stringify(accepted));
  assert.deepEqual((await intent()).receipt, accepted.data.intent.receipt);
  assert.equal((await intent()).requests.filter(r => r.action === 'accept').length, 1);
  assert.equal((await audit('accept')).length, 1);
  assert.equal((await scan()).status, 404, 'same Link request cannot replay a completed offer');
  const id = { intentId: body.intentId };
  assert.equal((await api('/api/bestanden/drop/read', id, recipient)).data.text, FIXTURE);
  await t.test('audit failure cannot confirm a revocation that is not committed', async () => {
    const before = await intent();
    await inject();
    const denied = await api('/api/bestanden/drop/revoke', id, owner);
    assert.equal(denied.status, 503, JSON.stringify(denied));
    assert.deepEqual(await intent(), before);
    assert.equal((await audit('revoke')).length, 0);
    await repair();
  });
  assert.equal((await api('/api/bestanden/drop/revoke', id, owner)).status, 200);
  assert.ok((await intent()).revokedAt); assert.equal((await audit('revoke')).length, 1);
  assert.equal((await api('/api/bestanden/drop/read', id, recipient)).status, 410);
  assert.deepEqual((await intent()).receipt, accepted.data.intent.receipt);

  await t.test('Consent Center closes its original Drop selection and retries exclude later proposals', async () => {
    const prepare = async () => {
      const r = await api('/api/bestanden/drop/prepare', { id: file.id, operationId: randomUUID(),
        expectedVersion: file.documentVersion, recipient: codename }, owner);
      assert.equal(r.status, 200, JSON.stringify(r)); return r.data.intent;
    };
    const proposal = await prepare();
    const consent = await api('/api/toestemming', {}, owner);
    assert.equal(consent.status, 200, JSON.stringify(consent));
    const row = consent.data.toestemmingen.find(r => r.id === proposal.intentId);
    assert.ok(row, 'Consent Center reads the PostgreSQL Drop source');
    const command = { partij: row.partij, idem: randomUUID() };
    const close = () => api('/api/toestemming/relatie/sluit', command, owner);
    const before = await intent(proposal.intentId);
    await inject();
    assert.equal((await close()).status, 503);
    assert.deepEqual(await intent(proposal.intentId), before, 'failed audit cannot confirm relationship closure');
    await repair();
    assert.equal((await close()).status, 200);
    assert.ok((await intent(proposal.intentId)).revokedAt);
    const later = await prepare();
    assert.equal((await close()).status, 200);
    assert.equal((await intent(later.intentId)).status, 'DRAFT');
    assert.equal((await intent(later.intentId)).revokedAt, undefined);
    assert.ok(((await lees('handelingLog')) || []).some(r => r.pad === '/api/toestemming/relatie/sluit' &&
      r.stand === 'vastgelegd' && /bestanden/.test(r.collecties || '')));
  });
});
