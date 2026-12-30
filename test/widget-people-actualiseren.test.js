/* Een bevestigde bronwijziging gaat niet verloren achter een lopende inboxlezing. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../public/shared/interface/world-desktop-people.js'),'utf8');
const tick=()=>new Promise(r=>setImmediate(r));
function fixture(world='living'){
 let current=true;const calls=[],document=new EventTarget();
 function el(tag,cls,text=''){return {tag,className:cls,dataset:{},children:[],textContent:text,
 appendChild(n){this.children.push(n);return n;},setAttribute(){}};}
 document.createElement=el;
 const UI={value:k=>k,el,copy:(n,k)=>{n.textContent=k;return n;},button:(k,fn)=>Object.assign(el('button','',k),{onclick:fn})};
 const window={RTGDesktopUI:UI,RTGModuleSDK:{define:(_,factory)=>factory}};
 vm.runInNewContext(source,{window,document,AbortController});
 const request=(url,body)=>new Promise((resolve,reject)=>calls.push({url,body,resolve,reject}));
 const instance=window.RTGDesktopPeople(world)({request,services:{familyRequest:request},session:{unchanged:()=>current}});
 const body=el('div');instance.mount(body);
 return {calls,instance,root:body.children[0],change:()=>current=false,
 signal:(id='comm')=>document.dispatchEvent(new CustomEvent('rtg-widget-changed',{detail:{id}}))};
}
test('meerdere signalen tijdens lezen leiden tot één vervolglezing zonder oud resultaat',async()=>{
 const f=fixture();await tick();assert.equal(f.calls.length,1);
 f.signal();f.signal();f.signal();f.calls[0].resolve({gesprekken:[{id:'oud',titel:'Oude stand'}]});await tick();
 assert.equal(f.calls.length,2);assert.equal(f.root.dataset.state,'loading');
 f.calls[1].resolve({gesprekken:[{id:'nieuw',titel:'Nieuwe stand'}]});await tick();assert.equal(f.root.dataset.state,'ready');
 f.signal('agenda');await tick();assert.equal(f.calls.length,2);f.instance.destroy();
});
test('een oude fout kan een nieuwe invalidatie niet stoppen; een ongeldige inbox is niet leeg',async()=>{
 const f=fixture();await tick();f.signal();f.calls[0].reject(new Error('offline'));await tick();assert.equal(f.calls.length,2);
 f.calls[1].resolve({ok:false,gesprekken:[]});await tick();assert.equal(f.root.dataset.state,'error');f.instance.destroy();
});
test('actorwisseling weigert late brondata en vervolgverzoeken',async()=>{
 const f=fixture();await tick();f.change();f.calls[0].resolve({gesprekken:[{id:'privé',titel:'Oud account'}]});await tick();
 assert.equal(f.root.dataset.state,'guest');f.signal();await tick();assert.equal(f.calls.length,1);f.instance.destroy();
});
test('sluiten wist pending werk en Foundation volgt geen ledengespreksignalen',async()=>{
 const f=fixture();await tick();f.signal();f.instance.destroy();f.calls[0].resolve({gesprekken:[]});await tick();assert.equal(f.calls.length,1);
 const family=fixture('foundation');await tick();family.signal();family.calls[0].resolve({connections:[]});await tick();assert.equal(family.calls.length,1);family.instance.destroy();
});
