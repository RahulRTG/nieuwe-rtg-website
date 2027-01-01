/* Local anti-regression floor, preserved by managed app restore. Read afresh
   for every witness response and domain claim; never cache across recovery.
   This is not protection against simultaneous rollback of both trust domains. */
'use strict';
const fs=require('node:fs'),path=require('node:path');
const { DATA_DIR }=require('../../../db/opslag');
const {verify,digest}=require('../../../lib/eap-recovery-signature');
const fail=()=>{require('./rollback-quarantine')();throw Object.assign(Error('De minimale herstelepoch is niet controleerbaar.'),{status:503});};
function read(config){
  if(!config){
    const file=process.env.RTG_EAP_WITNESS_CLIENT_FILE;
    if(file)config=JSON.parse(fs.readFileSync(file,'utf8'));
  }
  const floor=config?(config.minimumEpoch??1):0;
  if(!Number.isSafeInteger(floor)||floor<(config?1:0))fail();
  const file=path.join(DATA_DIR,'.eap-witness-required');
  let fd;
  try{fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);}
  catch(e){if(e.code==='ENOENT'){
    if(fs.existsSync(DATA_DIR)&&fs.readdirSync(DATA_DIR).some(name=>name.startsWith('.eap-restore-completed-')))fail();
    return {floor,anchor:null};
  }fail();}
  try{
    const stat=fs.fstatSync(fd);if(!stat.isFile()||stat.size>65536)fail();
    const proof=JSON.parse(fs.readFileSync(fd,'utf8')),state=proof.payload?.result;
    if(!config||!verify(proof,config.publicKey)||proof.payload.protocol!==1||state?.tenant!==config.tenant||
       !Number.isSafeInteger(state.epoch)||state.epoch<1||state.blocked!==false||state.release?.epoch!==state.epoch)fail();
    // Historical signed release is a floor even after its activation window ends.
    return {floor:Math.max(floor,state.epoch),anchor:state};
  }catch(e){if(e.status===503)throw e;fail();}finally{fs.closeSync(fd);}
};

module.exports=config=>read(config).floor;
module.exports.assertState=(config,state)=>{
 const {floor,anchor}=read(config);
 if(!Number.isSafeInteger(state?.epoch)||state.epoch<floor)fail();
 if(anchor&&state.epoch===anchor.epoch&&
    (state.revision<anchor.revision||digest(state.release)!==digest(anchor.release)))fail();
};
