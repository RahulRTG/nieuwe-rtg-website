'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync('public/apps/table-werkstuk.js','utf8');
function setup(){
 let token='original',answer={events:[]},calls=0;const contexts=[],events=[],inputs=[{id:'gN',value:''},{id:'mGe',value:''}],buttons=[{disabled:false}],main={textContent:''};
 const window={localStorage:{getItem:()=>token},RTGAdaptief:{context:c=>contexts.push(c)}};
 const document={querySelectorAll:s=>s.includes('input')?inputs:buttons,getElementById:id=>id==='main'?main:inputs.find(x=>x.id===id),addEventListener:()=>{},dispatchEvent:e=>events.push(e)};
 vm.runInNewContext(source,{window,document,CustomEvent:class{constructor(type,options){this.type=type;this.detail=options.detail;}}});
 return {w:window.RTGTableWerkstuk(()=>{calls++;return typeof answer==='function'?answer():answer;}),setAnswer:x=>answer=x,setToken:x=>token=x,calls:()=>calls,contexts,events,inputs,buttons,main};
}
test('Table deelt alleen de gelegenheidverwijzing en wist ongeldige selectie',()=>{
 const h=setup();h.w.publish('1234abcd');assert.equal(h.contexts.at(-1).object.soort,'table');assert.equal(h.contexts.at(-1).object.id,'1234abcd');assert.equal(h.contexts.at(-1).titel,'Table');h.w.publish('private name');assert.equal(h.contexts.at(-1).object,null);
});
test('negatieve of ontbrekende bevestiging blokkeert opnieuw schrijven tot geldige herlezing',async()=>{
 for(const a of [{ok:false},{},null,{ok:true,error:'failed'}]){const h=setup();h.setAnswer(a);await assert.rejects(h.w.api('table/gast',{}),/bevestiging/);assert.equal(h.events.length,0);assert.equal(h.buttons[0].disabled,true);await assert.rejects(h.w.api('table/menu',{}),/Controleer/);h.setAnswer({events:[]});await h.w.api('table');h.setAnswer({ok:true});await h.w.api('table/menu',{});assert.equal(h.events.length,1);assert.equal(h.events[0].detail.id,'table');}
});
test('lopende opslag blokkeert tweede mutatie en herlezing zonder tweede request',async()=>{
 const h=setup();let done;h.setAnswer(()=>new Promise(r=>done=r));const pending=h.w.api('table/gast',{});assert.equal(h.buttons[0].disabled,true);await assert.rejects(h.w.api('table/menu',{}),/Controleer/);await assert.rejects(h.w.api('table'),/loopt nog/);assert.equal(h.calls(),1);done({ok:true});await pending;assert.equal(h.events.length,1);
});
test('oude lezing kan onzekere mutatie niet vrijgeven',async()=>{
 const h=setup();let done;h.setAnswer(()=>new Promise(r=>done=r));const read=h.w.api('table');h.setAnswer({ok:false});await assert.rejects(h.w.api('table/gast',{}));done({events:[]});await assert.rejects(read,/intussen gewijzigd/);await assert.rejects(h.w.api('table/menu',{}),/Controleer/);
});
test('onvolledige lezing geeft onzekere mutatie niet vrij',async()=>{
 const h=setup();h.setAnswer({});await assert.rejects(h.w.api('table/gast',{}));await assert.rejects(h.w.api('table'),/volledig/);await assert.rejects(h.w.api('table/menu',{}),/Controleer/);
});
test('sessiewissel tijdens opslag wist bron zonder wijzigingssignaal',async()=>{
 const h=setup();h.w.publish('1234abcd');let done;h.setAnswer(()=>new Promise(r=>done=r));const pending=h.w.api('table/gast',{});h.setToken('other');done({ok:true});await assert.rejects(pending,/sessie/);assert.equal(h.events.length,0);assert.equal(h.contexts.at(-1).object,null);assert.match(h.main.textContent,/sessie/);await assert.rejects(h.w.api('table'),/sessie/);assert.equal(h.calls(),1);
});
test('volgende invoer en ander menuconcept blijven behouden, bevestigde invoer wordt gewist',()=>{
 const h=setup();h.w.restore({});h.inputs[0].value='Sent';const sent=h.w.capture(['gN']);h.inputs[1].value='Menu';let kept=h.w.dirty(sent);assert.equal(kept.gN,undefined);assert.equal(kept.mGe,'Menu');h.inputs[0].value='Next';kept=h.w.dirty(sent);h.inputs.forEach(x=>x.value='');h.w.restore(kept);assert.equal(h.inputs[0].value,'Next');assert.equal(h.inputs[1].value,'Menu');
});
test('late fout uit vorige selectie wist nieuwere Edge-context niet',async()=>{
 const h=setup();h.w.publish('1234abcd');let done;h.setAnswer(()=>new Promise(r=>done=r));const pending=h.w.api('table/gast',{});h.w.publish('5678abcd');done({ok:false});await assert.rejects(pending);assert.equal(h.contexts.at(-1).object.id,'5678abcd');
});
