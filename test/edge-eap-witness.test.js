'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const {fork,spawn,spawnSync}=require('node:child_process');
const {sign,verify,digest}=require('../server/lib/eap-recovery-signature');
const verifyRecovery=require('../scripts/lib/eap-recovery-verification');
const fixture=require('./lib/eap-witness-fixture');
test('independent witness starts closed and separates application from recovery authority',async t=>{
 const h=await fixture(t);assert.equal((await h.inspect()).blocked,true);
 assert.equal((await h.command('application','bootstrap',{emptyInstallation:true})).status,403);
 await h.bootstrap();assert.equal((await h.inspect()).epoch,1);
 assert.equal((await h.command('application','fence',{restoreId:'restore-1'})).status,403);
 assert.equal((await h.command('operator','fence',{restoreId:'restore-1'})).status,200);
 const state=await h.inspect();assert.equal(state.blocked,true);assert.equal(state.epoch,2);
});
test('signed witness mutations are durable and idempotent over a real process crash',async t=>{
 const h=await fixture(t),e=h.envelope('operator','bootstrap',{emptyInstallation:true,expectedRevision:0});
 const first=await h.send(e);assert.equal(first.status,200);await h.kill();await h.start();
 assert.deepEqual((await h.send(e)).body.result,first.body.result);assert.equal((await h.inspect()).revision,1);
 const changed=h.envelope('operator','bootstrap',{emptyInstallation:false,expectedRevision:0},{requestId:e.payload.requestId});
 assert.equal((await h.send(changed)).status,409);
});
test('restoring the real application DB does not restore dispatch rights in the independent witness',async t=>{
 const h=await fixture(t);await h.bootstrap();
 const p=await h.worker('prepare');
 const old=fs.readFileSync(path.join(h.app,'db.json'));
 assert.equal((await h.worker('confirm',p)).state,'succeeded');assert.equal(await h.worker('effects'),1);
 const historical=(await h.inspect()).operations[p.id];assert.equal(historical.state,'succeeded');
 fs.writeFileSync(path.join(h.app,'db.json'),old);await h.kill();await h.start();
 assert.equal((await h.worker('confirm',p)).state,'uncertain');assert.equal(await h.worker('effects'),0);
 assert.deepEqual((await h.inspect()).operations[p.id],historical);
});
test('withdrawal survives restoring the application snapshot and cannot be undone by fresh authorization',async t=>{
 const h=await fixture(t);await h.bootstrap();const p=await h.worker('prepare');const old=fs.readFileSync(path.join(h.app,'db.json'));
 await h.worker('revoke',p);assert.equal((await h.inspect()).operations[p.id].held,true);
 fs.writeFileSync(path.join(h.app,'db.json'),old);
 assert.equal((await h.worker('confirm',p)).state,'uncertain');assert.equal(await h.worker('effects'),0);
});
test('a witness epoch change fences existing proposals and survives witness restart',async t=>{
 const h=await fixture(t);await h.bootstrap();const p=await h.worker('prepare');
 assert.equal((await h.command('operator','fence',{restoreId:'restore-epoch'})).status,200);await h.kill();await h.start();
 assert.equal((await h.worker('confirm',p)).state,'uncertain');assert.equal(await h.worker('effects'),0);
 assert.equal((await h.inspect()).epoch,2);
});
test('expired, cross-tenant and mismatched-role requests are rejected',async t=>{
 const h=await fixture(t);await h.bootstrap();
 assert.equal((await h.send(h.envelope('operator','inspect',{}, {tenant:'other'}))).status,403);
 assert.equal((await h.send(h.envelope('operator','inspect',{}, {issuedAt:Date.now()-40000,expiresAt:Date.now()-1}))).status,403);
 const e=h.envelope('operator','inspect');e.payload.role='authority';assert.equal((await h.send(e)).status,403);
});
test('three-source comparison requires current independent authority and all external outcomes',async t=>{
 const h=await fixture(t);await h.bootstrap();const p=await h.worker('prepare');await h.worker('confirm',p);
 await h.command('operator','fence',{restoreId:'restore-verify'});
 const state=await h.inspect(),w=state.operations[p.id],scope={restoreId:'restore-verify',epoch:2,snapshotFingerprint:digest('snapshot')};
 assert.equal((await h.command('application','local',{...scope,operations:[{id:p.id,action:p.action,version:p.version,binding:p.binding,held:true}]})).status,200);
 assert.equal((await h.command('domain','domain',{...scope,workersDrained:true,fenceDigest:digest('fence'),operations:[{...w,outcome:'executed',evidenceDigest:digest('receipt')}]})).status,200);
 assert.equal(verifyRecovery(await h.inspect()).eligible,false);
 assert.equal((await h.command('authority','authority',{...scope,identityRevalidated:true,delegationsRevalidated:true,allowed:true,policyDigest:digest('policy'),fenceDigest:digest('fence'),validUntil:Date.now()+60000})).status,200);
 const ready=await h.inspect();assert.equal(verifyRecovery(ready).eligible,true);assert.equal(verifyRecovery(ready).releaseAllowed,false);
 assert.equal(verifyRecovery(ready,Date.now()+120000).eligible,false);
 ready.recovery.domain.operations[0].resultDigest=digest('other');assert.ok(verifyRecovery(ready).issues.includes('HISTORICAL_RECEIPT_CONFLICT'));
});

