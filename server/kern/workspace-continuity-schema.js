/* Closed checkpoint projection and immutable intent meaning for the account
   workspace. These helpers neither authenticate nor persist anything. */
'use strict';
const { createHash } = require('node:crypto');
const workspace = require('./workspace-voorkeur');
const POLICY = 'workspace.continuity.pilot@1', TTL = 300000, MAX = 100;
const ID = /^[a-f0-9]{64}$/, SID = /^[A-Za-z0-9_-]{12}$/;
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const clone = value => JSON.parse(JSON.stringify(value));
const fail = (status, code) => ({ status, code, error: code });
const missing = () => fail(404, 'continuity_unavailable');
const shape = (b, fields) => b && typeof b === 'object' && !Array.isArray(b) &&
  Object.keys(b).every(key => fields.includes(key));
const revision = value => Number.isSafeInteger(value) && value >= 0;
function checkpoint(md) {
  const raw = md?.interface?.workspace;
  // The UI can recover a malformed layout as an empty preference. A transfer
  // cannot silently change the meaning of its source that way.
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !revision(raw.revision) ||
    workspace.normaliseer(raw).error) return null;
  const w = workspace.lees(md);
  if (w.error || w.order.some(id => id.length > 80) || w.hidden.some(id => id.length > 80) ||
    (w.active && w.active.length > 80)) return null;
  return { schemaVersion: 1, routeId: 'workspace.default', sourceRevision: w.revision,
    composition: { order: w.order, hidden: w.hidden, active: w.active, density: w.density } };
}
// Fixed ordered pilot tuple, not a claim of RFC 8785/JCS interoperability.
const digest = r => hash(['rxp/pilot-1', POLICY, r.id, r.owner, r.sourceSession, r.targetSession,
  'CONTINUITY', r.checkpoint, r.expiresAt, r.operationId, r.sourceReference || null]);
function view(r, sid) {
  return clone({ protocol: 'rxp/pilot-1', verb: 'CONTINUITY', policy: r.policy,
    intentId: r.id, sourceSession: r.sourceSession, targetSession: r.targetSession,
    object: { type: 'workspace-composition', revision: r.checkpoint.sourceRevision },
    routeId: r.checkpoint.routeId, expiresAt: r.expiresAt, version: r.version,
    epoch: r.epoch, status: r.state, confirmationDigest: r.digest,
    role: sid === r.sourceSession ? 'sender' : 'recipient', receipt: r.receipt || null });
}
function valid(row, key) {
        const state = { DRAFT: 1, OFFERED: 2, ACCEPTED: 3 };
        const stateValid = row.state === 'REVOKED' ? row.epoch === 1 && [2, 3, 4].includes(row.version) :
          Object.hasOwn(state, row.state) && row.version === state[row.state] && row.epoch === 0;
        const receipt = row.receipt;
        const receiptExpected = row.state === 'ACCEPTED' || (row.state === 'REVOKED' && row.version === 4);
        if (!!receipt !== receiptExpected) return false;
        const receiptValid = receipt ? receipt.capability === 'workspace.continuity.accept' &&
          receipt.intentId === row.id && receipt.confirmationDigest === row.digest && receipt.epoch === 0 &&
          receipt.effect === 'CHECKPOINT_AVAILABLE' && receipt.appliedOnDevice === false &&
          Number.isFinite(Date.parse(receipt.acceptedAt)) && Date.parse(receipt.acceptedAt) < Date.parse(row.expiresAt) : row.state !== 'ACCEPTED';
        return row.owner === key && row.policy === POLICY && digest(row) === row.digest && stateValid && receiptValid;
      }
module.exports = { POLICY, TTL, MAX, ID, SID, hash, clone, fail, missing, shape, revision, checkpoint, digest, view, valid };
