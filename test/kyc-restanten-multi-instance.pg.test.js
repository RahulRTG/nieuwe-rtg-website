/* Een gedeeld bestand mag niet verdwijnen terwijl een andere server de
   verwijzing nog kan bevestigen. Beide commitvolgorden tegen echte PostgreSQL. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const {fork}=require('node:child_process');
const {verplicht}=require('./infra');
const URL=process.env.DATABASE_URL||process.env.PG_URL;
verplicht('pg',!!URL,'echte PostgreSQL vereist voor twee onafhankelijke accountcaches');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-kyc-twee-'));
const uploads=path.join(tmp,'uploads');fs.mkdirSync(uploads);
const sleutels={RTG_SECRET_KEY:crypto.randomBytes(32).toString('hex'),RTG_VAULT_KEY:crypto.randomBytes(32).toString('hex'),RTG_ENC_KEY:crypto.randomBytes(32).toString('hex')};
const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M8AAAMCAoHf3ZQAAAAASUVORK5CYII=';
async function instantie(naam){
 const child=fork(path.join(__dirname,'fixtures/kyc-gedeelde-opslag.cjs'),[],{
  env:{...process.env,...sleutels,DATABASE_URL:URL,PG_URL:'',NODE_ENV:'test',RTG_MAGNAAT_TEST:'1',RTG_AI_UIT:'1',RTG_EXTERNE_AI_UIT:'1',
   RTG_DATA_DIR:path.join(tmp,naam),KYC_PROEF_UPLOADS:uploads},stdio:['ignore','ignore','pipe','ipc']});
 let nummer=0,log='';const vragen=new Map(),events=[];let luister=[];
 child.stderr.on('data',d=>{log=(log+d).slice(-20000);});
 child.on('message',m=>{
  if(m.antwoord){const v=vragen.get(m.antwoord);if(v){vragen.delete(m.antwoord);clearTimeout(v.timer);m.fout?v.nee(new Error(m.fout)):v.ja(m.uit);}}
  else{events.push(m);for(const f of [...luister])f();}
 });
function gebeurtenis(naam){ return new Promise((ja,nee)=>{
  const timer=setTimeout(()=>{luister=luister.filter(f=>f!==lees);nee(new Error('Geen '+naam+'; '+log));},25000);
  const lees=()=>{const i=events.findIndex(e=>e.gebeurtenis===naam);if(i<0)return;clearTimeout(timer);luister=luister.filter(f=>f!==lees);ja(events.splice(i,1)[0]);};
  luister.push(lees);lees();
}); }
 const vraag=(wat,data={})=>new Promise((ja,nee)=>{
  const id=++nummer,timer=setTimeout(()=>{vragen.delete(id);nee(new Error(wat+' timeout; '+log));},30000);
  vragen.set(id,{ja,nee,timer});child.send({vraag:id,wat,...data});
 });
 const stop=async()=>{
  for(const v of vragen.values()){clearTimeout(v.timer);v.nee(new Error('Proef gestopt'));}vragen.clear();
  if(child.exitCode!==null||child.signalCode)return;
  await new Promise(r=>{child.once('exit',r);child.kill('SIGKILL');});
 };
 try{const ready=await gebeurtenis('gereed');return {child,stop,vraag,gebeurtenis,basis:ready.basis};}
 catch(e){await stop();throw e;}
}
async function post(a,p,body){
 const r=await fetch(a.basis+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(30000)});
 return {status:r.status,body:await r.json()};
}
async function klaar(a,id){
 const einde=Date.now()+5000;let r;
 do {
  r=await a.vraag('lees',{id});
  if(!r.md?.verificatieWiswerk)return r;
  await new Promise(r=>setImmediate(r));
 } while(Date.now()<einde);
 assert.fail('Wisopdracht niet bevestigd');
}
const bestanden=id=>fs.readdirSync(uploads).filter(n=>n.startsWith(id+'-')).sort();
test('weesopruimer en upload op twee echte servers: slechts één oude accountbasis kan winnen',{timeout:120000},async t=>{
 let a,b;
 try{
  a=await instantie('a');b=await instantie('b');
  await t.test('opruimer wint na bestandaanmaak: vertraagde upload krijgt 409, daarna slaagt retry',async()=>{
   const seed=await post(a,'/fixture/account',{email:'opruimer-wint@voorbeeld.test'});assert.equal(seed.status,200);
   const d=seed.body,voor=await a.vraag('lees',{id:d.id});await b.vraag('synchroniseer');
   const vrij=path.join(tmp,'upload-vrij');await a.vraag('pauzeUpload',{vrij});
   const upload=post(a,'/api/verify/upload',{id:d.id,image}).catch(e=>({status:0,error:e.message}));
   const geschreven=await a.gebeurtenis('uploadGeschreven');assert.ok(fs.existsSync(path.join(uploads,geschreven.naam)));
   try{
    assert.equal(await b.vraag('herstel'),1);
    assert.equal(fs.existsSync(path.join(uploads,geschreven.naam)),false);
    const na=await b.vraag('lees',{id:d.id});assert.deepEqual(na.md,voor.md);
    assert.notEqual(na.user.member_state,voor.user.member_state,'afmelding geeft de oude basis niet terug');
    assert.deepEqual(bestanden(d.id),[d.scan,d.selfie].sort());
   }finally{fs.writeFileSync(vrij,'verder');}
   assert.equal((await upload).status,409,'de nieuwe verwijzing mag niet naar verwijderde bytes wijzen');
   await a.vraag('synchroniseer');assert.equal((await a.vraag('lees',{id:d.id})).user.id_doc,d.scan);
   assert.equal((await post(a,'/api/verify/upload',{id:d.id,image})).status,200);
   const retry=await klaar(a,d.id);assert.notEqual(retry.user.id_doc,d.scan);
   assert.deepEqual(bestanden(d.id),[retry.user.id_doc,d.selfie].sort());
   assert.ok(fs.existsSync(path.join(uploads,retry.user.id_doc)));
  });
  await t.test('upload wint na opname: verouderde opruimer kan nieuw bewijs niet wissen of overschrijven',async()=>{
   const seed=await post(b,'/fixture/account',{email:'upload-wint@voorbeeld.test'});assert.equal(seed.status,200);
   const d=seed.body,rest=d.id+'-250.png';fs.writeFileSync(path.join(uploads,rest),'achtergebleven bytes');
   await a.vraag('synchroniseer');const vrij=path.join(tmp,'plan-vrij');await a.vraag('pauzePlan',{vrij,id:d.id});
   const herstel=a.vraag('herstel').catch(e=>({error:e.message}));assert.equal((await a.gebeurtenis('planGelezen')).id,d.id);
   let na;
   try{
    assert.equal((await post(b,'/api/verify/upload',{id:d.id,image})).status,200);na=await klaar(b,d.id);
    assert.notEqual(na.user.id_doc,d.scan);assert.deepEqual(bestanden(d.id),[na.user.id_doc,d.selfie].sort());
   }finally{fs.writeFileSync(vrij,'verder');}
   assert.equal(await herstel,0,'oude snapshot wordt door de gedeelde commit geweigerd');
   await a.vraag('synchroniseer');const herlezen=await a.vraag('lees',{id:d.id});
   assert.equal(herlezen.user.id_doc,na.user.id_doc);assert.deepEqual(herlezen.md,na.md);
   assert.deepEqual(bestanden(d.id),[na.user.id_doc,d.selfie].sort());
   assert.equal(await a.vraag('herstel'),0);
  });
 }finally{if(a)await a.stop();if(b)await b.stop();fs.rmSync(tmp,{recursive:true,force:true});}
});
