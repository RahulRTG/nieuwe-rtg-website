/* Independent recovery checkpoints. Separate deployment and custody are required;
   SQLite append-only rules are not hardware anti-rollback or WORM guarantees. */
'use strict';
const fs=require('node:fs'),crypto=require('node:crypto');
const {DatabaseSync}=require('node:sqlite');
const {verify,digest}=require('../../server/lib/eap-recovery-signature');
const fail=message=>{throw Object.assign(Error(message),{status:409});};
module.exports=({file,tenant,keys,now=Date.now})=>{
 if(typeof tenant!=='string'||!tenant||!['application','operator','authority'].every(r=>keys?.[r]))throw Error('Explicit tenant and three pinned roles required');
 const identities=Object.values(keys).map(p=>{const k=crypto.createPublicKey(p);if(k.asymmetricKeyType!=='ed25519')throw Error('Ed25519 required');return k.export({type:'spki',format:'der'}).toString('base64');});
 if(new Set(identities).size!==identities.length)throw Error('Separate role keys required');
 const db=new DatabaseSync(file);
 db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS checkpoints(revision INTEGER PRIMARY KEY, request_id TEXT UNIQUE NOT NULL, request_digest TEXT NOT NULL, state TEXT NOT NULL, envelope TEXT NOT NULL);');
 for(const operation of ['UPDATE','DELETE'])db.exec(`CREATE TRIGGER IF NOT EXISTS checkpoint_no_${operation} BEFORE ${operation} ON checkpoints BEGIN SELECT RAISE(ABORT,'append-only checkpoint'); END;`);
 const identity=fs.lstatSync(file);
 function head(){const row=db.prepare('SELECT state FROM checkpoints ORDER BY revision DESC LIMIT 1').get();return row?JSON.parse(row.state):{tenant,epoch:1,revision:0,checkpointDigest:null,initialized:false,blocked:true};}
 function validate(envelope,role){const p=envelope?.payload,t=now();
  if(!p||p.protocol!==1||p.tenant!==tenant||p.role!==role||!Object.hasOwn(keys,role)||!verify(envelope,keys[role])||
   typeof p.requestId!=='string'||p.requestId.length>160||!p.requestId||
   !Number.isSafeInteger(p.issuedAt)||!Number.isSafeInteger(p.expiresAt)||p.issuedAt>t||p.expiresAt<=t||p.expiresAt-p.issuedAt>300000)
   fail('Invalid checkpoint authority or freshness');
  return p;
 }
 function execute(envelope){
  const stat=fs.lstatSync(file);if(!stat.isFile()||stat.ino!==identity.ino||stat.dev!==identity.dev)fail('Anchor storage replaced');
  const p=validate(envelope,envelope?.payload?.role);
  if(['head','inspect'].includes(p.command))return head();
  if(p.command!=='checkpoint'||p.role!=='operator')fail('Only dual-controlled checkpoint writes are allowed');
  const approval=validate(p.body?.approval,'authority'),b=p.body;
  const target={epoch:b.epoch,checkpointDigest:b.checkpointDigest,blocked:b.blocked,expectedRevision:b.expectedRevision};
  if(approval.command!=='checkpoint'||digest(approval.body)!==digest(target)||
   !Number.isSafeInteger(b.epoch)||b.epoch<1||!Number.isSafeInteger(b.expectedRevision)||b.expectedRevision<0||typeof b.blocked!=='boolean'||
   typeof b.checkpointDigest!=='string'||! /^[a-f0-9]{64}$/.test(b.checkpointDigest))fail('Exact second approval required');
  db.exec('BEGIN IMMEDIATE');
  try{
   const old=head(),prior=db.prepare('SELECT request_digest FROM checkpoints WHERE request_id=?').get(p.requestId);
   if(prior&&prior.request_digest!==digest(envelope))fail('Checkpoint request identity reused');
   if(old.initialized&&old.epoch===b.epoch&&old.checkpointDigest===b.checkpointDigest&&old.blocked===b.blocked){db.exec('COMMIT');return old;}
   const initial=!old.initialized&&b.epoch===1;
   const fence=old.initialized&&b.epoch===old.epoch+1&&b.blocked;
   const release=old.initialized&&old.blocked&&b.epoch===old.epoch&&!b.blocked;
   if(old.revision!==b.expectedRevision||!(initial||fence||release))fail('Checkpoint cannot regress, fork or skip generations');
   if(b.blocked&&b.checkpointDigest!==digest(null))fail('A fenced generation cannot assert a release');
   const state={tenant,epoch:b.epoch,revision:old.revision+1,checkpointDigest:b.checkpointDigest,initialized:true,blocked:b.blocked};
   db.prepare('INSERT INTO checkpoints VALUES(?,?,?,?,?)').run(state.revision,p.requestId,digest(envelope),JSON.stringify(state),JSON.stringify(envelope));
   db.exec('COMMIT');return state;
  }catch(e){try{db.exec('ROLLBACK');}catch{}throw e;}
 }
 return {kind:'trust-anchor',execute,close:()=>db.close()};
};
