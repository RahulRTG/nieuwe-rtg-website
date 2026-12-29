/* Bind requests on the existing Bestanden intent, under its collection lock.
   Capacity/conflicts are decided before byte effects. Every retry still runs
   the owner contract; no saved response can overrule current revocation. */
'use strict';
const C = require('./bestanden-drop-contract');
const project = require('../lib/overdracht-verzoek');
const actions = ['prepare', 'offer', 'accept', 'reject', 'revoke'];
const LIMIT = 32, REVOKES = 2;
module.exports = ({ all, key, action, b, sessionBinding, requestKey }, work) => {
  if (!actions.includes(action)) return work();
  const binding = project(key, sessionBinding, '/api/bestanden/drop/' + action,
    requestKey === undefined ? b.operationId || b.intentId : requestKey, b, 7);
  if (binding.error) return C.error(400, 'drop_idempotency_key', 'Open de overdracht opnieuw; de opdrachtcode ontbreekt of is ongeldig.');
  const { identity, request } = binding;
  const id = action === 'prepare' ? C.hash(['drop', key, b.operationId]) : b.intentId;
  const invalid = () => C.error(503, 'drop_retry_storage', 'De overdrachtsstaat vraagt herstel.');
  const conflict = () => C.error(409, action === 'prepare' ? 'drop_conflict' : 'drop_idempotency_conflict',
    'Deze opdrachtcode hoort bij andere inhoud. Bekijk de actuele overdracht.');
  let earlier = null, current = null;
  const seen = new Set();
  for (const board of Object.values(all)) for (const row of Object.values(board?.dropIntents || {})) {
    if (!row || (row.owner !== key && row.recipient !== key)) continue;
    const entries = row.requests === undefined ? [] : row.requests;
    if (!Array.isArray(entries) || entries.length > LIMIT + REVOKES ||
      entries.filter(e => e?.action === 'revoke').length > REVOKES ||
      entries.filter(e => e?.action !== 'revoke').length > LIMIT) return invalid();
    for (const entry of entries) {
      if (!entry || Object.keys(entry).sort().join(',') !== 'action,body,key' || !actions.includes(entry.action) ||
        typeof entry.key !== 'string' || typeof entry.body !== 'string' || !C.ID.test(entry.key) || !C.ID.test(entry.body) || seen.has(entry.key))
        return invalid();
      seen.add(entry.key);
      if (entry.key === identity) earlier = { id: row.id, entry };
    }
    if (row.id === id) current = row;
  }
  if (earlier && (earlier.id !== id || earlier.entry.body !== request)) return conflict();
  const revoke = action === 'revoke', entries = current?.requests || [];
  if (!earlier && entries.filter(e => (e.action === 'revoke') === revoke).length >= (revoke ? REVOKES : LIMIT))
    return C.error(503, 'drop_retry_capacity', 'Deze overdracht kan geen nieuwe pogingen meer aannemen. Bekijk de status of stop het aanbod.');
  const value = work();
  if (value.error || earlier) return value;
  const row = C.find(all, id);
  // An owner-programming error must roll back, not report a post-effect 4xx.
  if (!row || value.intent?.intentId !== id) throw new Error('Drop request binding lost its intent.');
  row.requests = (row.requests || []).concat([{ key: identity, body: request, action }]);
  return value;
};
module.exports.LIMIT = LIMIT;
