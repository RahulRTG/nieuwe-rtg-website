/* Three-source comparison. Eligibility is not an instruction to remove the
   application's quarantine, and never resets an old operation or its consent. */
'use strict';
const { digest } = require('../../server/lib/eap-recovery-signature');
module.exports = function verifyRecovery(state, now = Date.now()) {
  const issues=[],r=state.recovery;
  const reject = code => { if(!issues.includes(code))issues.push(code); };
  if(!state.initialized || !state.blocked || !r || r.epoch!==state.epoch)reject('NO_ACTIVE_RECOVERY');
  const local=r?.local,domain=r?.domain,authority=r?.authority;
  if(!local)reject('LOCAL_REVIEW_MISSING');
  if(!domain)reject('DOMAIN_EVIDENCE_MISSING');
  if(!authority)reject('CURRENT_AUTHORITY_MISSING');
  if(local&&domain&&authority){
    for(const source of [local,domain,authority]){
      if(source.restoreId!==r.id || source.epoch!==state.epoch || source.snapshotFingerprint!==local.snapshotFingerprint)
        reject('RECOVERY_SCOPE_MISMATCH');
    }
    if(domain.workersDrained!==true || authority.fenceDigest!==domain.fenceDigest)reject('WORKER_FENCE_UNPROVEN');
    if(authority.identityRevalidated!==true || authority.delegationsRevalidated!==true || authority.allowed!==true ||
       !Number.isSafeInteger(authority.validUntil) || authority.validUntil<=now)reject('CURRENT_AUTHORITY_INVALID');
    const index = (list,code) => {
      const m=new Map();for(const item of list){if(m.has(item.id))reject(code);m.set(item.id,item);}return m;
    };
    const restored=index(local.operations,'DUPLICATE_LOCAL_OPERATION');
    const effects=index(domain.operations,'DUPLICATE_DOMAIN_OPERATION');
    const known=new Map(Object.entries(state.operations));
    for(const [id,p] of restored){
      const w=known.get(id);
      if(!w)reject('LOCAL_OPERATION_OUTSIDE_WITNESS_COVERAGE');
      if(p.held!==true)reject('OLD_CLAIM_NOT_HELD');
      if(w&&(w.binding!==p.binding || w.action!==p.action || w.version!==p.version))reject('LOCAL_IDENTITY_MISMATCH');
    }
    for(const [id,w] of known){
      const p=effects.get(id);
      if(!p){reject('DOMAIN_OPERATION_MISSING');continue;}
      if(p.binding!==w.binding || p.action!==w.action || p.version!==w.version)reject('DOMAIN_IDENTITY_MISMATCH');
      if(p.outcome==='uncertain')reject('OUTCOME_UNCERTAIN');
      if(!['executed','not-executed'].includes(p.outcome))reject('OUTCOME_UNPROVEN');
      const restoredOperation=restored.get(id);
      if(restoredOperation?.state==='succeeded' && (p.outcome!=='executed'||restoredOperation.resultDigest!==p.resultDigest))reject('RESTORED_RECEIPT_CONFLICT');
      if(w.state==='prepared' && p.outcome==='executed')reject('UNREGISTERED_DISPATCH');
      if(w.state==='succeeded' && (p.outcome!=='executed' || w.resultDigest!==p.resultDigest))reject('HISTORICAL_RECEIPT_CONFLICT');
    }
    for(const id of effects.keys())if(!known.has(id))reject('EXTERNAL_OPERATION_OUTSIDE_WITNESS_COVERAGE');
  }
  return {version:1,tenant:state.tenant,epoch:state.epoch,revision:state.revision,restoreId:r?.id||null,
    snapshotFingerprint:local?.snapshotFingerprint||null,reviewDigest:digest(state),
    eligible:issues.length===0,releaseAllowed:false,issues};
};
