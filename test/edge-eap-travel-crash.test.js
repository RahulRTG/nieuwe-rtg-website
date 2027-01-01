/* Domain proof: real travel request, account dossier and required agenda task
   survive process death. This does not qualify PostgreSQL or legal visa advice. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
function fixture(t,store){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-eap-travel-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const env={...process.env,RTG_STORE:store,RTG_DATA_DIR:dir,DATABASE_URL:'',PG_URL:'',REDIS_URL:'',RTG_ENC_KEY:'',RTG_VERRAAD:'',RTG_REGISTRATIE_DICHT:'0',NODE_ENV:'test',RTG_SAVE_MS:'3600000'};
 const raw=(m,p)=>spawnSync(process.execPath,[path.join(__dirname,'lib/edge-eap-travel-worker.js'),m,JSON.stringify(p||{})],{env,encoding:'utf8',timeout:15000});
 const run=(m,p)=>{const r=raw(m,p);assert.equal(r.status,0,r.stderr+'\n'+r.stdout);return JSON.parse(r.stdout.split('\n').find(l=>l.startsWith('EAP_RESULT:')).slice(11));};
 return {raw,run,env,dir};
}
for(const store of ['json','sqlite']){
 test(store+': missing dossier after real travel crash requires review, never another request',t=>{
  const h=fixture(t,store),p=h.run('prepare');
  assert.equal(h.raw('crash-before-dossier',p).signal,'SIGKILL');
  assert.deepEqual(h.run('effects',p),{requests:1,dossier:0,agenda:1});
  assert.equal(h.run('reconcile',p).state,'needs_review');
  assert.equal(h.run('confirm',p).status,409);
  assert.deepEqual(h.run('effects',p),{requests:1,dossier:0,agenda:1});
 });
 test(store+': completed effects recover even when the completion marker was never written',t=>{
  const h=fixture(t,store),p=h.run('prepare');
  assert.equal(h.raw('crash-after-dossier',p).signal,'SIGKILL');
  const done=h.run('reconcile',p);assert.equal(done.state,'succeeded',JSON.stringify(done));
  assert.equal(done.evidence.effects.dossier.verified,true);
  assert.equal(done.evidence.effects.visum.vereist,true);
  assert.deepEqual(h.run('effects',p),{requests:1,dossier:1,agenda:1});
  assert.equal(h.run('confirm',p).status,409);
 });
 test(store+': returned marker cannot hide a missing dossier',t=>{
  const h=fixture(t,store),p=h.run('prepare');
  assert.equal(h.raw('crash-after-complete',p).signal,'SIGKILL');
  h.run('remove-dossier',p);
  assert.equal(h.run('reconcile',p).state,'needs_review');
  assert.deepEqual(h.run('effects',p),{requests:1,dossier:0,agenda:1});
 });
 test(store+': returned marker cannot hide a missing required visa task',t=>{
  const h=fixture(t,store),p=h.run('prepare');
  assert.equal(h.raw('crash-after-complete',p).signal,'SIGKILL');
  h.run('remove-agenda',p);
  assert.equal(h.run('reconcile',p).state,'needs_review');
  assert.deepEqual(h.run('effects',p),{requests:1,dossier:1,agenda:0});
 });

}

for(const store of ['json','sqlite']){
 test(store+': legacy travel route cannot bypass a required independent witness',t=>{
  const h=fixture(t,store),p=h.run('prepare');
  h.env.RTG_EAP_WITNESS_CLIENT_FILE='/configured-by-operator';
  assert.equal(h.run('legacy',p).status,403);assert.equal(h.run('effects',p).requests,0);
  delete h.env.RTG_EAP_WITNESS_CLIENT_FILE;
  assert.ok(h.run('legacy',p).aanvraag);assert.equal(h.run('effects',p).requests,1);
 });
 test(store+': legacy travel route is also closed by managed restore quarantine',t=>{
  const h=fixture(t,store),p=h.run('prepare');fs.mkdirSync(path.join(h.dir,'.eap-restore-block'));
  assert.equal(h.run('legacy',p).status,503);assert.equal(h.run('effects',p).requests,0);
 });
}
