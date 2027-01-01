/* Final local activation, after independent release. Trusted offline operator
   only: all writers must remain stopped. No old claim is released or reset. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const { DATA_DIR }=require('../../../db/opslag');
const fail=message=>{throw Object.assign(Error(message),{status:409});};
function durableNew(file,value){
  const fd=fs.openSync(file,'wx',0o600);
  try{fs.writeFileSync(fd,value);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
}
function syncDir(dir){const fd=fs.openSync(dir,'r');try{fs.fsyncSync(fd);}finally{fs.closeSync(fd);}}
module.exports=async({review,witness,epoch,now=Date.now})=>{
  if(!process.env.RTG_EAP_WITNESS_CLIENT_FILE||!witness)fail('Persistent witness configuration is required on every runtime');
  const before=await review.inspect(),{state,evidence}=await witness.inspect(),release=state.release;
  if(state.blocked||!release||!Number.isSafeInteger(epoch)||epoch!==state.epoch||release.epoch!==epoch||
     release.restoreId!==before.restoreId||release.snapshotFingerprint!==before.fingerprint||release.expiresAt<=now())
    fail('Independent release does not match the current local restoration');
  for(const r of before.operations){
    const external=state.operations[r.id];
    if(!r.held||!r.sealed||!external?.held||external.binding!==r.binding||external.action!==r.action||external.version!==r.version)
      fail('An old local claim is not permanently fenced');
  }
  if((await review.inspect()).fingerprint!==before.fingerprint)fail('Local review changed');
  const marker=path.join(DATA_DIR,'.eap-restore-block');
  // Keep the signed response in the retained recovery directory. A crash before
  // rename leaves quarantine closed; a crash after rename leaves witness required.
  durableNew(path.join(marker,'activation-'+crypto.randomUUID()+'.json'),JSON.stringify(evidence));
  const required=path.join(DATA_DIR,'.eap-witness-required');
  if(require('./minimum-epoch')()>epoch)fail('Recovery epoch cannot regress');
  const head=await witness.head();
  if(head.state.epoch!==epoch||head.state.blocked||JSON.stringify(head.state.release)!==JSON.stringify(release))
    fail('Independent release changed before activation');
  if(witness.verifyAnchor)await witness.verifyAnchor(head.state);
  const temporary=required+'.'+crypto.randomUUID();
  durableNew(temporary,JSON.stringify(head.evidence));
  fs.renameSync(temporary,required);

  syncDir(marker);syncDir(DATA_DIR);
  if(release.expiresAt<=now())fail('Independent release expired before activation');
  fs.renameSync(marker,path.join(DATA_DIR,'.eap-restore-completed-'+epoch+'-'+crypto.randomUUID()));
  syncDir(DATA_DIR);
  return {activated:true,epoch,oldClaimsReleased:false};
};
