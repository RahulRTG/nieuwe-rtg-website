/* Separate recovery witness. Its database and trust configuration must never
   belong to the RTG application restore set. No business effects live here.
   This reference implementation does not claim WORM storage or host isolation. */
'use strict';
const fs=require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const { verify, digest } = require('../../server/lib/eap-recovery-signature');
const fail = message => { throw Object.assign(new Error(message), { status: 409 }); };
const sha = x => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x);
const name = x => typeof x === 'string' && /^[A-Za-z0-9:/.\-_]{1,160}$/.test(x) && !['__proto__','prototype','constructor'].includes(x);
const roles = { bootstrap:'operator', register:'application', dispatch:'application', receipt:'application', hold:'application',
  fence:'operator', release:'operator', grant:'authority', inspect:null, head:null, local:'application', domain:'domain', authority:'authority' };
module.exports = ({ file, tenant, keys, now = Date.now }) => {
  if (!name(tenant) || !keys || !['application','operator','domain','authority'].every(r=>keys[r]))
    throw Error('Explicit tenant and four pinned recovery roles are required');
  const crypto = require('node:crypto');
  const publicKeys = Object.values(keys).map(k=>{const key=crypto.createPublicKey(k);if(key.asymmetricKeyType!=='ed25519')throw Error('Ed25519 recovery keys required');return key.export({type:'spki',format:'der'}).toString('base64');});
  if (new Set(publicKeys).size !== publicKeys.length) throw Error('Recovery roles must use distinct keys');
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000;');
  db.exec('CREATE TABLE IF NOT EXISTS eap_witness (tenant TEXT PRIMARY KEY, body TEXT NOT NULL); CREATE TABLE IF NOT EXISTS eap_events (seq INTEGER PRIMARY KEY, request_id TEXT UNIQUE NOT NULL, request_hash TEXT NOT NULL, envelope TEXT NOT NULL, response TEXT NOT NULL);');
  db.exec("CREATE TRIGGER IF NOT EXISTS eap_events_no_update BEFORE UPDATE ON eap_events BEGIN SELECT RAISE(ABORT,'append-only EAP evidence'); END; CREATE TRIGGER IF NOT EXISTS eap_events_no_delete BEFORE DELETE ON eap_events BEGIN SELECT RAISE(ABORT,'append-only EAP evidence'); END;");
  const identity=fs.lstatSync(file);
  const initial = () => ({tenant, revision:0, epoch:1, blocked:true, initialized:false, operations:{}, grants:{}, recovery:null});
  const load = () => { const r=db.prepare('SELECT body FROM eap_witness WHERE tenant=?').get(tenant); return r?JSON.parse(r.body):initial(); };
  function operation(s,p) {
    const r=s.operations[p.id];
    if (!r || r.binding !== p.binding) fail('Unknown or changed operation');
    return r;
  }
  function reduce(s,p) {
    const b=p.body;
    if (p.command==='bootstrap') {
      if(s.initialized || s.revision!==0 || b.emptyInstallation!==true) fail('Bootstrap is only for an explicitly empty new installation');
      s.initialized=true;s.blocked=false;return;
    }
    if (!s.initialized) fail('Witness not initialized; no historical coverage');
    if (p.command==='fence') {
      if(!name(b.restoreId)) fail('Restore identity required');
      if(s.blocked) fail('An unresolved recovery already exists');
      s.epoch++;s.blocked=true;s.release=null;s.recovery={id:b.restoreId,epoch:s.epoch,local:null,domain:null,authority:null};return;
    }
    if(p.command==='release') {
      const report=require('./eap-recovery-verification')(s,now());
      if(!report.eligible || b.reviewDigest!==report.reviewDigest)fail('Recovery is incomplete or review changed');
      s.release={epoch:s.epoch,restoreId:s.recovery.id,snapshotFingerprint:report.snapshotFingerprint,
        reviewDigest:report.reviewDigest,issuedAt:now(),expiresAt:s.recovery.authority.validUntil};
      for(const r of Object.values(s.operations))r.held=true;
      s.blocked=false;return;
    }
    if(p.command==='grant') {
      if(!sha(b.subject)||!name(b.action)||b.epoch!==s.epoch||!['allow','deny'].includes(b.decision)||
         !Number.isSafeInteger(b.validUntil)||b.validUntil<=now()||b.validUntil>now()+300000)fail('Invalid current authority grant');
      s.grants[digest({subject:b.subject,action:b.action})]={subject:b.subject,action:b.action,epoch:s.epoch,decision:b.decision,validUntil:b.validUntil};
      if(b.decision==='deny')for(const r of Object.values(s.operations))if(r.subject===b.subject&&r.action===b.action)r.held=true;
      return;
    }
    if (p.command==='register') {
      if(s.blocked || b.epoch!==s.epoch || !name(b.id) || !sha(b.subject) || !name(b.action) || !sha(b.binding) || !Number.isSafeInteger(b.version) || b.version<1)
        fail('Registration is fenced or invalid');
      if(Object.hasOwn(s.operations,b.id)) fail('Operation identity already registered');
      s.operations[b.id]={id:b.id,subject:b.subject,action:b.action,version:b.version,binding:b.binding,epoch:b.epoch,state:'prepared',resultDigest:null};return;
    }
    if(p.command==='dispatch') {
      const r=operation(s,b);
      const grant=s.grants[digest({subject:r.subject,action:r.action})];
      if(!grant||grant.decision!=='allow'||grant.epoch!==s.epoch||grant.validUntil<=now())fail('Current independent authority required');
      if(s.blocked || r.held || b.epoch!==s.epoch || r.epoch!==s.epoch || r.state!=='prepared') fail('Dispatch is fenced or already claimed');
      r.state='dispatched';return;
    }
    if(p.command==='hold') { operation(s,b).held=true;return; }
    if(p.command==='receipt') {
      const r=operation(s,b);
      if(!sha(b.resultDigest) || !['dispatched','succeeded'].includes(r.state) || (r.resultDigest && r.resultDigest!==b.resultDigest))
        fail('Conflicting or unclaimed receipt');
      if(r.state==='succeeded')return;
      r.state='succeeded';r.resultDigest=b.resultDigest;
      if(s.recovery){s.recovery.local=null;s.recovery.domain=null;s.recovery.authority=null;}return;
    }
    if(!s.blocked || !s.recovery || b.restoreId!==s.recovery.id || b.epoch!==s.epoch || !sha(b.snapshotFingerprint))
      fail('Recovery statement belongs to another restoration');
    if(p.command==='local') {
      if(!Array.isArray(b.operations) || b.operations.length>10000 || b.operations.some(r=>!name(r.id)||!sha(r.binding)||r.held!==true))
        fail('Every restored operation must remain held');
      s.recovery.local=b;s.recovery.domain=null;s.recovery.authority=null;return;
    }
    if(p.command==='domain') {
      if(!Array.isArray(b.operations) || b.operations.length>10000 || b.operations.some(r=>!name(r.id)||!sha(r.binding)||!sha(r.evidenceDigest)||
          !['executed','not-executed','uncertain'].includes(r.outcome)||(r.outcome==='executed'&&!sha(r.resultDigest))))
        fail('Invalid domain evidence');
      if(b.workersDrained!==true || !sha(b.fenceDigest)) fail('Domain workers and effects must be fenced');
      s.recovery.domain=b;s.recovery.authority=null;return;
    }
    if(p.command==='authority') {
      if(b.identityRevalidated!==true || b.delegationsRevalidated!==true || b.allowed!==true || !sha(b.policyDigest) ||
         !sha(b.fenceDigest) || !Number.isSafeInteger(b.validUntil) || b.validUntil<=now() || b.validUntil>now()+300000)
        fail('Fresh independent authorization is required');
      s.recovery.authority=b;return;
    }
    fail('Unsupported command');
  }
  function execute(envelope) {
    let current;
    try{current=fs.lstatSync(file);}catch{throw Object.assign(Error('Witness storage is missing'),{status:503});}
    if(!current.isFile()||current.ino!==identity.ino||current.dev!==identity.dev)
      throw Object.assign(Error('Witness storage was replaced'),{status:503});
    const p=envelope?.payload,t=now();
    if(!p || p.protocol!==1 || p.tenant!==tenant || !name(p.requestId) || !Object.hasOwn(roles,p.command) ||
       !Object.hasOwn(keys,p.role) || (roles[p.command] && roles[p.command]!==p.role) || !verify(envelope,keys[p.role]) ||
       !Number.isSafeInteger(p.issuedAt) || !Number.isSafeInteger(p.expiresAt) || p.issuedAt>t || p.expiresAt<=t ||
       p.expiresAt-p.issuedAt>300000 || !p.body || typeof p.body!=='object' || Array.isArray(p.body))
      throw Object.assign(new Error('Invalid, expired or unauthorized witness request'),{status:403});
    if(p.command==='inspect') return load();
    if(p.command==='head'){const s=load();return {tenant,epoch:s.epoch,revision:s.revision,blocked:s.blocked,initialized:s.initialized,release:s.release||null};}
    db.exec('BEGIN IMMEDIATE');
    try {
      const requestHash=digest(envelope),old=db.prepare('SELECT request_hash,response FROM eap_events WHERE request_id=?').get(p.requestId);
      if(old){if(old.request_hash!==requestHash)fail('Request identity reused with different content');db.exec('COMMIT');return JSON.parse(old.response);}
      const s=load();
      if(p.body.expectedRevision!==s.revision)fail('Witness revision changed; inspect again');
      reduce(s,p);s.revision++;
      const response={tenant,epoch:s.epoch,revision:s.revision,blocked:s.blocked,release:s.release||null};
      db.prepare('INSERT INTO eap_witness VALUES (?,?) ON CONFLICT(tenant) DO UPDATE SET body=excluded.body').run(tenant,JSON.stringify(s));
      db.prepare('INSERT INTO eap_events(request_id,request_hash,envelope,response) VALUES (?,?,?,?)').run(p.requestId,requestHash,JSON.stringify(envelope),JSON.stringify(response));
      db.exec('COMMIT');return response;
    }catch(e){try{db.exec('ROLLBACK');}catch{}throw e;}
  }
  return {execute,close:()=>db.close()};
};