test('current authority lives outside application restore and regrant never revives a held operation',async t=>{
 const h=await fixture(t);await h.bootstrap();const p=await h.worker('prepare');
 const grant={subject:digest('member:one'),action:'/test/effect',epoch:1,validUntil:Date.now()+60000};
 assert.equal((await h.command('application','grant',{...grant,decision:'allow'})).status,403);
 assert.equal((await h.command('authority','grant',{...grant,decision:'deny'})).status,200);
 assert.equal((await h.command('authority','grant',{...grant,decision:'allow'})).status,200);
 assert.equal((await h.worker('confirm',p)).state,'uncertain');assert.equal(await h.worker('effects'),0);
 const fresh=await h.worker('prepare');assert.equal((await h.worker('confirm',fresh)).state,'succeeded');
});

for(const fault of ['none','before','after','stale','registry-rollback','registry-deleted','registry-conflict','floor-deleted','trust-anchor'])test(`complete local recovery with activation boundary: ${fault}`,async t=>{
 const h=await fixture(t);await h.bootstrap();
 const anchor=fault==='trust-anchor'?await require('./lib/eap-anchor-fixture')(t):null;
 if(anchor){await anchor.checkpoint(1,false,digest(null));h.setTrustAnchors([anchor.reader()]);}
 const p=await h.worker('prepare');
 const old=fs.readFileSync(path.join(h.app,'db.json'));
 const snapshot=path.join(h.root,'old-witness.db');
 if(fault==='registry-rollback'||anchor){
  const db=new (require('node:sqlite').DatabaseSync)(path.join(h.external,'witness.db'));
  try{db.prepare('VACUUM INTO ?').run(snapshot);}finally{db.close();}
 }
 const executed=await h.worker('confirm',p);assert.equal(executed.state,'succeeded');
 // Synthetic domain fixture: retain its real receipt outside application restore.
 const domainFile=path.join(h.external,'domain-receipt.json');fs.writeFileSync(domainFile,JSON.stringify(executed.result));
 if(anchor)await anchor.checkpoint(2,true,digest(null));
 assert.equal((await h.command('operator','fence',{restoreId:'restore-full'})).status,200);
 assert.equal(spawnSync('/bin/sh',['scripts/docker/eap-herstelblokkade.sh',h.app,'restore-full']).status,0);
 fs.writeFileSync(path.join(h.app,'db.json'),old);
 const env={...process.env,RTG_DATA_DIR:h.app,RTG_STORE:'json',DATABASE_URL:'',PG_URL:'',REDIS_URL:'',RTG_ENC_KEY:'',NODE_ENV:'test',RTG_EAP_WITNESS_CLIENT_FILE:path.join(h.root,'client.json')};
 let activationFault='';
 const cli=(...args)=>spawnSync(process.execPath,[...(activationFault?['--require','./test/lib/eap-activation-crash.js']:[]),'scripts/eap-herstelcontrole.js',...args],{env:{...env,EAP_TEST_ACTIVATION_FAULT:activationFault},encoding:'utf8',timeout:15000});
 const read=()=>{const r=cli('inspect');assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout.slice(r.stdout.indexOf('{')));};
 assert.equal(cli('activate','2').status,1,'no independent release yet');
 assert.equal(cli('seal',read().fingerprint,'operator:full-test').status,0);
 const local=read(),scope={restoreId:'restore-full',epoch:2,snapshotFingerprint:local.fingerprint};
 assert.equal((await h.command('application','local',{...scope,operations:local.operations})).status,200);
 assert.equal((await h.command('operator','release',{reviewDigest:verifyRecovery(await h.inspect()).reviewDigest})).status,409);
 assert.equal((await h.command('domain','domain',{...scope,workersDrained:true,fenceDigest:digest('stopped-workers'),operations:[{
  id:p.id,action:p.action,version:p.version,binding:p.binding,outcome:'executed',evidenceDigest:digest(fs.readFileSync(domainFile,'utf8')),resultDigest:digest(JSON.parse(fs.readFileSync(domainFile,'utf8')))
 }]})).status,200);
 assert.equal((await h.command('authority','authority',{...scope,identityRevalidated:true,delegationsRevalidated:true,allowed:true,policyDigest:digest('reviewed-policy'),fenceDigest:digest('stopped-workers'),validUntil:Date.now()+60000})).status,200);
 const report=verifyRecovery(await h.inspect());assert.equal(report.eligible,true);
 assert.equal((await h.command('operator','release',{reviewDigest:digest('old-review')})).status,409);
 assert.equal((await h.command('operator','release',{reviewDigest:report.reviewDigest})).status,200);
 assert.ok(fs.existsSync(path.join(h.app,'.eap-restore-block')),'registry release alone cannot open the app');
 await h.kill();await h.start();
 // Refresh the client URL after witness restart without changing pinned keys.
 const clientFile=path.join(h.root,'client.json'),config=JSON.parse(fs.readFileSync(clientFile));config.url=h.url;fs.writeFileSync(clientFile,JSON.stringify(config));
 assert.equal(cli('activate','1').status,1,'wrong epoch cannot activate');
 if(anchor){
  assert.equal(cli('activate','2').status,1,'independent anchor still fenced');
  assert.ok(fs.existsSync(path.join(h.app,'.eap-restore-block')));
  await anchor.checkpoint(2,false,digest((await h.inspect()).release));
 }
 if(fault==='stale'){
  await h.worker('revoke',p);assert.equal(cli('activate','2').status,1);assert.ok(fs.existsSync(path.join(h.app,'.eap-restore-block')));return;
 }
 if(['before','after'].includes(fault)){
  activationFault=fault;assert.equal(cli('activate','2').signal,'SIGKILL');activationFault='';
  assert.equal(fs.existsSync(path.join(h.app,'.eap-restore-block')),fault==='before');
  assert.ok(fs.existsSync(path.join(h.app,'.eap-witness-required')));
 }
 if(fault!=='after'){const activated=cli('activate','2');assert.equal(activated.status,0,activated.stderr);}
 assert.ok(fs.existsSync(path.join(h.app,'.eap-witness-required')));
 assert.equal(fs.existsSync(path.join(h.app,'.eap-restore-block')),false);
 assert.equal((await h.worker('confirm',p)).status,409);assert.equal(await h.worker('effects'),0);
 assert.equal((await h.command('authority','grant',{subject:digest('member:one'),action:'/test/effect',epoch:2,decision:'allow',validUntil:Date.now()+60000})).status,200);
 const fresh=await h.worker('prepare');assert.equal(fresh.recoveryEpoch,2);assert.equal((await h.worker('confirm',fresh)).state,'succeeded');assert.equal(await h.worker('effects'),1);
 const noWitness=spawnSync(process.execPath,['test/lib/edge-eap-worker.js','prepare','{}'],{env:{...env,RTG_EAP_WITNESS_CLIENT_FILE:''},encoding:'utf8'});
 assert.equal(noWitness.status,1);assert.match(noWitness.stderr,/verplicht na herstel/);
 if(anchor){
  await h.kill();
  fs.rmSync(h.app,{recursive:true});fs.mkdirSync(h.app);fs.writeFileSync(path.join(h.app,'db.json'),old);
  for(const suffix of ['','-wal','-shm'])fs.rmSync(path.join(h.external,'witness.db'+suffix),{force:true});
  fs.copyFileSync(snapshot,path.join(h.external,'witness.db'));await h.start();
  assert.equal((await h.inspect()).epoch,1);assert.equal((await anchor.inspect()).epoch,2);
  const blocked=await h.worker('prepare-safe');assert.equal(blocked.status,503);assert.match(blocked.error,/veiligheidscontrole/);
  assert.match((await h.worker('prepare-safe')).error,/geblokkeerd na herstel/);assert.equal(await h.worker('effects'),0);
 }

 if(['registry-rollback','registry-deleted','registry-conflict','floor-deleted'].includes(fault)){
  const healthy=path.join(h.root,'healthy-witness.db');
  const db=new (require('node:sqlite').DatabaseSync)(path.join(h.external,'witness.db'));
  try{db.prepare('VACUUM INTO ?').run(healthy);}finally{db.close();}
  await h.kill();
  for(const suffix of ['','-wal','-shm'])fs.rmSync(path.join(h.external,'witness.db'+suffix),{force:true});
  if(fault==='registry-rollback'){
   fs.copyFileSync(snapshot,path.join(h.external,'witness.db'));
   fs.writeFileSync(path.join(h.app,'db.json'),old); // simultaneous managed app + register rollback
  }else if(fault!=='registry-deleted'){
   fs.copyFileSync(healthy,path.join(h.external,'witness.db'));
   if(fault==='registry-conflict'){
    const db=new (require('node:sqlite').DatabaseSync)(path.join(h.external,'witness.db'));
    try{const state=JSON.parse(db.prepare('SELECT body FROM eap_witness').get().body);
     state.release.reviewDigest=digest('conflicting-release');state.revision++;
     db.prepare('UPDATE eap_witness SET body=?').run(JSON.stringify(state));
    }finally{db.close();}
   }else fs.unlinkSync(path.join(h.app,'.eap-witness-required'));
  }
  await h.start();
  if(['registry-rollback','registry-deleted'].includes(fault))assert.equal((await h.inspect()).epoch,1);
  const denied=await h.worker('prepare-safe');assert.equal(denied.status,503);
  assert.ok(fs.existsSync(path.join(h.app,'.eap-restore-block')),'incident stays durably blocked');
  await h.kill();
  for(const suffix of ['','-wal','-shm'])fs.rmSync(path.join(h.external,'witness.db'+suffix),{force:true});
  fs.copyFileSync(healthy,path.join(h.external,'witness.db'));await h.start();
  const restarted=await h.worker('prepare-safe');assert.equal(restarted.status,503);assert.match(restarted.error,/geblokkeerd na herstel/);
  assert.equal(await h.worker('effects'),fault==='registry-rollback'?0:1,'no extra business effect');
 }


});

