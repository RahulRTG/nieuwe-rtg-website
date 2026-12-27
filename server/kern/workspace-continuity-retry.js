/* Durable request bindings live on the existing account-owned intents. They
   never cache an answer or replace the contract's current authorization. */
'use strict';
const { hash, fail, ID, MAX, valid } = require('./workspace-continuity-schema');
const actions = ['prepare', 'offer', 'accept', 'revoke'];
const LIMIT = 32, REVOKES = 2;
module.exports = function bind(md, context, action, body, key) {
  if (!actions.includes(action)) return { record: () => ({ changed: false }) };
  if (typeof key !== 'string' || !/^[A-Za-z0-9_-]{16,100}$/.test(key))
    return fail(400, 'continuity_idempotency_key_required');
  // These pilot requests are closed, flat scalar schemas. Preserve every field
  // and its type; order alone is insignificant. This is not a JCS claim.
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length > 4 ||
    Object.values(body).some(v => typeof v !== 'string' && !Number.isSafeInteger(v)))
    return fail(400, 'continuity_invalid_input');
  const request = hash(Object.keys(body).sort().map(k => [k, body[k]]));
  const identity = hash([context.key, context.sid, '/api/ik/workspace/continuity/' + action, key]);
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
