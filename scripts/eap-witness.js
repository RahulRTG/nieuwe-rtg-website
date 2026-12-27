#!/usr/bin/env node
/* Standalone receiver. Run on a separately administered host behind authenticated
   TLS ingress; this process binds only to loopback. No application DB access. */
'use strict';
const fs=require('node:fs'),path=require('node:path');
const configPath=process.env.RTG_EAP_WITNESS_CONFIG;
if(!configPath||!path.isAbsolute(configPath))throw Error('Explicit absolute RTG_EAP_WITNESS_CONFIG required');
const config=JSON.parse(fs.readFileSync(configPath,'utf8'));
if(!path.isAbsolute(config.database)||!path.isAbsolute(config.signingKeyFile))throw Error('Absolute witness paths required');
const parent=fs.realpathSync(path.dirname(config.database));
{
  const configured=process.env.RTG_DATA_DIR||path.join(__dirname,'../server/data');
  const app=fs.existsSync(configured)?fs.realpathSync(configured):path.resolve(configured);
  if(parent===app||parent.startsWith(app+path.sep))throw Error('Witness must be outside application storage');
}
if(fs.existsSync(config.database)&&!fs.lstatSync(config.database).isFile())throw Error('Witness database must be a regular file');
process.umask(0o077);
const privateKey=fs.readFileSync(config.signingKeyFile,'utf8');
const crypto=require('node:crypto'),publicKey=crypto.createPublicKey(privateKey);
if(publicKey.asymmetricKeyType!=='ed25519')throw Error('Ed25519 response key required');
const pub=publicKey.export({type:'spki',format:'pem'});
if(Object.values(config.keys).some(k=>crypto.createPublicKey(k).export({type:'spki',format:'pem'})===pub))throw Error('Witness response key must be separate from request roles');
if(config.purpose!==undefined&&!['eap-witness','trust-anchor'].includes(config.purpose))throw Error('Unknown receiver purpose');
const store=require(config.purpose==='trust-anchor'?'./lib/eap-trust-anchor-store':'./lib/eap-witness-store')({file:config.database,tenant:config.tenant,keys:config.keys});
const server=require('./lib/eap-witness-http')({store,signingKey:privateKey});
server.requestTimeout=10000;server.headersTimeout=5000;
const port=config.port??9467;
if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid witness port');
server.listen(port,'127.0.0.1',()=>console.log('EAP '+(config.purpose||'eap-witness')+' listening on loopback; initial state is closed'));
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(()=>{store.close();process.exit(0);}));
