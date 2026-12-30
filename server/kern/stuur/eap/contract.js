'use strict';
const crypto = require('node:crypto');
const { tekst: canonical } = require('../../../lib/experience-canon');
function uitvoeringsBinding(r) {
  return crypto.createHash('sha256').update(canonical({ id:r.id, owner:r.owner, action:r.action,
    ...(Object.hasOwn(r,'recoveryEpoch') ? {recoveryEpoch:r.recoveryEpoch} : {}), version:r.version, input:r.input, contract:r.contract, protocol:r.protocol, createdAt:r.createdAt, expiresAt:r.expiresAt })).digest('hex');
}
function intact(r) {
  const {transitions}=require('./lifecycle');
  const h=r.history;
  const historyValid=Array.isArray(h) && h.length===r.revision && h.length>0 &&
    h[0].state==='prepared' && h[0].at===r.createdAt && h.at(-1).state===r.state && h.at(-1).at===r.updatedAt &&
    h.every((e,i)=>i===0 || (e.at>=h[i-1].at && (transitions[h[i-1].state]||[]).includes(e.state)));
  if (!historyValid || r.protocol !== 1 || r.binding !== uitvoeringsBinding(r))
    throw Object.assign(new Error('Onverenigbare of gewijzigde uitvoeringsenvelop.'), { status: 409 });
}
// Read-only gate used INSIDE the domain transaction. A client cannot invent
// an EAP claim, revive a revoked claim, or substitute another member's input.
function assertClaim(records, stamp, owner, action, input, expectedVersion) {
  require('./restore-guard')();
  const r = stamp && Object.hasOwn(records, stamp.id) && records[stamp.id];
  if (!r) throw Object.assign(new Error('Geen uitvoeringsclaim.'), { status: 403 });
  intact(r);
  const floor=require('./minimum-epoch')();
  if(floor>0&&(!Number.isSafeInteger(r.recoveryEpoch)||r.recoveryEpoch<floor))
    throw Object.assign(new Error('Uitvoeringsclaim heeft een verouderde herstelepoch.'),{status:403});
  if (r.owner !== owner || r.action !== action || !['executing','uncertain','needs_review'].includes(r.state) ||
      r.executionHold || r.consentWithdrawal || r.authorization?.decision === 'denied' || r.version !== expectedVersion || r.binding !== stamp.binding || canonical(input) !== canonical(r.input) || r.expiresAt <= Date.now())
    throw Object.assign(new Error('Uitvoeringsclaim staat deze mutatie niet toe.'), { status: 403 });
  return r;
}
module.exports = { canonical, binding: uitvoeringsBinding, intact, assertClaim };
