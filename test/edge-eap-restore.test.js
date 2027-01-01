'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
function fixture(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-eap-restore-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const env={...process.env,RTG_DATA_DIR:dir,RTG_STORE:'json',DATABASE_URL:'',PG_URL:'',REDIS_URL:'',RTG_ENC_KEY:'',RTG_VERRAAD:'',NODE_ENV:'test'};
 const raw=(mode,p)=>spawnSync(process.execPath,[path.join(__dirname,'lib/edge-eap-worker.js'),mode,JSON.stringify(p||{})],{env,encoding:'utf8',timeout:15000});
 const run=(mode,p)=>{const r=raw(mode,p);assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout.split('\n').find(l=>l.startsWith('EAP_RESULT:')).slice(11));};
 const block=()=>{const r=spawnSync('/bin/sh',['scripts/docker/eap-herstelblokkade.sh',dir,'test-restore'],{encoding:'utf8'});assert.equal(r.status,0,r.stderr);};
 const review=(mode,...args)=>spawnSync(process.execPath,['scripts/eap-herstelcontrole.js',mode,...args],{env,encoding:'utf8',timeout:15000});
 const inspected=()=>{const r=review('inspect');assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout.slice(r.stdout.indexOf('{')));};
 return {dir,raw,run,block,review,inspected};
}
test('an actually restored old prepared snapshot cannot replay an already executed action',t=>{
 const h=fixture(t),p=h.run('prepare');
 const old=fs.readFileSync(path.join(h.dir,'db.json'));
 assert.equal(h.run('confirm',p).state,'succeeded');assert.equal(h.run('effects'),1);
 h.block();fs.writeFileSync(path.join(h.dir,'db.json'),old);
 assert.equal(h.run('status',p).state,'prepared','the old database really was restored');
 assert.equal(h.run('confirm',p).status,503);assert.equal(h.run('effects'),0);
 const fresh=h.raw('prepare');assert.notEqual(fresh.status,0);assert.match(fresh.stderr,/EAP-uitvoering staat geblokkeerd/);
 assert.equal(h.run('confirm',p).status,503,'quarantine survives another process restart');
});
test('restore quarantine also blocks the domain transaction with an old executing claim',t=>{
 const h=fixture(t),p=h.run('prepare');
 assert.equal(h.raw('crash-before-domain-commit',p).signal,'SIGKILL');
 assert.equal(h.run('status',p).state,'executing');
 h.block();assert.deepEqual(h.run('direct-effect',p),{status:503,code:'EAP_RESTORE_BLOCKED'});
 assert.equal(h.run('reconcile',p).state,'needs_review');assert.equal(h.run('effects'),0);
});
test('managed restore installs quarantine before destructive commands and preserves it',()=>{
 const script=fs.readFileSync('scripts/docker/herstel.sh','utf8');
 assert.ok(script.indexOf('/bin/sh /usr/local/bin/rtg-eap-herstelblokkade')<script.indexOf('then hernoem_db "$oude_db" "$PGDATABASE"'));
 assert.match(script,/\.rtg-herstel-\*\|\.eap-\*/);
 assert.match(script,/if blijft_staan "\$naam"; then continue; fi/);
 assert.match(fs.readFileSync('Dockerfile','utf8'),/COPY scripts\/docker\/eap-herstelblokkade.sh/);
});

test('offline sealing preserves actual success and blocks restored proposals after accidental marker removal',t=>{
 const h=fixture(t),done=h.run('prepare');
 const success=h.run('confirm',done),pending=h.run('prepare');h.block();
 const before=h.inspected();assert.equal(before.operations.length,2);
 assert.equal(before.releaseAllowed,false);assert.equal(JSON.stringify(before).includes('member:one'),false);
 assert.equal(JSON.stringify(before).includes('value'),false);
 const seal=h.review('seal',before.fingerprint,'operator:test');assert.equal(seal.status,0,seal.stderr);
 const after=h.inspected();assert.ok(after.operations.every(r=>r.held&&r.sealed));
 assert.ok(fs.existsSync(path.join(h.dir,'.eap-restore-block')),'sealing never releases quarantine');
 const saved=h.run('status',done);assert.deepEqual(saved.evidence,success.evidence);
 assert.deepEqual(saved.result,success.result);assert.deepEqual(saved.history,success.history);
 assert.equal(saved.approvedAt,success.approvedAt);assert.equal(saved.state,'succeeded');
 assert.equal(h.review('seal',before.fingerprint,'operator:test').status,1,'stale review refused');
 const second=h.review('seal',after.fingerprint,'operator:other');assert.equal(second.status,0,second.stderr);
 assert.deepEqual(h.run('status',done).restoreReview,saved.restoreReview,'original seal attribution retained');
 // Test-only accidental removal, NOT an operational release procedure.
 fs.rmSync(path.join(h.dir,'.eap-restore-block'),{recursive:true});
 assert.equal(h.run('confirm',pending).status,409);assert.equal(h.run('effects'),1);
 assert.equal(h.run('status',pending).state,'prepared','no invented cancellation or consent');
});
test('sealing is bound to the exact current journal and the current restoration',t=>{
 const h=fixture(t),p=h.run('prepare');h.block();const old=h.inspected();
 h.run('revoke',p);assert.equal(h.review('seal',old.fingerprint,'operator:test').status,1);
 assert.equal(h.run('status',p).restoreReview,undefined,'stale seal writes nothing');
 const current=h.inspected();
 fs.writeFileSync(path.join(h.dir,'.eap-restore-block','restore-id'),'different-restore');
 assert.equal(h.review('seal',current.fingerprint,'operator:test').status,1);
 assert.equal(h.run('status',p).restoreReview,undefined);
});
test('a held executing claim can reconcile a real receipt but cannot execute again',t=>{
 const h=fixture(t),p=h.run('prepare');
 assert.equal(h.raw('crash-after-domain-commit',p).signal,'SIGKILL');h.block();
 const plan=h.inspected();assert.equal(h.review('seal',plan.fingerprint,'operator:test').status,0);
 const recovered=h.run('reconcile',p);assert.equal(recovered.state,'succeeded');
 assert.equal(recovered.executionHold.reason,'restored-snapshot');assert.equal(h.run('effects'),1);
 fs.rmSync(path.join(h.dir,'.eap-restore-block'),{recursive:true});
 assert.equal(h.run('direct-effect',p).status,403);assert.equal(h.run('effects'),1);
});
test('invalid envelopes and symlinked restore identities fail closed without release',t=>{
 const h=fixture(t);h.run('prepare');h.block();
 const identity=path.join(h.dir,'.eap-restore-block','restore-id');
 const target=path.join(h.dir,'identity');fs.renameSync(identity,target);fs.symlinkSync(target,identity);
 assert.equal(h.review('inspect').status,1);fs.unlinkSync(identity);fs.renameSync(target,identity);
 const plan=h.inspected(),file=path.join(h.dir,'db.json'),db=JSON.parse(fs.readFileSync(file));
 // Actual stored JSON envelope, not a mock store.
 const records=db.edgeExecutions||db.data?.edgeExecutions;
 assert.ok(records);Object.values(records)[0].binding='invalid';fs.writeFileSync(file,JSON.stringify(db));
 assert.equal(h.review('seal',plan.fingerprint,'operator:test').status,1);
 assert.ok(fs.existsSync(path.join(h.dir,'.eap-restore-block')));
});