test('two independent witness processes serialize the same dispatch claim',async t=>{
 const h=await fixture(t);await h.bootstrap();const p=await h.worker('prepare'),first=h.url;await h.start();
 const state=await h.inspect(),body={id:p.id,binding:p.binding,epoch:1,expectedRevision:state.revision};
 const results=await Promise.all([h.send(h.envelope('application','dispatch',body),first),h.send(h.envelope('application','dispatch',body))]);
 assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);assert.equal((await h.inspect()).operations[p.id].state,'dispatched');
});
test('configured witness outage fails closed without invoking the business effect',async t=>{
 const h=await fixture(t);await h.bootstrap();const p=await h.worker('prepare');await h.kill();
 assert.equal((await h.worker('confirm',p)).state,'uncertain');assert.equal(await h.worker('effects'),0);
});

test('lost witness receipt acknowledgement preserves actual success and reconciles after restart',async t=>{
 const h=await fixture(t);await h.bootstrap();const p=await h.worker('prepare');await h.kill();await h.start(true);
 const result=await h.worker('confirm',p);assert.equal(result.state,undefined,'no unconfirmed success response');assert.equal(typeof result.error,'string');
 await h.start();const status=await h.worker('status',p);assert.equal(status.state,'succeeded');assert.equal(await h.worker('effects'),1);
 assert.equal((await h.inspect()).operations[p.id].state,'succeeded');
 assert.equal((await h.worker('reconcile',p)).state,'succeeded');assert.equal(await h.worker('effects'),1);
});

