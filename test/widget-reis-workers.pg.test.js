/* Reisconcept en aanvraag behouden hun eigen bron. Deze proef meet hun echte
   PostgreSQL-commits, samenloop, SIGKILL en geweigerde writes. Geen HTTP-,
   leveranciers-, betaal-, browser- of apparaatkwalificatie. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const root=path.join(__dirname,'..');
const bron=process.env.DATABASE_URL||process.env.PG_URL;
const skip=require('./infra').vereist('pg',!!bron,'widget-reisketen vereist PostgreSQL en afzonderlijke processen');
test('PostgreSQL: reisconcept, aanvraag, twee processen, SIGKILL en verwijderen',{skip,timeout:120000},async t=>{
 const iso=await require(root+'/test/lib/living-world-pg-database')(bron),dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-widget-pg-'));
 const children=new Set();
 t.after(async()=>{for(const child of children)child.kill('SIGKILL');await Promise.all([...children].map(c=>new Promise(r=>c.once('close',r))));try{await iso.close();}finally{fs.rmSync(dir,{recursive:true,force:true});}});
 const env={...process.env,RTG_STORE:'postgres',RTG_DATA_DIR:dir,DATABASE_URL:iso.url,PG_URL:'',REDIS_URL:'',RTG_ENC_KEY:'',RTG_VERRAAD:'',NODE_ENV:'test'};
 function spawn(mode,p={}){
  const child=cp.fork(path.join(__dirname,'lib/widget-reis-worker.js'),[mode,JSON.stringify(p)],{env,silent:true});children.add(child);let stdout='',stderr='';child.stdout.on('data',b=>stdout+=b);child.stderr.on('data',b=>stderr+=b);
  const ready=new Promise((resolve,reject)=>{child.once('message',m=>{if(m.ready===true)resolve();else reject(Error('ongeldige procesbarriere'));});child.once('error',reject);child.once('exit',()=>reject(Error('worker exited before barrier: '+stderr)));});ready.catch(()=>{});
  const done=new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',(code,signal)=>{children.delete(child);resolve({code,signal,stdout,stderr});});});
  return {child,ready,done};
 }
 function result(r){assert.equal(r.code,0,r.stderr+'\n'+r.stdout);return JSON.parse(r.stdout.split('\n').find(l=>l.startsWith('WIDGET_RESULT:')).slice(14));}
 const run=async(mode,p)=>result(await spawn(mode,p).done);
 const pair=async(mode,p)=>{const a=spawn(mode,{...p,barrier:true}),b=spawn(mode,{...p,barrier:true});await Promise.all([a.ready,b.ready]);a.child.send('go');b.child.send('go');return Promise.all([a.done,b.done]).then(r=>r.map(result));};
 await run('prepare');
 const promoted=await pair('promote',{});assert.deepEqual(promoted.map(r=>r.status),[200,200]);assert.deepEqual(promoted.map(r=>r.herhaald).sort(),[false,true],'precies een nieuw reiswerkstuk');assert.equal(promoted[0].reis.id,promoted[1].reis.id);
 const reisId=promoted[0].reis.id;
 const killed=await spawn('promote',{crash:true}).done;assert.equal(killed.signal,'SIGKILL',killed.stderr);
 let state=await run('read');assert.equal(state.lifestyle.a.reizen.length,1);assert.equal(state.lifestyle.a.reisConceptOntvangsten['RW-123456789A'].reisId,reisId);
 assert.equal((await run('request',{reisId,key:'b'})).status,404);
 const requests=await pair('request',{reisId});assert.equal(requests.filter(r=>r.ok).length,1);assert.equal(requests.filter(r=>r.status===409).length,1);
 state=await run('read');assert.equal(state.requests.length,1);assert.deepEqual(state.requests[0].voorbereiding,{soort:'reisboek',id:reisId});const ref=state.requests[0].ref;
 assert.equal((await run('request',{reisId})).status,409);
 assert.equal((await run('remove',{reisId})).status,200);assert.equal((await run('promote')).status,410);
 state=await run('read');assert.equal(state.lifestyle.a.reizen.length,0);assert.equal(state.requests.length,1);assert.equal(state.requests[0].ref,ref);
 await run('prepare');
 const firstCrash=await spawn('promote',{crash:true}).done;assert.equal(firstCrash.signal,'SIGKILL',firstCrash.stderr);
 state=await run('read');assert.equal(state.lifestyle.a.reizen.length,1);const afterCrashId=state.lifestyle.a.reizen[0].id;
 assert.equal(state.lifestyle.a.reisConceptOntvangsten['RW-123456789A'].reisId,afterCrashId);
 assert.equal((await run('promote')).reis.id,afterCrashId);
 const requestCrash=await spawn('request',{reisId:afterCrashId,crash:true}).done;assert.equal(requestCrash.signal,'SIGKILL',requestCrash.stderr);
 state=await run('read');assert.equal(state.requests.length,1);assert.deepEqual(state.requests[0].voorbereiding,{soort:'reisboek',id:afterCrashId});
 assert.equal((await run('request',{reisId:afterCrashId})).status,409);
 const removeCrash=await spawn('remove',{reisId:afterCrashId,crash:true}).done;assert.equal(removeCrash.signal,'SIGKILL',removeCrash.stderr);
 assert.equal((await run('promote')).status,410);state=await run('read');assert.equal(state.requests.length,1);assert.equal(state.lifestyle.a.reizen.length,0);

 await run('prepare');
 const pool=new (require(root+'/server/pgwire').Pool)({connectionString:iso.url,max:1});
 try {
  await pool.query("CREATE FUNCTION widget_reject() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.key='lifestyle' OR NEW.key='reisAanvragen' THEN RAISE EXCEPTION 'widget proof: rejected write'; END IF; RETURN NEW; END $$");
  await pool.query('CREATE TRIGGER widget_reject BEFORE INSERT OR UPDATE ON kv FOR EACH ROW EXECUTE FUNCTION widget_reject()');
  assert.equal((await run('promote')).status,503);
  state=await run('read');assert.equal((state.lifestyle.a.reizen||[]).length,0);assert.equal(Object.keys(state.lifestyle.a.reisConceptOntvangsten||{}).length,0);
  await pool.query('DROP TRIGGER widget_reject ON kv');
  const restored=await run('promote');assert.equal(restored.status,200);
  await pool.query('CREATE TRIGGER widget_reject BEFORE INSERT OR UPDATE ON kv FOR EACH ROW EXECUTE FUNCTION widget_reject()');
  assert.equal((await run('request',{reisId:restored.reis.id})).status,503);state=await run('read');assert.equal(state.requests.length,0);
  await pool.query('DROP TRIGGER widget_reject ON kv');await pool.query('DROP FUNCTION widget_reject()');
  assert.equal((await run('request',{reisId:restored.reis.id})).ok,true);
 } finally { await pool.end(); }

});
