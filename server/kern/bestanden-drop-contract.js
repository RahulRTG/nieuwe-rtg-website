/* RXP pilot: synthetic SHARE projection and independent COPY in the personal vault.
   No new data owner, tenant, encryption suite or production release. */
'use strict';
const { createHash } = require('node:crypto');
const { versie } = require('./document-contracten');
const FIXTURE = 'RTG Drop synthetic pilot\n';
const POLICY = 'documents.drop.synthetic@1';
const COPY_POLICY = 'documents.drop.synthetic-copy@1';
const REQUEST_POLICY = 'documents.drop.synthetic-request@1';
const request = r => r.verb === 'REQUEST' && r.policy === REQUEST_POLICY;
const copy = r => r.verb === 'COPY' && r.policy === COPY_POLICY;
const supported = r => request(r) || copy(r) || (r.policy === POLICY && (r.verb === undefined || r.verb === 'SHARE'));
const revocable = r => !(copy(r) && r.status === 'COMPLETED');
const ID = /^[a-f0-9]{64}$/;
const OP = /^[a-zA-Z0-9_-]{16,100}$/;
const hash = x => createHash('sha256').update(JSON.stringify(x)).digest('hex');
const error = (status, code, message) => ({ status, code, error: message,
  type: 'about:blank', title: message, retryable: status === 503 });
