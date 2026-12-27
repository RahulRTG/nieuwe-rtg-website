'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync,spawn}=require('node:child_process');
function fixture(t,store){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-eap-crash-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const env={...process.env,RTG_STORE:store,RTG_DATA_DIR:dir,DATABASE_URL:'',PG_URL:'',REDIS_URL:'',RTG_ENC_KEY:'',RTG_VERRAAD:'',NODE_ENV:'test',RTG_SAVE_MS:'3600000'};
 const args=(mode,p)=>[path.join(__dirname,'lib/edge-eap-worker.js'),mode,JSON.stringify(p||{})];
 const read=r=>{assert.equal(r.status,0,r.stderr+'\n'+r.stdout);return JSON.parse(r.stdout.split('\n').find(l=>l.startsWith('EAP_RESULT:')).slice(11));};
 const raw=(m,p)=>spawnSync(process.execPath,args(m,p),{env,encoding:'utf8',timeout:15000});
 const run=(m,p)=>read(raw(m,p));
 const parallel=(m,p)=>new Promise((resolve,reject)=>{
   const child=spawn(process.execPath,args(m,p),{env});let stdout='',stderr='';
   child.stdout.on('data',d=>stdout+=d);child.stderr.on('data',d=>stderr+=d);
   child.on('error',reject);child.on('close',status=>{try{resolve(read({status,stdout,stderr}));}catch(e){reject(e);}});
 });
 return {raw,run,parallel};
}
for(const store of ['json','sqlite']) {
 test(store+': crash before claim commit cannot create a business effect',t=>{
   const h=fixture(t,store),p=h.run('prepare');
   assert.equal(h.raw('crash-before-claim-commit',p).signal,'SIGKILL');
   assert.equal(h.run('effects'),0);assert.equal(h.run('status',p).state,'prepared');
 });
 test(store+': crash before domain commit preserves claim and requires review',t=>{
   const h=fixture(t,store),p=h.run('prepare');
   assert.equal(h.raw('crash-before-domain-commit',p).signal,'SIGKILL');
   assert.equal(h.run('effects'),0);assert.equal(h.run('status',p).state,'executing');
   assert.equal(h.run('reconcile',p).state,'needs_review');assert.equal(h.run('confirm',p).status,409);
 });
 test(store+': crash after domain commit recovers evidence without a second execution',t=>{
   const h=fixture(t,store),p=h.run('prepare');
   assert.equal(h.raw('crash-after-domain-commit',p).signal,'SIGKILL');
   assert.equal(h.run('effects'),1);assert.equal(h.run('status',p).state,'executing');
   assert.equal(h.run('reconcile',p).state,'succeeded');assert.equal(h.run('confirm',p).status,409);
   assert.equal(h.run('effects'),1);
 });
}
test('sqlite: two independent workers contend for one durable claim',async t=>{
 const h=fixture(t,'sqlite'),p=h.run('prepare');
 const results=await Promise.all([h.parallel('confirm',p),h.parallel('confirm',p)]);
 assert.equal(results.filter(r=>r.state==='succeeded').length,1,JSON.stringify(results));
 assert.equal(results.filter(r=>r.status===409).length,1);assert.equal(h.run('effects'),1);
});
