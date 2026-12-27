/* RXP pilot: one synthetic, pinned, read-only personal-vault projection.
   No new data owner, tenant, encryption suite or production release. */
'use strict';
const { createHash } = require('node:crypto');
const { versie } = require('./document-contracten');
const FIXTURE = 'RTG Drop synthetic pilot\n';
const POLICY = 'documents.drop.synthetic@1';
const ID = /^[a-f0-9]{64}$/;
const OP = /^[a-zA-Z0-9_-]{16,100}$/;
const hash = x => createHash('sha256').update(JSON.stringify(x)).digest('hex');
const error = (status, code, message) => ({ status, code, error: message,
  type: 'about:blank', title: message, retryable: status === 503 });
const missing = () => error(404, 'drop_not_found', 'Deze overdracht is niet beschikbaar.');
function schema(action, b) {
  const fields = {
    close: ['operationId', 'recipient'],
    prepare: ['operationId', 'id', 'expectedVersion', 'recipient'],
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
  if (action === 'prepare') return typeof b.operationId === 'string' && OP.test(b.operationId) &&
    typeof b.id === 'string' && b.id.length > 0 && b.id.length <= 100 &&
    typeof b.expectedVersion === 'string' && ID.test(b.expectedVersion) &&
    typeof b.recipient === 'string' && b.recipient.length > 0 && b.recipient.length <= 100;
  if (typeof b.intentId !== 'string' || !ID.test(b.intentId)) return false;
  if (['offer', 'accept', 'reject'].includes(action) && !Number.isSafeInteger(b.expectedVersion)) return false;
  if (['offer', 'accept'].includes(action) && (typeof b.confirmationDigest !== 'string' || !ID.test(b.confirmationDigest))) return false;
  return true;
}
function dropIntentDigest(r) {
  // Fixed ordered tuple, deliberately NOT advertised as RFC 8785/JCS.
  return hash(['rxp/pilot-1', POLICY, r.id, r.owner, r.recipient, r.objectId,
    r.objectVersion, 'SHARE', ['view'], 'synthetic-pilot', 'MANAGED_REFERENCE',
    r.offerExpiresAt, r.accessExpiresAt, false, 'PINNED_UNTIL_SOURCE_CHANGE']);
}
function source(alle, r) {
  const board = alle['lid:' + r.owner];
  const item = board && (board.items || []).find(x => x.id === r.objectId);
  return item && !item.weg && versie(item) === r.objectVersion ? item : null;
}
function state(r, now, available) {
  if (r.revokedAt) return 'REVOKED';
  if (r.status === 'REJECTED') return 'REJECTED';
  if (Date.parse(r.status === 'COMPLETED' ? r.accessExpiresAt : r.offerExpiresAt) <= now) return 'EXPIRED';
  if (!available) return 'SOURCE_CHANGED';
  return r.status;
}
function view(alle, r, key, now) {
  return { intentId: r.id, protocol: 'rxp/pilot-1', policy: r.policy,
    status: state(r, now, source(alle, r)), effectStatus: r.status,
    version: r.version, confirmationDigest: r.digest,
    role: r.owner === key ? 'sender' : 'recipient',
    sender: r.senderLabel, recipient: r.recipientLabel,
    object: { label: 'RTG Drop-proefdocument', revision: r.objectVersion },
    scope: 'view', purpose: 'synthetic-pilot', transport: 'MANAGED_REFERENCE',
    offerExpiresAt: r.offerExpiresAt, accessExpiresAt: r.accessExpiresAt,
    forwarding: false, grantEpoch: r.epoch, receipt: r.receipt || null,
    consequence: 'Alleen lezen. Een bronwijziging sluit deze toegang. Reeds gelezen of gekopieerde inhoud is niet terug te halen.' };
}
module.exports = { FIXTURE, POLICY, hash, error, missing, schema, digest: dropIntentDigest, source, state, view };
