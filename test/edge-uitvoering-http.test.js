'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,maakBetaaldRtgTestaccount}=require('./helper');
const {startEchteMotor}=require('./lib/echte-motor');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-edge-http-'));
let srv,motor,lid,ander,trip;
async function post(p,body={},token=lid){
  const r=await fetch(srv.base+p,{method:'POST',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
  return {status:r.status,body:await r.json()};
}
const plan=()=>({doel:'Eigen reis aanvragen',stappen:[{id:'a',capability:'/api/reisbureau/boek'},{id:'b',capability:'/api/reisbureau/mijn',afhankelijkVan:['a']}]});
async function voorstel(){return post('/api/member/doe',{pad:'/api/reisbureau/boek',body:{tripId:trip,personen:2,notitie:''},alleenVoorbereiden:true});}
test.before(async()=>{
  motor=await startEchteMotor(); srv=await startServer({env:{RTG_DATA_DIR:dir,SMTP_URL:'',RTG_AI_UIT:'1',RTG_MOTOR_REKEN_URL:motor.url,RTG_EDGE_RUST:'motor'}});
  for(const name of ['een','twee']){
    const email='edge-'+name+'@e.test';
    const u=await post('/api/auth/register',{name:'Edge '+name,email,password:'geheim123',phone:name==='een'?'0612340101':'0612340102',geboortedatum:'1980-01-01',tier:'rtg',pasApp:'rtg'},null);
    assert.ok(u.body.token); maakBetaaldRtgTestaccount(dir,email);
    if(name==='een')lid=u.body.token;else ander=u.body.token;
  }
  trip=(await post('/api/reisbureau')).body.reizen[0].id;
});
test.after(async()=>{if(srv)await stop(srv.child);if(motor)motor.stop();fs.rmSync(dir,{recursive:true,force:true});});
test('native plancontrole vereist identiteit, beleid en acyclische stappen',async()=>{
  assert.ok([401,403].includes((await post('/api/member/doe/plan',plan(),null)).status));
  const ok=await post('/api/member/doe/plan',plan());assert.equal(ok.status,200);assert.equal(ok.body.motor.bron,'rust');assert.equal(ok.body.uitgevoerd,false);
  const wrong=plan();wrong.stappen[0].capability='/api/supplier/state';assert.equal((await post('/api/member/doe/plan',wrong)).status,403);
  const cycle=plan();cycle.stappen[0].afhankelijkVan=['b'];assert.equal((await post('/api/member/doe/plan',cycle)).status,409);
  assert.equal((await post('/api/reisbureau/mijn')).body.aanvragen.length,0);
});
test('voorbereidingsmodus voert ook een leesactie niet stil uit',async()=>{
  const r=await post('/api/member/doe',{pad:'/api/reisbureau/mijn',body:{},alleenVoorbereiden:true});
  assert.equal(r.status,409);
});
test('exact akkoord, andere actor geweigerd, ontvangst gelezen, replay geweigerd',async()=>{
  const p=await voorstel();assert.equal(p.status,428);
  const body={goedkeuringId:p.body.goedkeuring.id,akkoord:true,body:{personen:19}};
  const vreemd=await post('/api/member/doe/bevestig',body,ander);
  const onbekend=await post('/api/member/doe/bevestig',{...body,goedkeuringId:'onbekend'},ander);
  assert.equal(vreemd.status,404);
  assert.deepEqual(vreemd,onbekend,'andermans voorstel is niet te onderscheiden van een onbekend voorstel');
  assert.equal((await post('/api/member/doe/bevestig',{...body,akkoord:false})).status,400);
  assert.equal((await post('/api/reisbureau/mijn')).body.aanvragen.length,0);
  const done=await post('/api/member/doe/bevestig',body);assert.equal(done.body.ok,true);
  const all=(await post('/api/reisbureau/mijn')).body.aanvragen;
  assert.equal(all.length,1);assert.equal(all[0].personen,2);assert.equal(all[0].status,'aangevraagd');
  assert.equal((await post('/api/member/doe/bevestig',body)).status,404);
});
test('intrekking verwijdert het exacte open voorstel',async()=>{
  const p=await voorstel();assert.equal(p.status,428);
  const r=await post('/api/member/voorstel/intrek');assert.equal(r.body.ingetrokken.pad,'/api/reisbureau/boek');
  assert.equal((await post('/api/member/doe/bevestig',{goedkeuringId:p.body.goedkeuring.id,akkoord:true})).status,404);
});
test('native uitval pauzeert voorbereiding en veroorzaakt geen extra aanvraag',async()=>{
  motor.stop();motor=null;
  const r=await post('/api/member/doe/plan',plan());assert.equal(r.status,503);assert.equal(r.body.motor.geldig,false);
  assert.equal((await post('/api/reisbureau/mijn')).body.aanvragen.length,1);
});
