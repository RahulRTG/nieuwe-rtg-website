'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const {create} = require('../public/shared/edge/reis-uitvoering');
const request = {tripId:'trip-1',personen:2,notitie:''};
function fixture(options = {}) {
  const calls = []; let current = [];
  const flow = create(async (path, body) => {
    calls.push({path,body});
    if(path.endsWith('/plan')) return {ok:true,plan:{uitvoerbaar:true},motor:{geldig:true,bron:'rust'}};
    if(path.endsWith('/prepare')) return {operation:{id:'approval',binding:'exact',state:'prepared',action:body.action,input:body.input,expiresAt:Date.now()+60000}};
    if(path.endsWith('/revoke'))return {ok:true};
    if(path.endsWith('/confirm')) {
      current=[{...request,ref:'R-1',status:'aangevraagd'}];
      if(options.lost)throw new Error('Antwoord verloren');
      return {operation:{state:'succeeded',result:{aanvraag:current[0]}}};
    }
    if(path.endsWith('/mijn')) return {aanvragen:options.invisible?[]:current};
    throw new Error(path);
  }, options.sameSession || (()=>true));
  return {flow,calls};
}
test('voorbereiden is modelvrij; exact akkoord gevolgd door bronverificatie', async()=>{
  const {flow,calls}=fixture(); await flow.prepare(request);
  assert.deepEqual(calls.map(c=>c.path),['/api/member/doe/plan','/api/member/doe/eap/prepare']);
  assert.equal(calls[1].body.protocol,1);
  const out=await flow.api('/api/reisbureau/boek',request);
  assert.equal(out.aanvraag.status,'aangevraagd');
  assert.equal(calls.at(-1).path,'/api/reisbureau/mijn');
  await assert.rejects(flow.api('/api/reisbureau/boek',request));
  assert.equal(calls.filter(c=>c.path.endsWith('/confirm')).length,1);
});
test('wijziging of intrekking van context sluit eerder voorstel',async()=>{
  for(const reason of ['changed','revoked']) {
    const {flow,calls}=fixture(); await flow.prepare(request);
    if(reason==='revoked') flow.invalidate();
    await assert.rejects(flow.api('/api/reisbureau/boek',reason==='changed'?{...request,personen:3}:request));
    assert.ok(!calls.some(c=>c.path.endsWith('/confirm')));
  }
});
test('antwoordverlies en ontbrekende nameting mogen niet heruitvoeren',async()=>{
  for(const options of [{lost:true},{invisible:true}]) {
    const {flow,calls}=fixture(options); await flow.prepare(request);
    await assert.rejects(flow.api('/api/reisbureau/boek',request));
    await assert.rejects(flow.api('/api/reisbureau/boek',request));
    assert.equal(calls.filter(c=>c.path.endsWith('/confirm')).length,1);
  }
});
test('andere sessie en achterhaald asynchroon antwoord leveren geen voorstel',async()=>{
  let same=true; const {flow,calls}=fixture({sameSession:()=>same});
  await flow.prepare(request); same=false;
  await assert.rejects(flow.api('/api/reisbureau/boek',request));
  assert.equal(calls.length,2);
  let release;
  const delayed=create(()=>new Promise(r=>{release=r;}),()=>true);
  const pending=delayed.prepare(request); delayed.invalidate();
  release({ok:true,plan:{uitvoerbaar:true},motor:{geldig:true}});
  await assert.rejects(pending,/gewijzigd/);
});

test('hervatten leest serveridentiteit; controle mag geen gelijkende aanvraag als bewijs gebruiken',async()=>{
 let calls=[];
 const flow=create(async(path,body)=>{
  calls.push(path);
  if(path.endsWith('/list'))return {operation:[{id:'pending-id',action:'/api/reisbureau/boek',state:'uncertain',input:request}]};
  if(path.endsWith('/reconcile')){assert.equal(body.id,'pending-id');return {operation:{state:'needs_review'}};}
  if(path.endsWith('/mijn'))return {aanvragen:[{...request,ref:'unrelated'}]};
 },()=>true);
 assert.equal((await flow.resume(request.tripId)).id,'pending-id');
 assert.deepEqual(await flow.api('/api/reisbureau/mijn'),{aanvragen:[]});
 assert.deepEqual(calls,['/api/member/doe/eap/list','/api/member/doe/eap/reconcile']);
});

