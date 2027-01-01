/* Real PostgreSQL travel/agenda + the actual SQLite account owner. Separate
   processes and SIGKILL; no claim of PostgreSQL-only identity storage or HTTP. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFile}=require('node:child_process');
const url=process.env.DATABASE_URL||process.env.PG_URL;
const skip=require('./infra').vereist('pg',!!url,'EAP-reisketenproeven vereisen PostgreSQL');
async function fixture(t){
 const iso=await require('./lib/living-world-pg-database')(url);
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-eap-travel-pg-'));
 t.after(async()=>{try{await iso.close();}finally{fs.rmSync(dir,{recursive:true,force:true});}});
 const env={...process.env,RTG_STORE:'postgres',RTG_DATA_DIR:dir,DATABASE_URL:iso.url,PG_URL:'',REDIS_URL:'',RTG_ENC_KEY:'',RTG_VERRAAD:'',RTG_REGISTRATIE_DICHT:'0',NODE_ENV:'test'};
 const raw=(mode,p)=>new Promise(resolve=>execFile(process.execPath,[path.join(__dirname,'lib/edge-eap-travel-worker.js'),mode,JSON.stringify(p||{})],
  {env,timeout:20000,maxBuffer:2e6},(error,stdout,stderr)=>resolve({error,stdout,stderr})));
 const run=async(mode,p)=>{const r=await raw(mode,p);assert.equal(r.error,null,r.stderr+'\n'+r.stdout);return JSON.parse(r.stdout.split('\n').find(l=>l.startsWith('EAP_RESULT:')).slice(11));};
 return {raw,run};
}
for(const [crash,remove,counts,state] of [
 ['crash-before-dossier',null,{requests:1,dossier:0,agenda:1},'needs_review'],
 ['crash-after-dossier',null,{requests:1,dossier:1,agenda:1},'succeeded'],
 ['crash-after-complete','remove-dossier',{requests:1,dossier:0,agenda:1},'needs_review'],
 ['crash-after-complete','remove-agenda',{requests:1,dossier:1,agenda:0},'needs_review']]){
 test(`PostgreSQL travel: ${crash}, ${remove||'readback'}`,{skip,timeout:90000},async t=>{
  const h=await fixture(t),p=await h.run('prepare');
  const killed=await h.raw(crash,p);assert.equal(killed.error?.signal,'SIGKILL',killed.stderr+'\n'+killed.stdout);
  if(remove)await h.run(remove,p);
  assert.deepEqual(await h.run('effects',p),counts);
  const r=await h.run('reconcile',p);assert.equal(r.state,state,JSON.stringify(r));
  if(state==='succeeded'){
   assert.equal(r.evidence.effects.dossier.verified,true);
   assert.equal(r.evidence.effects.visum.vereist,true);
  }
  assert.equal((await h.run('confirm',p)).status,409);
  assert.deepEqual(await h.run('effects',p),counts);
 });
}
