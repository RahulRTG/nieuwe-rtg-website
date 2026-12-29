/* Agenda bevestigt per domeinroute; een leesactie of handmatige planning is geen mutatie. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
function fixture(){
  let token='eerste',reply;const signals=[],requests=[];
  const document=new EventTarget();
  document.addEventListener('rtg-widget-changed',e=>signals.push(e.detail));
  const window={location:{search:''},addEventListener(){},RTGDailyCopy:{value:k=>k},
    RTGRouteMemory:{register(){},start(){}},RTGOperation:require('../public/shared/rtg-operation'),
    RTGAgendaPaneel:{maak(api){window.api=api;return {};}}};
  window.fetch=(url,options)=>{requests.push({url,options});return new Promise(r=>reply=r);};
  vm.runInNewContext(fs.readFileSync(require.resolve('../public/apps/agenda/app/01-overzicht.js'),'utf8')+'\n})();',{
    window,document,URLSearchParams,localStorage:{getItem:()=>token},CustomEvent
  });
  return {api:window.api,signals,requests,session:t=>token=t,
    respond:(status,body)=>reply({status,ok:status===200,json:async()=>body}),
    invalid:()=>reply({status:200,ok:true,json:async()=>{throw new Error('invalid');}})};
}
test('bevestigde Agenda-mutaties sturen uitsluitend het bron-id naar widgets',async()=>{
  for(const action of ['bewaar','toevoegen','wijzig','verwijder','uitnodig','antwoord']){
    const f=fixture(),pending=f.api(action,{notitie:'Privé invoer'});assert.deepEqual(f.signals,[]);
    f.respond(200,{ok:true,id:'ag12345678',notitie:'Privé bron',deelnemers:['Codenaam']});
    assert.equal((await pending).status,200);
    assert.deepEqual(JSON.parse(JSON.stringify(f.signals)),[{id:'agenda'}]);assert.equal(f.requests.length,1);
  }
});
test('de bestaande planningsroute ververst alleen bij expliciet uitgevoerde planning',async()=>{
  for(const body of [{gedaan:true,handmatig:false,ai:false},{gedaan:true,handmatig:false,ai:true}]){
    const f=fixture(),pending=f.api('ai',{});f.respond(200,body);await pending;assert.equal(f.signals.length,1);
  }
  for(const body of [{gedaan:false,handmatig:true},{ok:true},{gedaan:'true'},{gedaan:true,handmatig:true},{gedaan:true,error:'niet bewaard'}]){
    const f=fixture(),pending=f.api('ai',{});f.respond(200,body);await pending;assert.deepEqual(f.signals,[]);
  }
});
test('lezen, export, onbekende routes en onbevestigde antwoorden publiceren niets',async()=>{
  for(const action of ['bereik','mijn-lijst','ics','onbekend']){
    const f=fixture(),pending=f.api(action,{});f.respond(200,{ok:true,gedaan:true});await pending;assert.deepEqual(f.signals,[]);
  }
  for(const [status,body] of [[409,{error:'conflict'}],[503,{ok:true}],[200,{ok:true,error:'fout'}],[200,{}],[200,{ok:'true'}]]){
    const f=fixture(),pending=f.api('bewaar',{});f.respond(status,body);await pending;assert.deepEqual(f.signals,[]);
  }
  const f=fixture(),pending=f.api('verwijder',{});f.invalid();await pending;assert.deepEqual(f.signals,[]);
});
test('sessiewisseling weigert oude verzoeken en late bevestigingssignalen',async()=>{
  const f=fixture(),pending=f.api('bewaar',{});f.session('ander');f.respond(200,{ok:true});
  assert.equal((await pending).status,401);assert.deepEqual(f.signals,[]);
  assert.equal((await f.api('verwijder',{})).status,401);assert.equal(f.requests.length,1);
});
