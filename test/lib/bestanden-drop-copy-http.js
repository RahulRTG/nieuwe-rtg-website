/* One real HTTP scenario reused on SQLite and an isolated PostgreSQL database.
   No browser or production claim. All accounts and content are synthetic. */
'use strict';
const assert = require('node:assert/strict'), { randomUUID } = require('node:crypto');
const { FIXTURE } = require('../../server/kern/bestanden-drop-contract');
module.exports = async function copyHttp(t, env, beforeAccept) {
  const { startServer, stopNet } = require('../helper');
  const srv = await startServer({ env: { ...env, RTG_DROP_PILOT: '1', RTG_DROP_COPY_PILOT: '1',
    RTG_ENC_KEY: '', REDIS_URL: '', SMTP_URL: '', RTG_AI_UIT: '1', RTG_PUSH_UIT: '1' } });
  try {
    const api = async (route, body, token, idem) => {
      const r = await fetch(srv.base + route, { method: 'POST', headers: {
        'Content-Type': 'application/json', Authorization: 'Bearer ' + (token || ''),
        ...(idem === null ? {} : require('./drop-request-header')(route, body)), ...(idem ? { 'Idempotency-Key': idem } : {})
      }, body: JSON.stringify(body || {}) });
      return { status: r.status, data: await r.json() };
    };
    const tokens = [];
    for (const n of [1, 2, 3]) {
      const r = await api('/api/auth/register', { name: 'Drop Copy ' + n, email: 'dropcopy' + n + '@example.test',
        phone: '061246800' + n, password: 'drop-copy-123', geboortedatum: '1990-01-01', tier: 'rtg' });
      assert.equal(r.status, 200, JSON.stringify(r)); tokens.push(r.data.token);
    }
    const [owner, recipient, outsider] = tokens;
    const codename = (await api('/api/state', {}, recipient)).data.state.user.codename;
    const upload = await api('/api/bestanden/upload', { naam: 'synthetic.txt',
      dataUrl: 'data:text/plain;base64,' + Buffer.from(FIXTURE).toString('base64') }, owner);
    assert.equal(upload.status, 200, JSON.stringify(upload));
    const file = (await api('/api/bestanden/mijn', {}, owner)).data.items.find(x => x.id === upload.data.id);
    const unknown = await api('/api/bestanden/drop/prepare', { verb: 'COPY', id: file.id,
      operationId: randomUUID(), expectedVersion: file.documentVersion, recipient: codename }, owner);
    assert.equal(unknown.status, 404, 'unknown senders cannot prepare an unsolicited copy');
    assert.equal((await api('/api/bestanden/drop/list', {}, recipient)).data.items.length, 0);
    await require('./drop-connected-members')(srv.base, owner, recipient);
    const missingKey = await api('/api/bestanden/drop/prepare', { verb: 'COPY', id: file.id,
      operationId: randomUUID(), expectedVersion: file.documentVersion, recipient: codename }, owner, null);
    assert.equal(missingKey.status, 400); assert.equal(missingKey.data.code, 'drop_idempotency_key');
    const prepared = await api('/api/bestanden/drop/prepare', { verb: 'COPY', id: file.id,
      operationId: randomUUID(), expectedVersion: file.documentVersion, recipient: codename }, owner);
    assert.equal(prepared.status, 200, JSON.stringify(prepared));
    assert.equal(prepared.data.intent.verb, 'COPY');
    assert.match(prepared.data.intent.consequence, /niet intrekken/);
    const body = { intentId: prepared.data.intent.intentId, expectedVersion: 2, confirmationDigest: prepared.data.intent.confirmationDigest };
    const inventory = async () => {
      const r = await api('/api/bestanden/mijn', {}, recipient);
      assert.equal(r.status, 200, JSON.stringify(r)); return r.data.items;
    };
    assert.equal((await inventory()).length, 0);
    assert.equal((await api('/api/bestanden/drop/offer', { ...body, expectedVersion: 1 }, owner)).status, 200);
    const issued = await api('/api/link/cap/maak', { handeling: 'bestanden.inspectie', ...body }, owner);
    assert.equal(issued.status, 200, JSON.stringify(issued));
    const scan = () => api('/api/link/los', { tekst: issued.data.token, idem: 'drop-copy-inspection' }, recipient);
    const inspected = await scan(); assert.equal(inspected.status, 200, JSON.stringify(inspected));
    assert.deepEqual(inspected.data.intenties.map(x => x.id), ['drop.inspectie']);
    assert.match(JSON.stringify(inspected.data), /niet-intrekbare kopie/);
    assert.equal((await inventory()).length, 0, 'inspection must not copy');
    assert.equal((await api('/api/bestanden/drop/accept', body, outsider)).status, 404);
    const acceptKey = randomUUID();
    const accept = () => api('/api/bestanden/drop/accept', body, recipient, acceptKey);
    if (beforeAccept) await beforeAccept({ accept, srv, body, api, inventory });
    const responses = await Promise.all([accept(), accept()]);
    assert.ok(responses.every(r => r.status === 200), JSON.stringify(responses));
    const result = responses[0].data.intent;
    assert.deepEqual(responses[1].data.intent.receipt, result.receipt);
    const changed = await api('/api/bestanden/drop/accept', { ...body, expectedVersion: 999 }, recipient, acceptKey);
    assert.equal(changed.status, 409); assert.equal(changed.data.code, 'drop_idempotency_conflict');
    assert.equal(result.revocable, false); assert.equal(result.grantEpoch, 0);
    const files = await inventory(); assert.equal(files.length, 1);
    const copy = files[0]; assert.equal(copy.id, result.receipt.object.id); assert.equal(copy.vanMij, true);
    assert.notEqual(copy.id, file.id); assert.deepEqual(copy.gedeeldMet, []);
    const read = await api('/api/bestanden/haal', { id: copy.id }, recipient);
    assert.equal(read.status, 200, JSON.stringify(read));
    assert.equal(Buffer.from(read.data.dataUrl.split(',')[1], 'base64').toString(), FIXTURE);
    assert.equal((await api('/api/bestanden/haal', { id: copy.id }, owner)).status, 404);
    assert.equal((await api('/api/bestanden/haal', { id: copy.id }, outsider)).status, 404);
    assert.equal((await scan()).status, 404);
    assert.equal((await api('/api/bestanden/drop/revoke', { intentId: body.intentId }, owner)).data.code, 'drop_copy_irreversible');
    // Deleting the source through its existing contract cannot erase the delivered copy.
    const trash = await api('/api/bestanden/actie', { capability: 'documents.trash', contractVersion: 1,
      id: file.id, operationId: randomUUID(), expectedVersion: file.documentVersion }, owner);
    assert.equal(trash.status, 200, JSON.stringify(trash));
    assert.equal((await accept()).status, 200); assert.equal((await inventory()).length, 1);
    assert.equal((await api('/api/bestanden/haal', { id: copy.id }, recipient)).status, 200);
    return { body, receipt: result.receipt };
  } finally { await stopNet(srv.child, 10000); }
};
