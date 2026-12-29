'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const create = require('../server/kern/workspace-continuity-link');
const context = require('../server/lib/workspace-continuity-link-context');
const { POLICY } = require('../server/kern/workspace-continuity-schema');
const reference = { intentId: 'a'.repeat(64), expectedVersion: 2, confirmationDigest: 'b'.repeat(64) };
const result = { ok: true, protocol: 'rxp/pilot-1', policy: POLICY, verb: 'CONTINUITY',
  role: 'recipient', status: 'OFFERED', epoch: 0, intentId: reference.intentId, version: 2,
  confirmationDigest: reference.confirmationDigest, expiresAt: '2027-01-01T00:00:00Z', object: { revision: 1 } };
test('Link weigert andere betekenis, onbekende velden, bronuitval en vervangen context', async () => {
  const adapter = create(), actor = { soort: 'lid', key: 'user-1' };
  actor.continuityContext = { key: actor.key, inspect: async () => result };
  assert.equal((await adapter.inspect(reference, actor)).ok, true);
  for (const changed of [{ version: 3 }, { status: 'ACCEPTED' }, { epoch: 1 }, { role: 'sender' },
    { confirmationDigest: 'c'.repeat(64) }, { policy: 'other' }, { verb: 'SHARE' }]) {
    actor.continuityContext.inspect = async () => ({ ...result, ...changed });
    assert.equal((await adapter.inspect(reference, actor)).status, 404);
  }
  assert.equal((await adapter.lees({ handeling: 'workspace.inspectie', ...reference, actorId: 1 }, actor)).status, 400);
  actor.continuityContext.inspect = async () => { throw new Error('unavailable'); };
  assert.equal((await adapter.inspect(reference, actor)).status, 503);
  actor.continuityContext.inspect = async () => { actor.continuityContext = {}; return result; };
  assert.equal((await adapter.inspect(reference, actor)).status, 404);
  assert.equal((await adapter.doe()).status, 403);
});
test('routecontext houdt token buiten Link-data en hercontroleert dezelfde ledenpoort', async () => {
  let allowed = true, seen;
  const req = { get: name => name === 'authorization' ? 'Bearer private-test-token' : '', session: { key: 'user-1' },
    lidAuthority: path => allowed && path === '/api/ik/workspace/continuity/inspect' };
  const ctx = context(req, async (auth, ref) => { seen = { auth, ref }; return result; });
  assert.equal(JSON.stringify(ctx), '{"key":"user-1"}');
  await ctx.inspect({ intentId: reference.intentId });
  assert.equal(seen.auth.token, 'private-test-token'); assert.equal(seen.auth.authority(), true);
  allowed = false;
  assert.equal(seen.auth.authority(), false); assert.equal((await ctx.inspect(reference)).status, 403);
  allowed = true; req.session = { key: 'user-1' };
  assert.equal(seen.auth.authority(), false); assert.equal((await ctx.inspect(reference)).status, 403);
});
