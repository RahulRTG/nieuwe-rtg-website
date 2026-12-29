/* Alleen bevestigde communicatiehandelingen maken de bestaande projectie ongeldig. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(require.resolve('../public/apps/comm.html'),'utf8');
const source=html.slice(html.indexOf('  function api(pad, body)'),html.indexOf('  var staat ='));
function fixture(){
 let current=true,reply;const signals=[],requests=[],document=new EventTarget();
 document.addEventListener('rtg-widget-changed',e=>signals.push(e.detail));
 const context={window:{RTGCommContext:true},RTGCommContext:{sessieActueel:()=>current},document,CustomEvent,token:'eerste',staat:{context:'alles'},
 fetch:(url,options)=>{requests.push({url,options});return new Promise(r=>reply=r);}};
 vm.runInNewContext(source,context);
 return {api:context.api,signals,requests,change:()=>current=false,
 respond:(ok,body)=>reply({ok,json:async()=>body})};
}
test('bevestigde bronhandelingen actualiseren alleen comm, zonder bericht of deelnemers',async()=>{
 for(const action of ['begin','stuur','wijzig','wis','reactie','lees','vlag']){
  const f=fixture(),p=f.api('/api/comm/'+action,{id:'gsp_1234567890abcdef',tekst:'Privé invoer'});
  assert.deepEqual(f.signals,[]);f.respond(true,{ok:true,gesprek:{id:'gsp_1234567890abcdef',tekst:'Privé bron'}});await p;
  assert.deepEqual(JSON.parse(JSON.stringify(f.signals)),[{id:'comm'}]);assert.equal(f.requests.length,1);
 }
});
test('lezingen, concepten, typen, por en AI-opstellen zenden geen wijzigingssignaal',async()=>{
 for(const action of ['inbox','gesprek','zoek','concept','typt','por','ai','onbekend']){
  const f=fixture(),p=f.api('/api/comm/'+action,{});f.respond(true,{ok:true});await p;assert.deepEqual(f.signals,[]);
 }
});
test('HTTP-fout, ongeldige bevestiging en actorwisseling zenden geen signaal',async()=>{
 for(const [ok,body] of [[false,{ok:true}],[true,{ok:false}],[true,{ok:true,error:'niet uitgevoerd'}],[true,{}],[true,null],[true,{ok:'true'}],[true,{ok:true,gesprek:{id:'ander'}}]]){
  const f=fixture(),p=f.api('/api/comm/stuur',{id:'gsp_1234567890abcdef'});f.respond(ok,body);await assert.rejects(p);assert.deepEqual(f.signals,[]);
 }
 const f=fixture(),p=f.api('/api/comm/vlag',{});f.change();f.respond(true,{ok:true});await assert.rejects(p);assert.deepEqual(f.signals,[]);
 await assert.rejects(f.api('/api/comm/wis',{}));assert.equal(f.requests.length,1);
});
