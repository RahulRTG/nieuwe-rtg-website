/* Every pinned anchor must agree; unavailable or conflicting is not a quorum.
   Application readers cannot publish checkpoints or approve recovery. */
'use strict';
const fs=require('node:fs'),crypto=require('node:crypto');
const {digest}=require('../../../lib/eap-recovery-signature');
const identity=p=>crypto.createPublicKey(p).export({type:'spki',format:'der'}).toString('base64');
module.exports=config=>{
 if(config.trustAnchors===undefined)return null; // explicit migration boundary
 if(!Array.isArray(config.trustAnchors)||!config.trustAnchors.length)throw Error('Trust Anchor configuration is empty');
 const keys=new Set([identity(config.publicKey)]),urls=new Set([new URL(config.url).href]);
 const readers=config.trustAnchors.map(anchor=>{
  const key=identity(anchor.publicKey),url=new URL(anchor.url).href;
  if(anchor.tenant!==config.tenant||keys.has(key)||urls.has(url))throw Error('Distinct pinned anchors in the same tenant required');
  keys.add(key);urls.add(url);
  const privateKey=fs.readFileSync(anchor.signingKeyFile,'utf8');
  return require('../../../lib/eap-witness-client')({...anchor,privateKey},'application');
 });
 return async state=>{
  const replies=await Promise.all(readers.map(reader=>reader.request('head')));
  if(replies.some(anchor=>!anchor.initialized||anchor.blocked||anchor.tenant!==config.tenant||
   anchor.epoch!==state.epoch||anchor.checkpointDigest!==digest(state.release||null))){
   require('./rollback-quarantine')();
   throw Object.assign(Error('De veiligheidscontrole is niet afgerond. Uitvoering blijft geblokkeerd.'),{status:503,code:'EAP_TRUST_ANCHOR_BLOCKED'});
  }
  return {verified:true,anchors:replies.length,epoch:state.epoch};
 };
};
