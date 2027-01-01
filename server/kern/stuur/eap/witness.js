/* Optional migration boundary. Once configured, outages never fall back to
   unwitnessed execution. The receiver must be administered outside app restore. */
'use strict';
const fs=require('node:fs');
const { digest }=require('../../../lib/eap-recovery-signature');
module.exports=function make(config){
  if(!config){
    const file=process.env.RTG_EAP_WITNESS_CLIENT_FILE;
    if(!file)return null;
    config=JSON.parse(fs.readFileSync(file,'utf8'));
    config.privateKey=fs.readFileSync(config.signingKeyFile,'utf8');
  }
  const base=config;
  const verifyAnchor=require('./trust-anchor')(config);
  const {request,write}=require('../../../lib/eap-witness-client')({...config,minimumEpoch:()=>require('./minimum-epoch')(base),validateState:state=>require('./minimum-epoch').assertState(base,state)},'application');
  return {
    verifyAnchor:state=>verifyAnchor?verifyAnchor(state):null,
    inspect:()=>request('inspect',{},true),
    head:()=>request('head',{},true),
    async epoch(){const state=await request('head');if(!state.initialized||state.blocked)throw Object.assign(Error('Herstelcontrole houdt uitvoering gesloten.'),{status:503});if(verifyAnchor)await verifyAnchor(state);return state.epoch;},
    register:r=>write('register',{id:r.id,subject:digest(r.owner),binding:r.binding,action:r.action,version:r.version,epoch:r.recoveryEpoch}),
    async dispatch(r){if(verifyAnchor)await verifyAnchor(await request('head'));return write('dispatch',{id:r.id,binding:r.binding,epoch:r.recoveryEpoch});},
    hold:r=>write('hold',{id:r.id,binding:r.binding}),
    receipt:r=>write('receipt',{id:r.id,binding:r.binding,resultDigest:digest(r.result)})
  };
};
