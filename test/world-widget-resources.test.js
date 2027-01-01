'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function fixture(){
 let profile={code:'A',token:'A-token',profiel:{id:'A',rol:'ouder'}},member=true;
 const requests=[],events={},window={Sessie:{huidig:()=>profile},addEventListener:(key,fn)=>events[key]=fn,removeEventListener:key=>delete events[key],
  RTGModuleSDK:{define:(_,factory)=>factory},RTGIdentityRuntime:()=>({sameSession:()=>member,request:run})};
 function run(path,body,options){return new Promise((resolve,reject)=>{requests.push({path,body,signal:options.signal,resolve,reject});options.signal.addEventListener('abort',()=>reject(Object.assign(Error('aborted'),{name:'AbortError'})),{once:true});});}
 vm.runInNewContext(fs.readFileSync('public/shared/interface/world-widget-data.js','utf8'),{window,AbortController});
 const module=window.RTGWidgetData.definition()({session:{unchanged:()=>member},request:run,services:{familyRequest:run}});
 return {requests,module,events,read:(id,extra={})=>module.actions['desktop.widget.read'].run({id,...extra}),change(){profile={code:'B',token:'B-token',profiel:{id:'B',rol:'ouder'}};events['rtf-session-changed']();},logout(){member=false;}};
}
test('drie RTG ONE widgets delen een bronverzoek en behouden verschillende projecties',async()=>{
 const f=fixture(),a=f.read('rtgone'),b=f.read('project-room'),c=f.read('decision-room');
 assert.equal(f.requests.length,1);assert.equal(f.requests[0].body.huis,'rtg');
 f.requests[0].resolve({intenties:[{titel:'Doel'}],projecten:[{titel:'Project'}],goedkeuringen:[{titel:'Besluit'}]});
 const results=await Promise.all([a,b,c]);assert.ok(results.every(x=>x.intenties[0].titel==='Doel'));
 await f.read('project-room');assert.equal(f.requests.length,1);
 const fresh=f.read('decision-room',{fresh:true});assert.equal(f.requests.length,2);
 f.requests[1].resolve({intenties:[],projecten:[],goedkeuringen:[]});await fresh;
 assert.equal((await f.read('rtgone')).intenties.length,0);f.module.destroy();
});
test('een andere agendaperiode of bevoegdheid deelt geen verzoek',async()=>{
 const f=fixture(),jobs=[f.read('agenda'),f.read('agenda',{offset:7}),f.read('foundation-agenda')];
 assert.equal(f.requests.length,3);assert.notEqual(f.requests[0].body.van,f.requests[1].body.van);
 for(const r of f.requests)r.resolve({afspraken:[]});await Promise.all(jobs);f.module.destroy();
});
test('profielwisseling annuleert oud transport en geeft nieuwe widgets een nieuwe bron',async()=>{
 const f=fixture(),old=f.read('foundation-toetsen'),denied=assert.rejects(old,e=>e.status===401);
 f.change();assert.equal(f.requests[0].signal.aborted,true);await denied;
 const fresh=f.read('foundation-toetsen');assert.equal(f.requests[1].signal.aborted,false);
 f.requests[1].resolve({toetsen:[]});await fresh;
 const pending=f.read('foundation-babyboek'),stopped=assert.rejects(pending,e=>e.status===401);
 f.module.destroy();await stopped;assert.equal(f.requests[2].signal.aborted,true);
});
test('rechtenverlies weigert ook een cacheantwoord van een andere widget op dezelfde bron',async()=>{
 const f=fixture(),first=f.read('rtgone');f.requests[0].resolve({intenties:[]});await first;
 f.logout();await assert.rejects(f.read('project-room'),e=>e.status===401);assert.equal(f.requests.length,1);f.module.destroy();
});
test('een taakwijziging maakt de gedeelde notitiecache ongeldig',async()=>{
 const f=fixture(),first=f.read('notities');f.requests[0].resolve({notities:[]});await first;
 const change=f.module.actions['desktop.task.check'].run({id:'n',index:0,af:true});await Promise.resolve();
 f.requests[1].resolve({ok:true});await change;
 const updated=f.read('notities');assert.equal(f.requests.length,3);f.requests[2].resolve({notities:[]});await updated;f.module.destroy();
});

const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('vier bronverzoeken tegelijk; een wachtrij start pas na echte afronding',async()=>{
 const f=fixture(),ids=['agenda','rtmail','notities','reizen','training','geld'];
 const jobs=ids.map(id=>f.read(id));assert.equal(f.requests.length,4);
 f.requests[0].resolve({});await tick();assert.equal(f.requests.length,5);
 f.requests[1].resolve({});await tick();assert.equal(f.requests.length,6);
 f.requests.slice(2).forEach(r=>r.resolve({}));await Promise.all(jobs);f.module.destroy();
});
test('sessiewissel start geen oude wachtrij en annuleert alle wachtende lezers',async()=>{
 const f=fixture(),ids=['agenda','rtmail','notities','reizen','training','geld'];
 const jobs=ids.map(id=>assert.rejects(f.read(id),e=>e.status===401));
 assert.equal(f.requests.length,4);f.change();await Promise.all(jobs);await tick();
 assert.equal(f.requests.length,4);f.module.destroy();
});
test('wachtrij is begrensd en grote antwoorden worden niet gecachet',async()=>{
 const f=fixture(),data=fs.readFileSync('public/shared/interface/world-widget-data/03-limits.js','utf8');
 const box={};vm.runInNewContext(data,box);const budget=box.readBudget(),controller=new AbortController();
 let started=0;const pending=Array.from({length:36},()=>budget(()=>{started++;return new Promise(()=>{});},controller.signal));
 const denied=pending.map(p=>assert.rejects(p,e=>e.status===401));
 await assert.rejects(budget(()=>{started++;},controller.signal),/budget-full/);assert.equal(started,4);
 controller.abort();await Promise.all(denied);
 const a=f.read('notities');f.requests[0].resolve({text:'x'.repeat(40000)});await a;
 const b=f.read('notities');assert.equal(f.requests.length,2);f.requests[1].resolve({});await b;f.module.destroy();
});
test('broncache begrenst aantallen en vervalt na dertig seconden',()=>{
 let now=100;const box={Date:{now:()=>now}};
 vm.runInNewContext(fs.readFileSync('public/shared/interface/world-widget-data/03-limits.js','utf8'),box);
 const cache=new Map();for(let i=0;i<33;i++)box.cacheWrite(cache,String(i),{widgetReadAt:now});
 assert.equal(cache.size,32);assert.equal(box.cacheRead(cache,'0'),null);
 assert.ok(box.cacheRead(cache,'1'));box.cacheWrite(cache,'33',{widgetReadAt:now});assert.equal(cache.has('2'),false);
 now+=30000;assert.equal(box.cacheRead(cache,'1'),null);
});

test('sessiemeldingen zonder gewijzigde identiteit behouden lopende lezingen en cache',async()=>{
 const f=fixture(),a=f.read('agenda');
 f.events.storage({key:'app_session_settings'});f.events.pageshow();f.events['rtf-session-changed']();
 assert.equal(f.requests[0].signal.aborted,false);assert.equal(f.read('agenda'),a);
 f.requests[0].resolve({afspraken:[]});await a;
 f.events.storage({key:null});await f.read('agenda');assert.equal(f.requests.length,1);
 f.module.destroy();assert.equal(f.events.pageshow,undefined);
});