test('a running client rereads its minimum epoch before accepting a new response',async t=>{
 const h=await fixture(t);await h.bootstrap();let floor=1;
 const client=require('../server/lib/eap-witness-client')({url:h.url,tenant:'rtg-test',privateKey:h.privateKeys.application,publicKey:h.keys.receiver,minimumEpoch:()=>floor});
 assert.equal((await client.request('head')).epoch,1);floor=2;
 await assert.rejects(client.request('head'),/oudere/);
});

test('domain claims and a long-lived floor reader reject old epochs and changed floor evidence',async t=>{
 const h=await fixture(t);await h.bootstrap();const p=await h.worker('prepare');
 const proof=sign({protocol:1,result:{tenant:'rtg-test',epoch:2,blocked:false,release:{epoch:2}}},h.privateKeys.receiver);
 const script=`
 const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
 const minimum=require('./server/kern/stuur/eap/minimum-epoch');
 const claim=require('./server/kern/stuur/eap/contract').assertClaim;
 const proof=JSON.parse(process.argv[1]),r=JSON.parse(process.argv[2]);
 const file=path.join(process.env.RTG_DATA_DIR,'.eap-witness-required');
 assert.equal(minimum(),1);fs.writeFileSync(file,JSON.stringify(proof));assert.equal(minimum(),2);
 assert.throws(()=>claim({[r.id]:r},{id:r.id,binding:r.binding},r.owner,r.action,r.input,r.version),/verouderde herstelepoch/);
 proof.payload.result.epoch=3;fs.writeFileSync(file,JSON.stringify(proof));
 assert.throws(()=>minimum(),/niet controleerbaar/);
 `;
 const result=spawnSync(process.execPath,['-e',script,JSON.stringify(proof),JSON.stringify(JSON.parse(fs.readFileSync(path.join(h.app,'db.json'))).edgeExecutions[p.id])],{encoding:'utf8',env:{...process.env,RTG_DATA_DIR:h.app,RTG_STORE:'json',RTG_EAP_WITNESS_CLIENT_FILE:path.join(h.root,'client.json')}});
 assert.equal(result.status,0,result.stderr);
});

test('removing the register file while its process is alive refuses execution',async t=>{
 const h=await fixture(t);await h.bootstrap();const p=await h.worker('prepare');
 fs.unlinkSync(path.join(h.external,'witness.db'));
 assert.equal((await h.send(h.envelope('application','head'))).status,503);
 assert.equal((await h.worker('confirm',p)).state,'uncertain');
 assert.equal(await h.worker('effects'),0);
});
