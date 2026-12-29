/* A request is owned by Bestanden but owns no file. Answering it prepares a new
   source-owner contract; the request itself never supplies content or a grant. */
'use strict';
const C = require('./bestanden-drop-contract');
function prepare({ all, key, b, target, sessionBinding, time, iso, codenaamVan }) {
  if (typeof target !== 'string' || target === key) return C.missing();
  const board = all['lid:' + key] || { mappen: [], items: [] }, intents = board.dropIntents || {};
  const id = C.hash(['drop', key, b.operationId]);
  const fingerprint = C.hash(['REQUEST', b.recipient, target, b.responseVerb]);
  const old = intents[id];
  if (old) {
    if (old.fingerprint !== fingerprint) return C.error(409, 'drop_conflict', 'Deze opdrachtcode hoort bij andere inhoud.');
    if (old.senderSession !== sessionBinding) return C.error(409, 'drop_session_changed', 'Deze voorbereiding hoort bij een andere sessie.');
    return { ok: true, intent: C.view(all, old, key, time) };
  }
  if (Object.keys(intents).length >= 1000) return C.error(503, 'drop_capacity', 'Het overdrachtsregister vraagt onderhoud.');
  const r = { id, verb: 'REQUEST', policy: C.REQUEST_POLICY, owner: key, recipient: target,
    responseVerb: b.responseVerb, senderLabel: codenaamVan(key), recipientLabel: codenaamVan(target),
    fingerprint, senderSession: sessionBinding, recipientSession: null, status: 'DRAFT', version: 1, epoch: 0,
    createdAt: iso(), offerExpiresAt: new Date(time + 10 * 60000).toISOString(),
    responseExpiresAt: new Date(time + 60 * 60000).toISOString(), accessExpiresAt: null };
  r.digest = C.digest(r); intents[id] = r; board.dropIntents = intents; all['lid:' + key] = board;
  return { ok: true, intent: C.view(all, r, key, time) };
}
function replyBinding({ all, key, b, target, time }) {
  if (!b.inReplyTo) return {};
  const parent = C.find(all, b.inReplyTo);
  if (!parent || !C.request(parent) || parent.recipient !== key || parent.owner !== target) return C.missing();
  if (parent.revokedAt || Date.parse(parent.responseExpiresAt) <= time)
    return C.error(410, 'drop_request_closed', 'Dit verzoek staat niet meer open voor een antwoord.');
  if (parent.status !== 'COMPLETED' || !parent.receipt || parent.receipt.capability !== 'documents.drop.request')
    return C.error(409, 'drop_request_unaccepted', 'Neem het verzoek eerst afzonderlijk aan.');
  if (parent.responseVerb !== (b.verb || 'SHARE'))
    return C.error(409, 'drop_request_profile', 'Het antwoord past niet bij het bevestigde verzoek.');
  const binding = { inReplyTo: parent.id, requestDigest: parent.digest, requestEpoch: parent.epoch };
  if (!C.replyOpen(all, { ...binding, owner: key, recipient: target, verb: b.verb || 'SHARE', status: 'DRAFT' }, time))
    return C.error(410, 'drop_request_closed', 'Dit verzoek staat niet meer open voor een antwoord.');
  return binding;
}
module.exports = { prepare, replyBinding };
