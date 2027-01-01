'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const {fork,spawn}=require('node:child_process');
const {sign,verify,digest}=require('../../server/lib/eap-recovery-signature');
async function fixture(t, options={}){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'eap-independent-')),app=path.join(root,'application'),external=path.join(root,'independent');
 fs.mkdirSync(app);fs.mkdirSync(external);const keys={},privateKeys={};
 for(const role of ['application','operator','domain','authority','receiver']){
  const pair=crypto.generateKeyPairSync('ed25519');keys[role]=pair.publicKey.export({type:'spki',format:'pem'});
  privateKeys[role]=pair.privateKey.export({type:'pkcs8',format:'pem'});
 }
 const receiverKey=path.join(external,'receiver.pem');fs.writeFileSync(receiverKey,privateKeys.receiver,{mode:0o600});
 const config={purpose:options.purpose||'eap-witness',database:path.join(external,'witness.db'),tenant:'rtg-test',signingKeyFile:receiverKey,
  keys:Object.fromEntries((options.purpose==='trust-anchor'?['application','operator','authority']:['application','operator','domain','authority']).map(r=>[r,keys[r]]))};
 const configFile=path.join(external,'config.json');fs.writeFileSync(configFile,JSON.stringify(config));
 const children=[];let child,url;
 const start=async(crashReceipt=false)=>{
  child=fork(path.join(__dirname,'eap-witness-worker.js'),[],{env:{...process.env,EAP_TEST_CONFIG:configFile,EAP_TEST_CRASH_RECEIPT:crashReceipt?'1':''},silent:true});children.push(child);
  const ready=await new Promise((resolve,reject)=>{child.once('message',resolve);child.once('error',reject);child.once('exit',()=>reject(Error('Witness exited')));});
  url=`http://127.0.0.1:${ready.port}/eap/witness`;
 };
 const kill=async()=>{if(child.exitCode===null&&child.signalCode===null)await new Promise(r=>{child.once('exit',r);child.kill('SIGKILL');});};
 t.after(async()=>{for(const c of children)if(c.exitCode===null&&c.signalCode===null)await new Promise(r=>{c.once('exit',r);c.kill('SIGKILL');});fs.rmSync(root,{recursive:true,force:true});});
 await start();
 const envelope=(role,command,body={},extra={})=>sign({protocol:1,tenant:'rtg-test',requestId:crypto.randomUUID(),role,command,body,issuedAt:Date.now(),expiresAt:Date.now()+30000,...extra},privateKeys[role]);
 const send=async (e,target=url)=>{
  const response=await fetch(target,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(e),signal:AbortSignal.timeout(5000)});
  const body=await response.json();
  if(response.ok){assert.equal(verify(body,keys.receiver),true);assert.equal(body.payload.requestDigest,digest(e));}
  return {status:response.status,body:response.ok?body.payload:body};
 };
 const inspect=async()=>{const r=await send(envelope('operator','inspect'));assert.equal(r.status,200);return r.body.result;};
 const command=async(role,name,body={})=>{const state=await inspect();return send(envelope(role,name,{...body,expectedRevision:state.revision}));};
 const bootstrap=async()=>{
  assert.equal((await command('operator','bootstrap',{emptyInstallation:true})).status,200);
  assert.equal((await command('authority','grant',{subject:digest('member:one'),action:'/test/effect',epoch:1,decision:'allow',validUntil:Date.now()+300000})).status,200);
 };
 let trustAnchors=options.trustAnchors;
 const worker=async(mode,p)=>{
  const privateFile=path.join(root,'application.pem');fs.writeFileSync(privateFile,privateKeys.application,{mode:0o600});
  const client=path.join(root,'client.json');fs.writeFileSync(client,JSON.stringify({url,tenant:'rtg-test',signingKeyFile:privateFile,publicKey:keys.receiver,...(trustAnchors===undefined?{}:{trustAnchors})}));
  const c=spawn(process.execPath,[path.join(__dirname,'edge-eap-worker.js'),mode,JSON.stringify(p||{})],{env:{...process.env,RTG_EAP_WITNESS_CLIENT_FILE:client,RTG_DATA_DIR:app,RTG_STORE:'json',DATABASE_URL:'',PG_URL:'',REDIS_URL:'',RTG_ENC_KEY:'',NODE_ENV:'test'}});
  let out='',err='';c.stdout.on('data',d=>out+=d);c.stderr.on('data',d=>err+=d);
  const code=await new Promise((resolve,reject)=>{c.once('exit',resolve);c.once('error',reject);});assert.equal(code,0,err);
  return JSON.parse(out.split('\n').find(l=>l.startsWith('EAP_RESULT:')).slice(11));
 };
 return {setTrustAnchors:value=>{trustAnchors=value;},root,get url(){return url;},app,external,keys,privateKeys,send,envelope,inspect,command,bootstrap,worker,kill,start};
}
module.exports=fixture;
