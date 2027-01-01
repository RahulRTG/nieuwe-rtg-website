'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const lees=n=>fs.readFileSync('public/shared/basis/'+n+'.js','utf8');
function env(ds=false){const loaded=[],children=[];let actueel=ds,focus=0;const doel={id:'inhoud',hasAttribute:()=>true,focus(){focus++;}};
 const document={documentElement:{hasAttribute:()=>actueel},body:{getAttribute:()=> 'work',insertBefore:n=>children.push(n)},head:{appendChild:n=>loaded.push(n)},getElementById:id=>id==='inhoud'?doel:null,querySelector:s=>s.startsWith('#main')?doel:null,querySelectorAll:()=>[],createElement:tag=>({tag,attrs:{},events:{},dataset:{},setAttribute(k,v){this.attrs[k]=v;},getAttribute(k){return this.attrs[k]||null;},hasAttribute(k){return k in this.attrs;},removeAttribute(k){delete this.attrs[k];},addEventListener(k,f){this.events[k]=f;}})};
 const c={document,ds,window:{},location:{href:'http://rtg.test/apps/wonen.html'}};vm.createContext(c);return {c,loaded,children,set:v=>actueel=v,focus:()=>focus};}
test('late identiteit load/error behoudt toepassing maar injecteert geen legacy na DS-activatie',()=>{
 const b=lees('basis-01'),code=b.slice(b.indexOf('  function voegBasisStijlToe'),b.indexOf('  /* ---- taal:'));
 for(const event of ['load','error'])for(const ds of [false,true]){
  const e=env(false);let toegepast=0;vm.runInContext(code,e.c);const script=e.loaded[0];assert.equal(script.src,'/shared/rtg-world-identity.js');
  e.c.window.RTGWorldIdentity={apply(){toegepast++;}};e.set(ds);script.events[event]();
  assert.equal(toegepast,event==='load'?1:0);assert.equal(e.loaded.filter(n=>n.tag==='link').length,ds?1:3);
 }
});
test('late skiplink krijgt actuele DS-class en behoudt echte focusactie',()=>{
 const b=lees('basis-02'),code=b.slice(b.indexOf('  function springNaarInhoud'),b.indexOf('  function start()'))+'\nspringNaarInhoud();';
 for(const ds of [false,true]){const e=env(false);e.set(ds);vm.runInContext(code,e.c);assert.equal(e.loaded.length,0);assert.equal(e.children.length,1);assert.equal(e.children[0].className,'rtg-spring ds-basis__spring');assert.equal(e.children[0].attrs.href,'#inhoud');e.children[0].events.click();assert.equal(e.focus(),1);}
});
test('private centrale loaders lezen actuele DS en behouden legacy-laadpaden',()=>{
 for(const part of ['basis-01ad-intelligence','basis-01ac-edge'])for(const ds of [false,true]){const e=env(false);e.set(ds);vm.runInContext(lees(part),e.c);assert.equal(e.loaded.length>0,!ds,part);}
});
test('bestaande identiteitnode wordt hergebruikt; nieuw script houdt volgorde en callbacks',()=>{
 const b=lees('basis-01'),code=b.slice(b.indexOf('  function voegBasisStijlToe'),b.indexOf('  /* ---- taal:'));
 for(const bestaand of [false,true])for(const event of ['load','error']){
  const e=env(true),node=e.c.document.createElement('script');node.parentNode={};node.src='/shared/rtg-world-identity.js';
  if(bestaand)e.c.document.getElementById=id=>id==='rtgWorldIdentityJs'?node:null;
  let toegepast=0;vm.runInContext(code,e.c);const actief=bestaand?node:e.loaded[0];
  assert.equal(e.loaded.length,bestaand?0:1);assert.equal(actief.src,'/shared/rtg-world-identity.js');if(!bestaand)assert.equal(actief.async,false);
  e.c.window.RTGWorldIdentity={apply(){toegepast++;}};actief.events[event]();assert.equal(toegepast,event==='load'?1:0);assert.equal(e.loaded.filter(n=>n.tag==='link').length,0);
 }
 const e=env(true);let toegepast=0;e.c.window.RTGWorldIdentity={apply(){toegepast++;}};vm.runInContext(code,e.c);assert.equal(e.loaded.length,0);assert.equal(toegepast,1);
});
test('wereldidentiteit behoudt exacte bundelroute als bewezen native DOMload',()=>{
 const s=require('../scripts/ontwerpsysteem'),b=require('../scripts/bundel').bundel('shared/basis.js').toString();
 const a=s.scriptLaadAnalyse(b,{ds:true});assert.ok(a.verwijzingen.some(v=>v.href==='/shared/rtg-world-identity.js'&&v.soort==='dom'));assert.ok(!a.onzeker.some(v=>v.includes('/shared/rtg-world-identity.js')));
});
/* De springlink en de Rahul-tab meten of iets zichtbaar is, en dat dwingt een volledige herberekening
   af. Honderd wijzigingen in een beeldje mogen dus maar een meting kosten, en de laatste stand telt. */
test('veel wijzigingen in een beeldje: de Rahul-tab en de springlink meten een keer, op de laatste stand',()=>{
 let meld,frames=[],metingen=0,open=false;const venster={hidden:false,getClientRects(){metingen++;return {length:open?1:0};}},tab={hidden:false};
 const document={body:{},querySelectorAll:()=>[venster]},window={document,__rahulTabDialoog:{page:{},tab},requestAnimationFrame:f=>frames.push(f),MutationObserver:class{constructor(f){meld=f;}observe(){}}};
 vm.runInNewContext(fs.readFileSync('public/shared/rahul-tab/dialog.js','utf8'),{window,document,MutationObserver:window.MutationObserver});
 assert.equal(metingen,1,'bij de start meteen');for(let i=0;i<100;i++)meld();open=true;meld();assert.equal(metingen,1);assert.equal(frames.length,1);
 frames.shift()();assert.equal(metingen,2);assert.equal(tab.hidden,true);open=false;meld();frames.shift()();assert.equal(tab.hidden,false,'een volgend beeldje meet weer');
 const b=lees('basis-02'),waarnemer=b.slice(b.indexOf('new MutationObserver('),b.indexOf('.observe(document.body'));
 const n={};let sprong=0;vm.runInNewContext('var modaalGepland=false;'+waarnemer+';',Object.assign(n,{MutationObserver:class{constructor(f){meld=f;}},begrens(){},meldingenIn(){},modaalLos(){},modaalAfsluiten(){},springNaarInhoud(){sprong++;},requestAnimationFrame:f=>frames.push(f)}));
 for(let i=0;i<100;i++)meld([]);assert.equal(sprong,0);assert.equal(frames.length,1);frames.shift()();assert.equal(sprong,1);
});