test('restore beginning during preparation prevents persisting a new proposal',t=>{
 const h=fixture(t),out=h.raw('prepare-restore-during-check');
 assert.equal(out.status,1);assert.match(out.stderr,/EAP-uitvoering staat geblokkeerd/);
 const file=path.join(h.dir,'db.json');
 if(fs.existsSync(file))assert.equal(Object.keys(JSON.parse(fs.readFileSync(file)).edgeExecutions||{}).length,0);
});
for(const when of ['before','after'])test(`SIGKILL ${when} seal commit leaves quarantine and atomic durable holds`,t=>{
 const h=fixture(t),a=h.run('prepare'),b=h.run('prepare');h.block();const plan=h.inspected();
 assert.equal(h.raw('seal-crash-'+when,{fingerprint:plan.fingerprint}).signal,'SIGKILL');
 assert.ok(fs.existsSync(path.join(h.dir,'.eap-restore-block')));
 for(const p of [a,b]){
  assert.equal(!!h.run('status',p).executionHold,when==='after');
  assert.equal(h.run('confirm',p).status,503);
 }
 assert.equal(h.run('effects'),0);
});

test('real restore archives cannot replace current recovery authority',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-eap-archive-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const source=path.join(dir,'source'),stage=path.join(dir,'stage'),archive=path.join(dir,'backup.tar.gz');
 fs.mkdirSync(source);fs.mkdirSync(stage);fs.writeFileSync(path.join(source,'.complete'),'complete');
 const shell=(cmd,args)=>{const r=spawnSync(cmd,args,{encoding:'utf8'});assert.equal(r.status,0,r.stderr);};
 const verify=()=>spawnSync('/bin/sh',['scripts/docker/eap-herstelarchief.sh',stage],{encoding:'utf8'});
 for(const name of [null,'.eap-restore-block','.eap-witness-required','.eap-restore-completed-old','.eap-future-boundary']){
  if(name)fs.writeFileSync(path.join(source,name),'older-authority');
  shell('tar',['-czf',archive,'-C',source,'.']);
  shell('tar',['-xzf',archive,'-C',stage]);
  const r=verify();assert.equal(r.status,name?65:0,r.stderr);
  if(name){assert.match(r.stderr,/EAP-herstelbevoegdheden/);fs.unlinkSync(path.join(source,name));fs.unlinkSync(path.join(stage,name));}
 }
 fs.mkdirSync(path.join(stage,'.eap-restore-block'));assert.equal(verify().status,65);
 fs.rmSync(path.join(stage,'.eap-restore-block'),{recursive:true});
 fs.symlinkSync('missing',path.join(stage,'.eap-witness-required'));assert.equal(verify().status,65);
});
test('archive authority validation precedes database replacement and is shipped in recovery image',()=>{
 const s=fs.readFileSync('scripts/docker/herstel.sh','utf8');
 const gate=s.indexOf('/bin/sh /usr/local/bin/rtg-eap-herstelarchief');
 assert.ok(gate>s.indexOf('tar -xzf'));
 assert.ok(gate<s.indexOf('then hernoem_db "$oude_db" "$PGDATABASE"'));
 assert.ok(gate<s.indexOf('hernoem_db "$nieuwe_db" "$PGDATABASE"'));
 assert.match(fs.readFileSync('Dockerfile','utf8'),/COPY scripts\/docker\/eap-herstelarchief.sh/);
});
