/* Document transport confirms source changes, not intermediate upload work. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
function fixture(){
  let token='eerste',reply;const signals=[],requests=[];
  const document=new EventTarget();document.addEventListener('rtg-widget-changed',e=>signals.push(e.detail));
  const window={RTGDailyCopy:{value:k=>k},RTGOperation:require('../public/shared/rtg-operation'),crypto:require('node:crypto').webcrypto};
  window.fetch=(url,options)=>{requests.push({url,options});return new Promise(r=>reply=r);};
  const context={window,document,localStorage:{getItem:()=>token},CustomEvent};
  vm.runInNewContext(fs.readFileSync(require.resolve('../public/shared/document-capability'),'utf8'),context);
  const path='public/apps/bestanden/app/00-transport.js';
  const source=fs.readFileSync(path,'utf8');
  vm.runInNewContext(source+'\nvar stand=null;window.api=api;window.setStand=function(s){stand=s;};})();',context);
  return {api:window.api,setStand:window.setStand,signals,requests,session:t=>token=t,
    respond:(status,body)=>reply({status,ok:status===200,json:async()=>body})};
}
const id='b0123456789ab';
test('documentmutaties bevestigen met het eigen domeincontract, zonder inhoud te publiceren',async()=>{
  const cases=[['upload',{id}],['upklaar',{id,versies:2}],['map',{id}],['map',{ok:true}],['deel',{gedeeldMet:['Privé']}],
    ...['wijzig','versieterug','actie','weg','herstel','wis','leeg'].map(p=>[p,{ok:true}])];
  for(const [route,body] of cases){const f=fixture(),pending=f.api(route,{dataUrl:'Privé inhoud'});assert.deepEqual(f.signals,[]);
    f.respond(200,body);await pending;assert.deepEqual(JSON.parse(JSON.stringify(f.signals)),[{id:'bestanden'}],route);assert.equal(f.requests.length,1);}
});
test('capability-omleiding voor prullenbak en herstel geeft precies één signaal',async()=>{
  for(const action of ['weg','herstel']){const f=fixture();f.setStand({items:[{id,documentVersion:'v1'}]});
    const pending=f.api(action,{id});assert.match(f.requests[0].url,/\/actie$/);
    f.respond(200,{ok:true,resource:{version:'v2',state:action==='weg'?'trashed':'active'}});await pending;
    assert.deepEqual(JSON.parse(JSON.stringify(f.signals)),[{id:'bestanden'}]);assert.equal(f.requests.length,1);}
});
test('losse stukken, lezen, onbekende routes en onbevestigde antwoorden blijven stil',async()=>{
  for(const route of ['upstart','updeel','mijn','haal','versies','onbekend']){const f=fixture(),pending=f.api(route,{});
    f.respond(200,{ok:true,id,gedeeldMet:[]});await pending;assert.deepEqual(f.signals,[],route);}
  for(const [route,status,body] of [['upload',200,{}],['upload',200,{id:'verkeerd'}],['upload',200,{ok:true}],['deel',200,{gedeeldMet:'iemand'}],['wijzig',200,{ok:'true'}],['wijzig',409,{ok:true}],['wijzig',503,{ok:true}],['wijzig',200,{ok:true,error:'fout'}]]){
    const f=fixture(),pending=f.api(route,{});f.respond(status,body);await pending;assert.deepEqual(f.signals,[],route);}
});
test('sessiewisseling weigert oude verzoeken en late signalen',async()=>{
  const f=fixture(),pending=f.api('upload',{});f.session('ander');f.respond(200,{id});assert.equal((await pending).status,401);
  assert.deepEqual(f.signals,[]);assert.equal((await f.api('wijzig',{})).status,401);assert.equal(f.requests.length,1);
});
