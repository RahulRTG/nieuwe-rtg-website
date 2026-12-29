/* Durable request bindings live on the existing account-owned intents. They
   never cache an answer or replace the contract's current authorization. */
'use strict';
const { fail, ID, MAX, valid } = require('./workspace-continuity-schema');
const project = require('../lib/overdracht-verzoek');
const actions = ['prepare', 'offer', 'accept', 'revoke'];
const LIMIT = 32, REVOKES = 2;
module.exports = function bind(md, context, action, body, key) {
  if (!actions.includes(action)) return { record: () => ({ changed: false }) };
  const binding = project(context.key, context.sid, '/api/ik/workspace/continuity/' + action, key, body, 4);
  if (binding.error) return fail(400, binding.error === 'key' ? 'continuity_idempotency_key_required' : 'continuity_invalid_input');
  const { identity, request } = binding;
  const rows = md.interface?.continuityIntents || {};
  if (Object.keys(rows).length > MAX) return fail(503, 'continuity_state_unavailable');
  let earlier = null;
  const seen = new Set();
  for (const [id, row] of Object.entries(rows)) {
    if (!row || !ID.test(id) || row.id !== id || !valid(row, context.key)) return fail(503, 'continuity_state_unavailable');
    const entries = row.requests === undefined ? [] : row.requests;
    if (!Array.isArray(entries) || entries.length > LIMIT + REVOKES ||
      entries.filter(e => e?.action === 'revoke').length > REVOKES ||
      entries.filter(e => e?.action !== 'revoke').length > LIMIT)
      return fail(503, 'continuity_state_unavailable');
    for (const entry of entries) {
      if (!entry || Object.keys(entry).sort().join(',') !== 'action,body,key' ||
        !actions.includes(entry.action) || typeof entry.key !== 'string' || typeof entry.body !== 'string' ||
        !ID.test(entry.key) || !ID.test(entry.body) || seen.has(entry.key))
        return fail(503, 'continuity_state_unavailable');
      seen.add(entry.key);
      if (entry.key === identity) earlier = { id, entry };
    }
  }
  if (earlier && earlier.entry.body !== request) return fail(409, 'continuity_idempotency_conflict');
  return { record(value) {
    if (earlier) return earlier.id === value.intentId ? { changed: false } : fail(409, 'continuity_idempotency_conflict');
    const row = md.interface?.continuityIntents?.[value.intentId];
    if (!row) return fail(503, 'continuity_state_unavailable');
    const entries = row.requests || [], revoke = action === 'revoke';
    // Reserve room for revocation even after the ordinary retry budget is full.
    // Never evict bindings: a full pilot must not make an old key reusable.
    if (entries.filter(e => (e.action === 'revoke') === revoke).length >= (revoke ? REVOKES : LIMIT))
      return fail(503, 'continuity_retry_capacity');
    row.requests = entries.concat([{ key: identity, body: request, action }]);
    return { changed: true };
  } };
};
module.exports.LIMIT = LIMIT;
