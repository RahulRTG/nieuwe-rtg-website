/* Real PostgreSQL commit boundaries and separate processes. No mocked DB,
   no production database, no claim of end-to-end PostgreSQL travel recovery. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {fork,spawnSync}=require('node:child_process'),path=require('node:path');
const fs=require('node:fs'),os=require('node:os');
const url=process.env.DATABASE_URL||process.env.PG_URL;
const skip=require('./infra').vereist('pg',!!url,'EAP commit- en workerproeven vereisen PostgreSQL');
const make=require('./lib/edge-eap-pg-worker');
async function stand(t,stepTimeoutMs=15000){
 const iso=await require('./lib/living-world-pg-database')(url),engines=[],children=[];
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-eap-pg-control-'));
 t.after(async()=>{
  for(const c of children)if(c.exitCode===null&&c.signalCode===null)await new Promise(r=>{c.once('exit',r);c.kill('SIGKILL');});
  await Promise.allSettled(engines.map(h=>h.pg.sluit()));await iso.close();fs.rmSync(directory,{recursive:true,force:true});
 });
 const fresh=async()=>{const h=await make(iso.url,{},stepTimeoutMs);engines.push(h);return h;};
 const h=await fresh(),operation=await h.prepare();
 async function worker(){
  const c=fork(path.join(__dirname,'lib/edge-eap-pg-worker.js'),[],{env:{...process.env,DATABASE_URL:iso.url,RTG_ENC_KEY:'',RTG_DATA_DIR:directory},silent:true});children.push(c);
  let errors='';c.stderr.on('data',d=>errors+=d);
  await new Promise((resolve,reject)=>{c.once('error',reject);c.once('exit',code=>reject(Error('Early exit '+code+': '+errors)));c.once('message',m=>m.ready?resolve():reject(Error(JSON.stringify(m))));});
  return c;
 }
 const run=(c,fault)=>new Promise((resolve,reject)=>{
  c.once('error',reject);
  c.once('message',m=>m.error?reject(Error(m.error)):resolve(m.result));
  c.once('exit',(code,signal)=>signal==='SIGKILL'?resolve({signal}):code?reject(Error('Worker exit '+code)):null);
  c.send({mode:'confirm',operation,fault});
 });
 return {h,fresh,operation,worker,run,directory};
}
for(const [phase,at,effects,state] of [
 ['claim','before',0,'prepared'],['claim','after',0,'needs_review'],
 ['effect','before',0,'needs_review'],['effect','after',1,'succeeded']]){
 test(`PostgreSQL: SIGKILL ${at} ${phase} commit`,{skip,timeout:30000},async t=>{
  const s=await stand(t),c=await s.worker();
  assert.deepEqual(await s.run(c,{phase,at}),{signal:'SIGKILL'});
  const h=await s.fresh();assert.equal(await h.run('effects'),effects);
  assert.equal((await h.run('reconcile',s.operation)).state,state);
  if(state!=='prepared')assert.equal((await h.run('confirm',s.operation)).status,409);
  assert.equal(await h.run('effects'),effects);
 });
}
test('PostgreSQL: simultaneous workers dispatch only one business effect',{skip,timeout:30000},async t=>{
 const s=await stand(t),a=await s.worker(),b=await s.worker();
 const lock=await s.h.pg.pool.connect();let results;
 try {
  await lock.query('BEGIN');
  await lock.query('SELECT pg_advisory_xact_lock(hashtext($1)::bigint)',['edgeExecutions']);
  const pending=Promise.all([s.run(a),s.run(b)]);
  const deadline=Date.now()+5000;let waiting=0;
  while(Date.now()<deadline){
   const observed=await s.h.pg.pool.query("SELECT count(*) AS n FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' AND query LIKE 'SELECT pg_advisory_xact_lock%'");
   waiting=Number(observed.rows[0].n);if(waiting>=2)break;
   await new Promise(resolve=>setTimeout(resolve,10));
  }
  assert.equal(waiting,2,'both independent workers must actually wait on the EAP collection lock');
  await lock.query('COMMIT');results=await pending;
 } finally {await lock.query('ROLLBACK').catch(()=>{});lock.release();}
 assert.equal(results.filter(r=>r.state==='succeeded').length,1,JSON.stringify(results));
 assert.equal(results.filter(r=>r.status===409).length,1,JSON.stringify(results));
 const h=await s.fresh();assert.equal(await h.run('effects'),1);
 assert.equal((await h.run('status',s.operation)).state,'succeeded');
});
test('PostgreSQL: a stale worker observes revocation committed by another worker',{skip,timeout:30000},async t=>{
 const s=await stand(t),c=await s.worker();
 await s.h.e.revoke(s.h.actor,s.operation.id);
 assert.equal((await s.run(c)).status,409);
 const h=await s.fresh();assert.equal(await h.run('effects'),0);
 assert.equal((await h.run('status',s.operation)).state,'revoked');
});

test('PostgreSQL: a blocked effect times out without releasing its claim, then reconciles',{skip,timeout:30000},async t=>{
 const s=await stand(t,500),lock=await s.h.pg.pool.connect();
 try {
  await lock.query('BEGIN');
  await lock.query('SELECT pg_advisory_xact_lock(hashtext($1)::bigint)',['eapPgEffects']);
  const out=await s.h.run('confirm',s.operation);
  assert.equal(out.state,'uncertain');
  assert.equal((await s.h.run('status',s.operation)).state,'uncertain');
  await lock.query('COMMIT');
  assert.equal(await s.h.run('effects'),1);
  assert.equal((await s.h.run('reconcile',s.operation)).state,'succeeded');
  assert.equal((await s.h.run('confirm',s.operation)).status,409);
 } finally {await lock.query('ROLLBACK').catch(()=>{});lock.release();}
});


test('PostgreSQL: a recorded authority denial blocks a waiting domain mutation',{skip,timeout:30000},async t=>{
 const s=await stand(t,500),lock=await s.h.pg.pool.connect();
 try {
  await lock.query('BEGIN');
  await lock.query('SELECT pg_advisory_xact_lock(hashtext($1)::bigint)',['eapPgEffects']);
  assert.equal((await s.h.run('confirm',s.operation)).state,'uncertain');
  await s.h.tx({edgeExecutions:'kaart'},v=>{
   v.edgeExecutions[s.operation.id].authorization={decision:'denied',checkedAt:Date.now()};
  },{duurzaam:true});
  await lock.query('COMMIT');
  assert.equal(await s.h.run('effects'),0);
  assert.equal((await s.h.run('status',s.operation)).state,'uncertain');
  assert.equal((await s.h.run('confirm',s.operation)).status,409);
  assert.equal(await s.h.run('effects'),0);
 } finally {await lock.query('ROLLBACK').catch(()=>{});lock.release();}
});


for(const cause of ['consent','authority'])test(`PostgreSQL: ${cause} withdrawal cannot be undone by a late grant`,{skip,timeout:30000},async t=>{
 const s=await stand(t,500),lock=await s.h.pg.pool.connect();
 try {
  await lock.query('BEGIN');
  await lock.query('SELECT pg_advisory_xact_lock(hashtext($1)::bigint)',['eapPgEffects']);
  assert.equal((await s.h.run('confirm',s.operation)).state,'uncertain');
  if(cause==='consent')await s.h.e.revoke(s.h.actor,s.operation.id);
  else {
   s.h.rights(false);await assert.rejects(s.h.e.reconcile(s.h.actor,s.operation.id),{status:403});
   s.h.rights(true);
  }
  assert.equal((await s.h.run('confirm',s.operation)).status,409);
  const r=await s.h.run('status',s.operation);
  assert.equal(r.authorization.decision,'allowed');assert.ok(r.executionHold);
  await lock.query('COMMIT');
  assert.equal(await s.h.run('effects'),0);
  const fresh=await s.fresh();assert.deepEqual((await fresh.run('status',s.operation)).executionHold,r.executionHold);
  assert.equal((await fresh.run('reconcile',s.operation)).state,'needs_review');
  assert.equal(await fresh.run('effects'),0);
 } finally {await lock.query('ROLLBACK').catch(()=>{});lock.release();}
});

test('PostgreSQL: restoring an old journal cannot replay a receipt after managed quarantine',{skip,timeout:30000},async t=>{
 const s=await stand(t);
 const old=await s.h.tx({edgeExecutions:'kaart'},v=>JSON.parse(JSON.stringify(v.edgeExecutions[s.operation.id])),{duurzaam:true});
 assert.equal((await s.run(await s.worker())).state,'succeeded');assert.equal(await s.h.run('effects'),1);
 const block=spawnSync('/bin/sh',['scripts/docker/eap-herstelblokkade.sh',s.directory,'pg-journal-restore'],{encoding:'utf8'});
 assert.equal(block.status,0,block.stderr);
 await s.h.tx({edgeExecutions:'kaart'},v=>{v.edgeExecutions[s.operation.id]=old;},{duurzaam:true});
 assert.equal((await s.h.run('status',s.operation)).state,'prepared');
 assert.equal((await s.run(await s.worker())).status,503);
 assert.equal(await s.h.run('effects'),1);
});

test('PostgreSQL: offline recovery seal is durable and never releases quarantine',{skip,timeout:30000},async t=>{
 const s=await stand(t);
 const blocked=spawnSync('/bin/sh',['scripts/docker/eap-herstelblokkade.sh',s.directory,'pg-seal-test'],{encoding:'utf8'});
 assert.equal(blocked.status,0,blocked.stderr);
 // The fixture driver and the operator command use the same isolated real database.
 const url=s.h.pg.pool.options.connectionString;
 const env={...process.env,DATABASE_URL:url,PG_URL:'',RTG_STORE:'postgres',RTG_DATA_DIR:s.directory,RTG_ENC_KEY:'',REDIS_URL:'',NODE_ENV:'test'};
 const cli=(...args)=>spawnSync(process.execPath,['scripts/eap-herstelcontrole.js',...args],{env,encoding:'utf8',timeout:15000});
 const inspected=cli('inspect');assert.equal(inspected.status,0,inspected.stderr);
 const plan=JSON.parse(inspected.stdout.slice(inspected.stdout.indexOf('{')));
 assert.equal(plan.operations.length,1);
 const sealed=cli('seal',plan.fingerprint,'operator:pg-test');assert.equal(sealed.status,0,sealed.stderr);
 const fresh=await s.fresh(),record=await fresh.run('status',s.operation);
 assert.equal(record.executionHold.reason,'restored-snapshot');assert.equal(record.restoreReview.restoreId,'pg-seal-test');
 assert.equal((await fresh.run('confirm',s.operation)).status,409);
 assert.equal(await fresh.run('effects'),0);assert.ok(fs.existsSync(path.join(s.directory,'.eap-restore-block')));
});
