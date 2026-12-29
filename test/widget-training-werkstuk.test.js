'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync('public/apps/training-werkstuk.js','utf8');
function setup(query='?training=1234abcd'){
 let token='original',answer,contexts=[],events=[],calls=0,listeners={};
 const nodes=Object.fromEntries(['vandaag','schema','log'].map(id=>[id,{textContent:'private source'}]));
 const window={location:{href:'https://rtg.test/apps/training.html'+query},localStorage:{getItem:()=>token},addEventListener:(n,f)=>listeners[n]=f,RTGAdaptief:{context:c=>contexts.push(c)},Veilig:{api:()=>{calls++;return typeof answer==='function'?answer():answer;}}};
 const document={getElementById:id=>nodes[id],querySelectorAll:()=>[],addEventListener:()=>{},dispatchEvent:e=>events.push(e)};
 vm.runInNewContext(source,{window,document,URL,CustomEvent:class{constructor(type,options){this.type=type;this.detail=options.detail;}}});
 return {api:window.RTGTrainingWerkstuk,setAnswer:x=>answer=x,setToken:x=>token=x,storage:()=>listeners.storage(),contexts,events,nodes,calls:()=>calls};
}
function state(done=false){return {ok:true,schema:[{id:'1234abcd',naam:'Private name',wat:'Private instruction',vanWie:'Private coach'},{id:'5678abcd'}],vandaagOpSchema:[{id:'1234abcd',gedaan:done},{id:'5678abcd',gedaan:false}],gedaan:[{wat:'Private log'}]};}
test('gekozen bron projecteert alleen een generieke verwijzing en eigen schema',()=>{
 const h=setup(),d=h.api.project(state());assert.equal(d.schema.length,1);assert.equal(d.vandaagOpSchema.length,1);assert.equal(d.gedaan.length,0);
 const context=h.contexts.at(-1);assert.equal(context.object.id,'1234abcd');assert.equal(context.titel,'Training');assert.doesNotMatch(JSON.stringify(context),/Private/);
});
test('ontbrekende en ongeldige selectie krijgen geen vervangende bron',()=>{
 for(const q of ['?training=','?training=unknown','?training=ffffffff']){const h=setup(q);assert.equal(h.api.project(state()),null);assert.equal(h.contexts.at(-1).object,null);}
});
test('verkeerde of negatieve bevestiging signaleert geen succes en vereist herlezing',async()=>{
 for(const answer of [{...state(true),ok:false},state(false),{}]){
  const h=setup();h.api.project(state());h.setAnswer(answer);
  await assert.rejects(h.api.api('/api/training/deed',{schemaId:'1234abcd'}),/bevestig/);assert.equal(h.events.length,0);assert.equal(h.contexts.at(-1).object,null);
  await assert.rejects(h.api.api('/api/training/deed',{schemaId:'1234abcd'}),/Controleer/);assert.equal(h.calls(),1);
  h.setAnswer(state());h.api.project(await h.api.api('/api/training'));h.setAnswer(state(true));await h.api.api('/api/training/deed',{schemaId:'1234abcd'});assert.equal(h.events.length,1);assert.deepEqual(h.events[0].detail.id,'training');
 }
});
test('lopende aftekening voorkomt tweede aanvraag en publiceert eenmaal',async()=>{
 const h=setup();h.api.project(state());let resolve;h.setAnswer(()=>new Promise(r=>resolve=r));
 const pending=h.api.api('/api/training/deed',{schemaId:'1234abcd'});await Promise.resolve();
 await assert.rejects(h.api.api('/api/training/deed',{schemaId:'1234abcd'}),/Controleer/);assert.equal(h.calls(),1);
 resolve(state(true));await pending;assert.equal(h.events.length,1);
});
test('actorwisseling voor en tijdens antwoord wist bron en geeft geen wijzigingssignaal',async()=>{
 const h=setup();h.api.project(state());let resolve;h.setAnswer(()=>new Promise(r=>resolve=r));
 const pending=h.api.api('/api/training/deed',{schemaId:'1234abcd'});await Promise.resolve();h.setToken('other');resolve(state(true));
 await assert.rejects(pending,/sessie/);assert.equal(h.events.length,0);assert.equal(h.contexts.at(-1).object,null);assert.equal(h.nodes.schema.textContent,'');
 await assert.rejects(h.api.api('/api/training'),/sessie/);assert.equal(h.calls(),1);
});
test('geselecteerde bron laat geen handeling op ander werkstuk toe',async()=>{
 const h=setup();h.api.project(state());h.setAnswer(state(true));
 await assert.rejects(h.api.api('/api/training/deed',{schemaId:'5678abcd'}),/gekozen/);await assert.rejects(h.api.api('/api/training/zet',{}),/gekozen/);assert.equal(h.calls(),0);
});
test('verwijderen vereist afwezigheid van de gekozen bron',async()=>{
 const h=setup();h.api.project(state());h.setAnswer(state());await assert.rejects(h.api.api('/api/training/weg',{id:'1234abcd'}),/bevestig/);assert.equal(h.events.length,0);
});
test('algemeen schema behoudt volledige bron zonder gekozen Edge-object',()=>{
 const h=setup(''),d=state();assert.equal(h.api.selected,false);assert.equal(h.api.project(d),d);assert.equal(h.contexts.at(-1).object,null);
});
