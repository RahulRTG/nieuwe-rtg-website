'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,maakBetaaldRtgTestaccount}=require('./helper');
const {startEchteMotor}=require('./lib/echte-motor');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-eap-http-'));
let srv,motor,lid,ander,trip,operation;
const env=()=>({RTG_STORE:'sqlite',RTG_DATA_DIR:dir,SMTP_URL:'',RTG_AI_UIT:'1',RTG_MOTOR_REKEN_URL:motor.url,RTG_EDGE_RUST:'motor'});
async function post(p,body={},token=lid){
  const r=await fetch(srv.base+p,{method:'POST',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
  return {status:r.status,body:await r.json()};
}
const eap=(p,b={},token=lid)=>post('/api/member/doe/eap/'+p,{protocol:1,...b},token);
const prepare=()=>eap('prepare',{action:'/api/reisbureau/boek',input:{tripId:trip,personen:2,notitie:''}});
const confirm=r=>eap('confirm',{id:r.id,binding:r.binding,consent:true});
test.before(async()=>{
  motor=await startEchteMotor();srv=await startServer({env:env()});
  for(const name of ['een','twee']){
    const email='eap-'+name+'@e.test';
    const u=await post('/api/auth/register',{name:'EAP '+name,email,password:'geheim123',phone:name==='een'?'0612340121':'0612340122',geboortedatum:'1980-01-01',tier:'rtg',pasApp:'rtg'},null);
    assert.ok(u.body.token);maakBetaaldRtgTestaccount(dir,email);if(name==='een')lid=u.body.token;else ander=u.body.token;
  }
  trip=(await post('/api/reisbureau')).body.reizen[0].id;
});
test.after(async()=>{if(srv)await stop(srv.child);if(motor)motor.stop();fs.rmSync(dir,{recursive:true,force:true});});
test('EAP requires authenticated identity, known capability, schema and protocol',async()=>{
  assert.ok([401,403].includes((await eap('list',{},null)).status));
  assert.equal((await eap('prepare',{action:'/api/supplier/state',input:{}})).status,404);
  assert.equal((await eap('prepare',{action:'/api/reisbureau/boek',input:{tripId:trip,personen:100}})).status,400);
  assert.equal((await eap('list',{protocol:2})).status,409);
});
test('stored exact proposal survives a hard server restart without executing',async()=>{
  const p=await prepare();assert.equal(p.status,200,JSON.stringify(p));operation=p.body.operation;
  assert.equal(operation.state,'prepared');assert.equal((await post('/api/reisbureau/mijn')).body.aanvragen.length,0);
  await stop(srv.child);srv=await startServer({env:env()});
  assert.equal((await eap('status',{id:operation.id})).body.operation.binding,operation.binding);
  assert.equal((await eap('list')).body.operation[0].id,operation.id);
});
test('another identity, modified input, modified binding and no consent cannot execute',async()=>{
  assert.equal((await eap('confirm',{id:operation.id,binding:operation.binding,consent:true},ander)).status,404);
  assert.equal((await eap('confirm',{id:operation.id,binding:operation.binding,consent:true,input:{personen:19}})).status,400);
  assert.equal((await eap('confirm',{id:operation.id,binding:'modified',consent:true})).status,409);
  assert.equal((await eap('confirm',{id:operation.id,binding:operation.binding,consent:false})).status,400);
  assert.equal((await post('/api/reisbureau/boek',{tripId:trip,personen:2,eap:{id:operation.id,binding:operation.binding}})).status,403);
  const legacy=await post('/api/member/doe',{pad:'/api/reisbureau/boek',body:{...operation.input,eap:{id:operation.id,binding:operation.binding}},alleenVoorbereiden:true});
  assert.equal(legacy.status,428);
  const bypass=await post('/api/member/doe/bevestig',{goedkeuringId:legacy.body.goedkeuring.id,akkoord:true});
  assert.equal(bypass.body.status,403);assert.match(bypass.body.antwoord.error,/interne uitvoeringspoort/);

});
test('two simultaneous browser confirmations produce one durable domain request',async()=>{
  const results=await Promise.all([confirm(operation),confirm(operation)]);
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409],JSON.stringify(results));
  const done=results.find(r=>r.status===200).body.operation;
  assert.equal(done.state,'succeeded',JSON.stringify(done));
  assert.equal(done.version,2);
  assert.equal(done.evidence.effects.dossier.verified,true);
  assert.equal(done.evidence.effects.visum.verified,true);
  assert.equal(done.evidence.durable,true);assert.equal(done.result.aanvraag.status,'aangevraagd');
  assert.equal((await post('/api/reisbureau/mijn')).body.aanvragen.length,1);
  await stop(srv.child);srv=await startServer({env:env()});
  const status=(await eap('status',{id:operation.id})).body.operation;
  assert.equal(status.state,'succeeded');assert.equal(status.result.aanvraag.ref,done.result.aanvraag.ref);
  assert.equal((await confirm(operation)).status,409);
});
test('reconciliation follows the exact owner receipt without repeating a completed action',async()=>{
  const before=(await post('/api/reisbureau/mijn')).body.aanvragen;
  assert.equal((await eap('reconcile',{id:operation.id},ander)).status,404);
  const recovered=await eap('reconcile',{id:operation.id});
  assert.equal(recovered.status,200,JSON.stringify(recovered));
  assert.equal(recovered.body.operation.id,operation.id);
  assert.equal(recovered.body.operation.state,'succeeded');
  assert.equal(recovered.body.operation.evidence.durable,true);
  assert.deepEqual((await post('/api/reisbureau/mijn')).body.aanvragen,before);
});
test('revoked proposal stays revoked after restart; no extra business effect',async()=>{
  const p=(await prepare()).body.operation;
  assert.equal((await eap('revoke',{id:p.id})).body.operation.state,'revoked');
  await stop(srv.child);srv=await startServer({env:env()});
  assert.equal((await confirm(p)).status,409);
  assert.equal((await post('/api/reisbureau/mijn')).body.aanvragen.length,1);
});
test('two independently prepared intentions for the same trip still create one request',async()=>{
  const second=(await post('/api/reisbureau')).body.reizen[1].id;
  const input={tripId:second,personen:2,notitie:''};
  const preparations=await Promise.all([eap('prepare',{action:'/api/reisbureau/boek',input}),eap('prepare',{action:'/api/reisbureau/boek',input})]);
  const replies=await Promise.all(preparations.map(p=>confirm(p.body.operation)));
  assert.equal(replies.filter(r=>r.body.operation && r.body.operation.state==='succeeded').length,1,JSON.stringify(replies));
  assert.equal((await post('/api/reisbureau/mijn')).body.aanvragen.filter(r=>r.tripId===second).length,1);
});
test('Rust failure pauses a fresh execution and cannot release an approval',async()=>{
  const p=(await prepare()).body.operation;motor.stop();motor=null;
  assert.equal((await confirm(p)).status,503);
  assert.equal((await eap('status',{id:p.id})).body.operation.state,'prepared');
});

test('withdrawal after success persists independently of the business receipt',async()=>{
 const before=(await eap('status',{id:operation.id})).body.operation;
 assert.equal((await eap('revoke',{id:operation.id},ander)).status,404);
 const revoked=await eap('revoke',{id:operation.id});assert.equal(revoked.status,200);
 assert.equal(revoked.body.operation.state,'succeeded');
 assert.ok(revoked.body.operation.consentWithdrawal);
 await stop(srv.child);srv=await startServer({env:{RTG_STORE:'sqlite',RTG_DATA_DIR:dir,SMTP_URL:'',RTG_AI_UIT:'1',RTG_MOTOR_REKEN_URL:'',RTG_EDGE_RUST:''}});
 const after=(await eap('status',{id:operation.id})).body.operation;
 assert.deepEqual(after.result,before.result);assert.deepEqual(after.evidence,before.evidence);
 assert.deepEqual(after.consentWithdrawal,revoked.body.operation.consentWithdrawal);
 assert.equal(after.state,'succeeded');
});