const missing = () => error(404, 'drop_not_found', 'Deze overdracht is niet beschikbaar.');
function schema(action, b) {
  const fields = {
    close: ['operationId', 'recipient'],
    prepare: ['operationId', 'id', 'expectedVersion', 'recipient', 'verb', 'responseVerb', 'inReplyTo'],
    offer: ['intentId', 'expectedVersion', 'confirmationDigest'],
    accept: ['intentId', 'expectedVersion', 'confirmationDigest'],
    reject: ['intentId', 'expectedVersion'], revoke: ['intentId'],
    inspect: ['intentId'], read: ['intentId'], list: [], consent: []
  };
  if (!Object.hasOwn(fields, action) || !b || typeof b !== 'object' || Array.isArray(b) ||
      Object.keys(b).some(k => !fields[action].includes(k))) return false;
  if (action === 'list' || action === 'consent') return true;
  if (action === 'close') return typeof b.operationId === 'string' && OP.test(b.operationId) &&
    typeof b.recipient === 'string' && b.recipient.length > 0 && b.recipient.length <= 200;
  if (action === 'prepare') {
    if (typeof b.operationId !== 'string' || !OP.test(b.operationId) || typeof b.recipient !== 'string' ||
        !b.recipient.length || b.recipient.length > 100) return false;
    if (b.verb === 'REQUEST') return ['SHARE', 'COPY'].includes(b.responseVerb) &&
      !['id', 'expectedVersion', 'inReplyTo'].some(k => Object.hasOwn(b, k));
    return (b.verb === undefined || b.verb === 'SHARE' || b.verb === 'COPY') && !Object.hasOwn(b, 'responseVerb') &&
      (!Object.hasOwn(b, 'inReplyTo') || (typeof b.inReplyTo === 'string' && ID.test(b.inReplyTo))) &&
      typeof b.id === 'string' && b.id.length > 0 && b.id.length <= 100 &&
      typeof b.expectedVersion === 'string' && ID.test(b.expectedVersion);
  }
  if (typeof b.intentId !== 'string' || !ID.test(b.intentId)) return false;
  if (['offer', 'accept', 'reject'].includes(action) && !Number.isSafeInteger(b.expectedVersion)) return false;
  if (['offer', 'accept'].includes(action) && (typeof b.confirmationDigest !== 'string' || !ID.test(b.confirmationDigest))) return false;
  return true;
}
function dropIntentDigest(r) {
  // Fixed ordered tuple, deliberately NOT advertised as RFC 8785/JCS.
  if (request(r)) return hash(['rxp/pilot-1', r.policy, r.id, r.owner, r.recipient, 'REQUEST',
    r.responseVerb, 'synthetic-pilot', r.offerExpiresAt, r.responseExpiresAt]);
  const tuple = ['rxp/pilot-1', r.policy, r.id, r.owner, r.recipient, r.objectId,
    r.objectVersion, copy(r) ? 'COPY' : 'SHARE', [copy(r) ? 'copy' : 'view'], 'synthetic-pilot', copy(r) ? 'MANAGED_COPY' : 'MANAGED_REFERENCE',
    r.offerExpiresAt, r.accessExpiresAt, copy(r), copy(r) ? 'COPIED_SNAPSHOT' : 'PINNED_UNTIL_SOURCE_CHANGE'];
  if (r.inReplyTo) tuple.push([r.inReplyTo, r.requestDigest, r.requestEpoch]);
  return hash(tuple);
}
function find(all, id) {
  for (const board of Object.values(all)) if (board?.dropIntents && Object.hasOwn(board.dropIntents, id)) return board.dropIntents[id];
  return null;
}
function replyOpen(all, r, now) {
  if (!r.inReplyTo || r.status === 'COMPLETED') return true;
  const p = find(all, r.inReplyTo);
  return !!(p && request(p) && p.owner === r.recipient && p.recipient === r.owner &&
    p.responseVerb === r.verb && p.status === 'COMPLETED' && !p.revokedAt &&
    Number.isFinite(Date.parse(p.responseExpiresAt)) && Date.parse(p.responseExpiresAt) > now &&
    p.digest === r.requestDigest && Number.isSafeInteger(p.epoch) && p.epoch === r.requestEpoch &&
    p.receipt?.capability === 'documents.drop.request' && p.receipt.confirmationDigest === p.digest);
}
function source(alle, r) {
  const board = alle['lid:' + r.owner];
  const item = board && (board.items || []).find(x => x.id === r.objectId);
  return item && !item.weg && versie(item) === r.objectVersion ? item : null;
}
function state(r, now, available) {
  if (r.revokedAt) return 'REVOKED';
  if (copy(r) && r.status === 'COMPLETED') return 'COMPLETED';
  if (r.status === 'REJECTED') return 'REJECTED';
  if (Date.parse(r.status === 'COMPLETED' ? r.accessExpiresAt : r.offerExpiresAt) <= now) return 'EXPIRED';
  if (request(r)) return r.status === 'COMPLETED' && Date.parse(r.responseExpiresAt) <= now ? 'EXPIRED' : r.status;
  if (!available) return 'SOURCE_CHANGED';
  return r.status;
}
function view(alle, r, key, now) {
  return { intentId: r.id, protocol: 'rxp/pilot-1', policy: r.policy,
    status: !r.revokedAt && !replyOpen(alle, r, now) ? 'REQUEST_CLOSED' : state(r, now, source(alle, r)), effectStatus: r.status,
    version: r.version, confirmationDigest: r.digest,
    role: r.owner === key ? 'sender' : 'recipient',
    sender: r.senderLabel, recipient: r.recipientLabel,
    object: request(r) ? { type: 'request', id: r.id, label: 'Verzoek om RTG Drop-proefdocument', revision: r.digest } :
      { label: 'RTG Drop-proefdocument', revision: r.objectVersion },
    ...(request(r) ? { responseVerb: r.responseVerb, responseExpiresAt: r.responseExpiresAt } : {}),
    ...(r.inReplyTo ? { inReplyTo: r.inReplyTo, requestDigest: r.requestDigest, requestEpoch: r.requestEpoch } : {}),
    verb: request(r) ? 'REQUEST' : copy(r) ? 'COPY' : 'SHARE', scope: request(r) ? 'request' : copy(r) ? 'copy' : 'view', purpose: 'synthetic-pilot',
    transport: request(r) ? 'NONE' : copy(r) ? 'MANAGED_COPY' : 'MANAGED_REFERENCE', revocable: revocable(r),
    offerExpiresAt: r.offerExpiresAt, accessExpiresAt: r.accessExpiresAt,
    forwarding: copy(r), grantEpoch: r.epoch, receipt: r.receipt || null,
    consequence: request(r) ? 'U vraagt om het vaste proefdocument. Aannemen verstrekt geen bestand of leesrecht. Het antwoord vereist een nieuw aanbod met afzonderlijke bevestiging door beide personen.' : copy(r) ? 'De ontvanger krijgt een zelfstandig bestand in Bestanden. De afzender kan die kopie niet intrekken, wissen of verder delen verhinderen.' :
      'Alleen lezen. Een bronwijziging sluit deze toegang. Reeds gelezen of gekopieerde inhoud is niet terug te halen.' };
}
module.exports = { FIXTURE, POLICY, COPY_POLICY, REQUEST_POLICY, ID, request, find, replyOpen, copy, supported, revocable, hash, error, missing, schema, digest: dropIntentDigest, source, state, view };