test('alleen exact bewezen intrekking of verloop mag niet-uitgevoerd melden',async()=>{
 for(const state of ['revoked','expired','uncertain','succeeded','unavailable','wrong-binding','already-approved']) {
  let confirms=0;
  const flow=create(async(path,body)=>{
   if(path.endsWith('/plan'))return {ok:true,plan:{uitvoerbaar:true},motor:{geldig:true}};
   if(path.endsWith('/prepare'))return {operation:{id:'a',binding:'b',state:'prepared',action:body.action,input:body.input,expiresAt:Date.now()+60000}};
   if(path.endsWith('/confirm')){confirms++;throw Object.assign(new Error('internal epoch details'),{status:403});}
   if(path.endsWith('/status')){
    if(state==='unavailable')throw new Error('offline');
    return {operation:{id:'a',binding:state==='wrong-binding'?'other':'b',state:['wrong-binding','already-approved'].includes(state)?'revoked':state,
     approvedAt:state==='already-approved'?1:null,history:[{state:'prepared'}],result:null}};
   }
  },()=>true);
  await flow.prepare(request);
  await assert.rejects(flow.api('/api/reisbureau/boek',request),e=>{
   assert.equal(e.notStarted===true,['revoked','expired'].includes(state));
   assert.doesNotMatch(e.message,/epoch/);return true;
  });
  await assert.rejects(flow.api('/api/reisbureau/boek',request));assert.equal(confirms,1);
 }
});
test('toegangsfout tijdens nameting na succes blijft onzeker',async()=>{
 const flow=create(async(path,body)=>{
  if(path.endsWith('/plan'))return {ok:true,plan:{uitvoerbaar:true},motor:{geldig:true}};
  if(path.endsWith('/prepare'))return {operation:{id:'a',binding:'b',state:'prepared',action:body.action,input:body.input,expiresAt:Date.now()+60000}};
  if(path.endsWith('/confirm'))return {operation:{state:'succeeded',result:{aanvraag:{...request,ref:'R'}}}};
  if(path.endsWith('/status'))return {operation:{id:'a',binding:'b',state:'succeeded'}};
  throw Object.assign(new Error('geen toegang'),{status:403});
 },()=>true);
 await flow.prepare(request);
 await assert.rejects(flow.api('/api/reisbureau/boek',request),e=>e.status===502&&!e.notStarted);
});

test('hetzelfde aanbod hervat uitsluitend de gekozen Reisboek-bron',async()=>{
 const rows=['0123abcd','0123abce',''].map((id,i)=>({id:'werk-'+i,action:'/api/reisbureau/boek',state:'uncertain',input:{...request,...(id?{reisboekId:id}:{})}}));
 for(const source of ['0123abcd','0123abce','']){
  let reconciled;
  const flow=create(async(path,body)=>{
   if(path.endsWith('/list'))return {operation:rows};
   if(path.endsWith('/reconcile')){reconciled=body.id;return {operation:{state:'needs_review'}};}
  },()=>true);
  const expected=rows.find(r=>(r.input.reisboekId||'')===source);
  assert.equal((await flow.resume(request.tripId,source)).id,expected.id);
  await flow.api('/api/reisbureau/mijn');assert.equal(reconciled,expected.id);
 }
});
test('een oud hervatantwoord overschrijft geen nieuw werkstuk',async()=>{
 let release,count=0,reconciled;
 const row=id=>({id,action:'/api/reisbureau/boek',state:'uncertain',input:request});
 const flow=create(async(path,body)=>{
  if(path.endsWith('/list'))return ++count===1?new Promise(r=>{release=r;}):{operation:[row('nieuw')]};
  if(path.endsWith('/reconcile')){reconciled=body.id;return {operation:{state:'needs_review'}};}
 },()=>true);
 const old=flow.resume(request.tripId);flow.invalidate();
 assert.equal((await flow.resume(request.tripId)).id,'nieuw');release({operation:[row('oud')]});
 await assert.rejects(old,/gewijzigd/);
 await flow.api('/api/reisbureau/mijn');assert.equal(reconciled,'nieuw');
});
test('een ontbrekende of misvormde hervatlijst is geen bewijs van nul uitvoeringen',async()=>{
 for(const response of [{},null,{operation:{}},{operation:[null]},{operation:[{id:'a'}]}]){
  const flow=create(async()=>response,()=>true);
  await assert.rejects(flow.resume(request.tripId));
 }
});
