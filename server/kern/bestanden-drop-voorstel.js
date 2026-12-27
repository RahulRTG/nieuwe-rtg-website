/* Prepare immutable intent at the existing owner's transaction boundary. */
'use strict';
const C = require('./bestanden-drop-contract');
const { versie } = require('./document-contracten');
module.exports = ({ all, key, b, target, sessionBinding, time, iso, leesBytes, codenaamVan, requestBinding = {} }) => {
  const board = all['lid:' + key];
  const item = board && (board.items || []).find(x => x.id === b.id);
  if (!item || item.weg || typeof target !== 'string' || target === key) return C.missing();
  const id = C.hash(['drop', key, b.operationId]);
  const fingerprint = C.hash([b.id, b.expectedVersion, b.recipient, target, ...(b.verb === 'COPY' ? ['COPY'] : []), ...(requestBinding.inReplyTo ? [requestBinding] : [])]);
  const intents = board.dropIntents || {};
  if (Object.hasOwn(intents, id)) {
    const old = intents[id];
    if (old.fingerprint !== fingerprint) return C.error(409, 'drop_conflict', 'Deze opdrachtcode hoort bij andere inhoud.');
    if (old.senderSession !== sessionBinding) return C.error(409, 'drop_session_changed', 'Deze voorbereiding hoort bij een andere sessie.');
    return { ok: true, intent: C.view(all, old, key, time) };
  }
  if (versie(item) !== b.expectedVersion) return C.error(409, 'drop_source_version', 'Het bestand is veranderd; open het opnieuw.');
  const bytes = leesBytes(item.ref);
  if (item.mime !== 'text/plain' || !bytes || !bytes.equals(Buffer.from(C.FIXTURE)))
    return C.error(422, 'drop_synthetic_only', 'Deze proef accepteert uitsluitend het vaste synthetische proefdocument.');
  if (Object.keys(intents).length >= 1000) return C.error(503, 'drop_capacity', 'Het overdrachtsregister vraagt onderhoud.');
  const r = { ...requestBinding, id, verb: b.verb || 'SHARE', policy: b.verb === 'COPY' ? C.COPY_POLICY : C.POLICY, owner: key, recipient: target, objectId: item.id, objectVersion: b.expectedVersion,
    senderLabel: codenaamVan(key), recipientLabel: codenaamVan(target), fingerprint, senderSession: sessionBinding, status: 'DRAFT', version: 1, epoch: 0,
    createdAt: iso(), offerExpiresAt: new Date(time + 10 * 60000).toISOString(),
    accessExpiresAt: b.verb === 'COPY' ? null : new Date(time + 60 * 60000).toISOString(), recipientSession: null };
  r.digest = C.digest(r); intents[id] = r; board.dropIntents = intents;
  return { ok: true, intent: C.view(all, r, key, time) };

};
