/* Echte SIGKILL tussen bytes en verwijzing. Gewone serverstart, geen retry. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {fork}=require('node:child_process');
const {startServer,stopHard,bewaakKind}=require('./helper');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-uploadcrash-'));
Object.assign(process.env,{RTG_DATA_DIR:tmp,NODE_ENV:'test',RTG_MAGNAAT_TEST:'1',RTG_AI_UIT:'1',RTG_EXTERNE_AI_UIT:'1'});
delete process.env.DATABASE_URL;delete process.env.PG_URL;
test('een afgebroken upload wordt bij gewone serverstart opgeruimd zonder huidig bewijs aan te raken',{timeout:30000},async()=>{
 let kind,srv,S;
 try{
  kind=fork(path.join(__dirname,'fixtures/kyc-upload-crash.cjs'),[],{stdio:['ignore','ignore','pipe','ipc']});bewaakKind(kind);
  let trigger,gegevens,rest;
  await new Promise((ja,nee)=>{
   const timer=setTimeout(()=>nee(new Error('Geen echt crashpunt bereikt')),10000);
   kind.on('error',nee);
   kind.on('message',m=>{
    if(m.gebeurtenis==='gereed'){
     gegevens=m;
     trigger=fetch(m.basis+'/api/verify/upload',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({image:'data:image/png;base64,aGVsbG8='}),signal:AbortSignal.timeout(15000)}).then(r=>r.status,()=>null);
    }else if(m.gebeurtenis==='uploadGeschreven'){
     rest=m.naam;assert.ok(fs.existsSync(path.join(tmp,'uploads',rest)));kind.kill('SIGKILL');
    }
   });
   kind.on('exit',(code,signal)=>{clearTimeout(timer);try{assert.equal(signal,'SIGKILL');assert.ok(rest);ja();}catch(e){nee(e);}});
  });
  assert.equal(await trigger,null,'de upload ontving geen geslaagde response');
  const accounts=require('../server/accounts');accounts.init();S=require('../server/accounts/state');
  const {id,scan,selfie,ander,md}=gegevens,map=path.join(tmp,'uploads');
  assert.equal(accounts.getUserById(id).id_doc,scan);assert.deepEqual(accounts.getMemberState(id),md);
  assert.ok(fs.existsSync(path.join(map,rest)),'de echte crash liet de nieuwe bytes achter');
  srv=await startServer({env:{RTG_DATA_DIR:tmp,RTG_STORE:'json',SMTP_URL:''}});
  const einde=Date.now()+5000;
  while((fs.existsSync(path.join(map,rest))||accounts.getMemberState(id)?.verificatieWiswerk)&&Date.now()<einde) {
   await new Promise(r=>setTimeout(r,20));
  }
  assert.equal(fs.existsSync(path.join(map,rest)),false,'opstarten alleen ruimt de afgebroken upload op');
  assert.equal(accounts.getUserById(id).id_doc,scan);assert.equal(accounts.getUserById(id).verified,'pending');
  assert.deepEqual(accounts.getMemberState(id),md);
  for(const n of [scan,selfie,ander])assert.equal(fs.readFileSync(path.join(map,n),'utf8'),'bestaand bewijs '+n);
 }finally{if(srv)await stopHard(srv.child);if(kind&&kind.exitCode===null&&!kind.signalCode)await stopHard(kind);if(S)S.db.close();fs.rmSync(tmp,{recursive:true,force:true});}
});
