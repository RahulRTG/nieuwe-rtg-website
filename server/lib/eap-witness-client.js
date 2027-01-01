'use strict';
const crypto=require('node:crypto');
const {intern}=require('./haal');
const {sign,verify,digest}=require('./eap-recovery-signature');
module.exports=(config,role='application')=>{
  const url=new URL(config.url);
  if(url.protocol!=='https:' && !(url.protocol==='http:'&&['127.0.0.1','[::1]','localhost'].includes(url.hostname)))
    throw Error('Witness requires HTTPS outside loopback');
  const reject=message=>{throw Object.assign(Error(message),{status:503});};
  async function request(command,body={},evidence=false){
    const at=Date.now(),payload={protocol:1,tenant:config.tenant,role,command,body,
      requestId:crypto.randomUUID(),issuedAt:at,expiresAt:at+30000};
    const envelope=sign(payload,config.privateKey);
    const response=await intern(url,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(envelope),signal:AbortSignal.timeout(5000)});
    if(!response.ok)reject('Het onafhankelijke uitvoeringsregister weigert deze stap.');
    let bytes=0;const chunks=[];
    for await(const part of response.body){bytes+=part.length;if(bytes>2*1024*1024)reject('Registerantwoord te groot.');chunks.push(part);}
    const signed=JSON.parse(Buffer.concat(chunks).toString('utf8')),p=signed.payload;
    if(!verify(signed,config.publicKey)||p.protocol!==1||p.requestId!==payload.requestId||p.requestDigest!==digest(envelope)||
       !Number.isSafeInteger(p.issuedAt)||p.issuedAt<at-5000||p.issuedAt>Date.now()+5000)
      reject('Het onafhankelijke registerantwoord is niet bevestigd.');
    if(config.validateState)config.validateState(p.result);
    const floor=typeof config.minimumEpoch==='function'?config.minimumEpoch():(config.minimumEpoch??1);
    if(!Number.isSafeInteger(floor)||floor<1||!Number.isSafeInteger(p.result?.epoch)||p.result.epoch<floor)
      reject('Het onafhankelijke register biedt een oudere of ongeldige herstelepoch.');
    return evidence?{state:p.result,evidence:signed}:p.result;
  }
  async function write(command,body){
    const state=await request('head');
    return request(command,{...body,expectedRevision:state.revision});
  }
  return {request,write};
};
