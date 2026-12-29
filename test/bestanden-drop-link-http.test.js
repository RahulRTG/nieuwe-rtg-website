/* Real Link code -> source inspection -> separate Bestanden confirmation.
   SQLite synthetic pilot only; no production/browser qualification. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { startServer, stop } = require('./helper');
const { FIXTURE } = require('../server/kern/bestanden-drop-contract');
test('Link exposes only the addressed live offer and never accepts a Drop grant', async t => {
  const srv = await startServer({ env: { RTG_STORE: 'sqlite', RTG_DROP_PILOT: '1', SMTP_URL: '' } });
  t.after(() => stop(srv.child));
  async function api(route, body, token) {
    const r = await fetch(srv.base + route, { method: 'POST', headers: {
      'Content-Type': 'application/json', Authorization: 'Bearer ' + token,
      ...require('./lib/drop-request-header')(route, body),
      ...(body?.idem ? { 'Idempotency-Key': body.idem } : {})
    }, body: JSON.stringify(body || {}) });
    return { status: r.status, data: await r.json(), cache: r.headers.get('cache-control') };
  }
  const tokens = [];
  for (const n of [1, 2, 3]) {
    const r = await api('/api/auth/register', { name: 'Link Pilot ' + n, email: 'droplink' + n + '@example.test',
      phone: '061247000' + n, password: 'drop-link-123', geboortedatum: '1990-01-01', tier: 'rtg' });
    assert.equal(r.status, 200); tokens.push(r.data.token);
  }
  const [owner, recipient, outsider] = tokens;
  await require('./lib/drop-connected-members')(srv.base, owner, recipient);
  const codename = (await api('/api/state', {}, recipient)).data.state.user.codename;
  const uploaded = await api('/api/bestanden/upload', { naam: 'synthetic.txt', dataUrl: 'data:text/plain;base64,' + Buffer.from(FIXTURE).toString('base64') }, owner);
  const file = (await api('/api/bestanden/mijn', {}, owner)).data.items.find(x => x.id === uploaded.data.id);
  const prepared = await api('/api/bestanden/drop/prepare', { id: file.id, operationId: randomUUID(), expectedVersion: file.documentVersion, recipient: codename }, owner);
  assert.equal(prepared.status, 200);
  const reference = { intentId: prepared.data.intent.intentId, expectedVersion: 2, confirmationDigest: prepared.data.intent.confirmationDigest };
  const make = token => api('/api/link/cap/maak', { handeling: 'bestanden.inspectie', ...reference }, token);
  assert.equal((await make(owner)).status, 404, 'draft cannot issue a discoverable code');
  assert.equal((await api('/api/bestanden/drop/offer', { ...reference, expectedVersion: 1 }, owner)).status, 200);
  assert.equal((await make(recipient)).status, 404, 'recipient cannot issue sender code');
  const issued = await make(owner);
  assert.equal(issued.status, 200, JSON.stringify(issued));
  const code = issued.data.token;
  assert.ok(code.startsWith('RTG1.'));
  const scan = token => api('/api/link/los', { tekst: code, idem: 'drop-link-current-state' }, token);
  assert.equal((await scan(outsider)).status, 404);
  assert.equal((await scan('invalid')).status, 401);
  const result = await scan(recipient);
  assert.equal(result.status, 200, JSON.stringify(result));
  assert.equal(result.cache, 'no-store');
  assert.deepEqual(result.data.intenties.map(x => x.id), ['drop.inspectie']);
  assert.equal(result.data.onderwerp.handeling, 'bestanden.inspectie');
  assert.equal(result.data.onderwerp.van, undefined, 'stored issuer label must not leak');
  assert.equal(result.data.onderwerp.drop.intentId, reference.intentId);
  assert.ok(!JSON.stringify(result.data).includes(FIXTURE));
  assert.equal((await api('/api/link/cap/aanvaard', { capcode: code }, recipient)).status, 403);
  assert.equal((await api('/api/bestanden/drop/inspect', { intentId: reference.intentId }, recipient)).data.intent.status, 'OFFERED');
  assert.equal((await api('/api/bestanden/drop/read', { intentId: reference.intentId }, recipient)).status, 404);
  assert.equal((await api('/api/bestanden/drop/accept', reference, recipient)).status, 200);
  assert.equal((await scan(recipient)).status, 404, 'completed offer cannot be reopened through old QR');
  assert.equal((await api('/api/bestanden/drop/read', { intentId: reference.intentId }, recipient)).data.text, FIXTURE);
  assert.equal((await api('/api/bestanden/drop/revoke', { intentId: reference.intentId }, owner)).status, 200);
  assert.equal((await scan(recipient)).status, 404);
  assert.equal((await api('/api/bestanden/drop/read', { intentId: reference.intentId }, recipient)).status, 410);
});
