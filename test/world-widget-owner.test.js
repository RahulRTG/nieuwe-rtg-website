/* Catalog-wide native connection checks, without calling any domain action. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const catalog=require('../public/shared/interface/world-widget-catalog.json').apps;
function fixture(){
 const events={},nodes=[],documentEvents={};
 function el(tag){const n={tag,dataset:{},children:[],handlers:{},attrs:{},hidden:false,
  append(...items){items.forEach(x=>this.appendChild(x));},appendChild(x){this.children.push(x);x.parent=this;},
  addEventListener(k,f){this.handlers[k]=f;},setAttribute(k,v){this.attrs[k]=v;},removeAttribute(k){delete this.attrs[k];},
  toggleAttribute(k){if(k in this.attrs){delete this.attrs[k];return false;}this.attrs[k]='';return true;},
  remove(){this.parent.children=this.parent.children.filter(x=>x!==this);},focus(){},click(){this.handlers.click();}};nodes.push(n);return n;}
 const window={location:{origin:'https://rtg.test'},navigator:{deviceMemory:8},confirm:()=>false,
 addEventListener(k,f){(events[k]||=new Set()).add(f);},removeEventListener(k,f){events[k]?.delete(f);}};
 const document={hidden:false,createElement:el,addEventListener(k,f){(documentEvents[k]||=new Set()).add(f);},removeEventListener(k,f){documentEvents[k]?.delete(f);}};
 vm.runInNewContext(fs.readFileSync('public/shared/interface/world-widget-owner.js','utf8'),{window,document,URL,Set});
 return {window,document,visibility(hidden){document.hidden=hidden;[...(documentEvents.visibilitychange||[])].forEach(f=>f());},el,nodes,api:window.RTGWidgetOwner,fire:(k,e)=>[...(events[k]||[])].forEach(f=>f(e))};
}
test('313 native verbindingen bewaren de canonieke eigenaar-URL en starten uitsluitend op verzoek',()=>{
 const f=fixture();
 for(const app of catalog){
  assert.ok(f.api.supports(app),app.id);assert.ok(fs.existsSync('public'+app.url.split(/[?#]/)[0]),app.id);
  const root=f.el('div'),owner=f.api.create(app,root);assert.equal(root.children.some(x=>x.tag==='iframe'),false);
  if(app.connection.requires){const input=root.children[0].children[0];input.value='https://rtg.test'+app.url+'?app=eigen-app';}
  owner.open();const frame=root.children.find(x=>x.tag==='iframe');assert.ok(frame,app.id);
  const expected=new URL(app.url,'https://rtg.test');if(app.connection.requires)expected.searchParams.set('app','eigen-app');expected.searchParams.set('embed','1');
  assert.equal(frame.src,expected.pathname+expected.search+expected.hash);assert.equal(frame.title,app.name);
  owner.open();assert.equal(root.children.filter(x=>x.tag==='iframe').length,1);owner.destroy();assert.equal(owner.active(),false);
 }
});
test('begrenst gelijktijdige documenten; vergroten en geweigerd sluiten houden hetzelfde document',()=>{
 const f=fixture(),apps=catalog.filter(a=>!a.connection.requires).slice(0,3),roots=apps.map(()=>f.el('div')),owners=roots.map((r,i)=>f.api.create(apps[i],r));
 owners.forEach(o=>o.open());assert.equal(owners.filter(o=>o.active()).length,2);
 const frame=roots[0].children.find(n=>n.tag==='iframe'),buttons=roots[0].children[0].children;
 buttons[1].click();buttons[1].click();buttons[2].click();assert.equal(roots[0].children.find(n=>n.tag==='iframe'),frame);
 f.window.confirm=()=>true;buttons[2].click();owners[2].open();assert.equal(owners[2].active(),true);
 owners.forEach(o=>o.destroy());
});
test('sessiewissel wist documenten, conceptopslag niet; een vernietigde host kan niet heropenen',()=>{
 const f=fixture(),r=f.el('div'),o=f.api.create(catalog[0],r);o.open();
 f.fire('storage',{key:'rtf_cv_eigen_profiel'});assert.equal(o.active(),true);
 f.fire('storage',{key:'rtf_sessie'});assert.equal(o.active(),false);
 o.open();f.fire('rtf-session-changed',{});assert.equal(o.active(),false);
 o.destroy();o.open();assert.equal(o.active(),false);
});
test('geen externe, script-, ontbrekende of van het cataloguspad afwijkende aansluitingen',()=>{
 const f=fixture(),a=catalog[0];
 for(const url of ['https://ander.test/apps/a.html','javascript:alert(1)','/api/action','/apps/../api/a.html'])assert.equal(f.api.supports({...a,url,connection:{kind:'owner-surface',url}}),false);
 assert.equal(f.api.supports({...a,connection:{kind:'owner-surface',url:'/apps/anders.html'}}),false);
 assert.equal(f.api.supports({...a,owner:null}),false);
});

test('dossiergebonden widget vraagt expliciete context en weigert een link naar een andere app',()=>{
 const f=fixture(),app=catalog.find(a=>a.id==='appcel'),root=f.el('div'),owner=f.api.create(app,root);
 owner.open();assert.equal(owner.active(),false);
 root.children[0].children[0].value='https://ander.test/apps/appcel.html?app=eigen';owner.open();assert.equal(owner.active(),false);
 root.children[0].children[0].value='https://rtg.test/apps/vertaler.html?app=eigen';owner.open();assert.equal(owner.active(),false);
 root.children[0].children[0].value='/apps/appcel.html?app=eigen';owner.open();assert.equal(owner.active(),true);owner.destroy();
});
test('openen vanuit dezelfde eigenaarpagina behoudt de expliciete dossiercontext en fragmentpositie',()=>{
 const f=fixture(),app=catalog.find(a=>a.id==='appcel');
 f.window.location={origin:'https://rtg.test',pathname:app.url,href:'https://rtg.test'+app.url+'?app=eigen#werk'};
 const root=f.el('div'),owner=f.api.create(app,root);owner.open();
 assert.equal(root.children.find(n=>n.tag==='iframe').src,'/apps/appcel.html?app=eigen&embed=1#werk');owner.destroy();
});
test('native werkvlakken gebruiken de bestaande mediapoort wanneer die aanwezig is',()=>{
 const f=fixture(),root=f.el('div');let calls=0;
 f.window.RTGMedia={kader(frame){calls++;assert.equal(frame.tag,'iframe');}};
 const owner=f.api.create(catalog.find(a=>a.id==='vertaler'),root);owner.open();owner.open();assert.equal(calls,1);owner.destroy();
});

test('verlaten beschermt een open native document en ruimt de waarschuwing na sluiten op',()=>{
 const f=fixture(),root=f.el('div'),owner=f.api.create(catalog[0],root);
 let prevented=0;const event={preventDefault(){prevented++;}};
 f.fire('beforeunload',event);assert.equal(prevented,0);
 owner.open();f.fire('beforeunload',event);assert.equal(prevented,1);assert.equal(event.returnValue,'');
 owner.destroy();f.fire('beforeunload',event);assert.equal(prevented,1);
});

test('alle cataloguswerkvlakken behouden invoer bij opslagruis en sluiten bij gemiste identiteitswisseling',()=>{
 const f=fixture();let identity='first';f.window.RTGDs={sessie:()=>identity};
 for(const app of catalog){
  const root=f.el('div'),owner=f.api.create(app,root);
  if(app.connection.requires)root.children[0].children[0].value='https://rtg.test'+app.url+'?app=eigen-app';
  owner.open();const frame=root.children.find(n=>n.tag==='iframe');
  for(const key of ['rtf_sessie','app_session_preference',null])f.fire('storage',{type:'storage',key});
  f.fire('pageshow',{type:'pageshow'});assert.equal(root.children.find(n=>n.tag==='iframe'),frame,app.id);
  identity+='-next';f.fire('pageshow',{type:'pageshow'});assert.equal(owner.active(),false,app.id);
  owner.open();const current=root.children.find(n=>n.tag==='iframe');assert.notEqual(current,frame);
  frame.handlers.load();assert.equal(root.dataset.state,'opening','oud laadantwoord verandert nieuwe surface niet');
  frame.handlers.error();assert.equal(root.children.find(n=>n.attrs.role==='status').textContent,'App openen…');owner.destroy();
 }
});

test('beheerde widgets negeren late open- en pauzeantwoorden na intrekking',async()=>{
 for(const phase of ['opening','pausing'])for(const fail of [false,true])for(const notified of [false,true]){
  const f=fixture(),pending=[];let identity='first';
  f.window.RTGDs={sessie:()=>identity,edgeAansluitingen:{[catalog[0].id]:{checkpoint:()=>({saved:true})}},
   edgeLevensloop:()=>({register(){},set:()=>new Promise((resolve,reject)=>pending.push({resolve,reject})),reset:()=>Promise.resolve()})};
  const root=f.el('div'),owner=f.api.create(catalog[0],root);owner.open();
  if(phase==='pausing'){pending.shift().resolve();await new Promise(r=>setImmediate(r));root.children[0].children[2].click();}
  f.fire('storage',{type:'storage',key:'app_session_settings'});assert.equal(owner.active(),true);
  identity='second';if(notified){f.fire('pageshow',{type:'pageshow'});assert.equal(owner.active(),false);}
  const status=root.children.find(n=>n.attrs.role==='status'),message=status.textContent,state=root.dataset.state;
  const p=pending.shift();if(fail)p.reject(new Error('late'));else p.resolve();await new Promise(r=>setImmediate(r));
  assert.equal(owner.active(),false);assert.match(status.textContent,/Sessie gewijzigd/);if(notified)assert.equal(status.textContent,message);assert.equal(root.dataset.state,state);
 }
});


test('achtergrond tijdens openen wordt na bevestiging eenmaal gepauzeerd',async()=>{
 for(const outcome of ['saved','failed','visible','revoked']){
  const f=fixture(),pending=[],calls=[];let identity='first';
  f.window.RTGDs={sessie:()=>identity,edgeAansluitingen:{[catalog[0].id]:{checkpoint:()=>({saved:true})}},
   edgeLevensloop:()=>({register(){},set(key,state){calls.push(state);return new Promise((resolve,reject)=>pending.push({resolve,reject}));},reset:()=>Promise.resolve()})};
  const root=f.el('div'),owner=f.api.create(catalog[0],root);owner.open();
  f.visibility(true);f.visibility(true);
  assert.deepEqual(calls,['actief'],'geen pauze voordat openen bevestigd is');
  if(outcome==='visible')f.visibility(false);
  if(outcome==='revoked'){identity='second';f.fire('pageshow',{type:'pageshow'});}
  pending.shift().resolve();await new Promise(r=>setImmediate(r));
  if(['visible','revoked'].includes(outcome)){
   assert.deepEqual(calls,['actief']);assert.equal(owner.active(),outcome==='visible');
  }else{
   assert.deepEqual(calls,['actief','inactief']);
   f.visibility(true);f.visibility(true);
   const pause=pending.shift();if(outcome==='failed')pause.reject(new Error('save refused'));else pause.resolve();
   await new Promise(r=>setImmediate(r));
   assert.deepEqual(calls,['actief','inactief'],'geen herhaalstorm na een pauzeantwoord');
   assert.equal(owner.active(),outcome==='failed');
   assert.equal(root.dataset.state,outcome==='failed'?'owner':'paused');
   if(outcome==='failed')assert.match(root.children.find(n=>n.attrs.role==='status').textContent,/werk blijft open/);
  }
  owner.destroy();f.visibility(true);assert.equal(pending.length,0);
 }
});


test('mislukte resume houdt het echte document binnen budget en bereikbaar voor veilig sluiten',async()=>{
 const create=require('../public/ds/edge-levensloop'),f=fixture(),app=catalog[0];
 let saved=false,disposed=0,starts=0;
 f.window.RTGDs={sessie:()=> 'first',edgeLevensloop:create,edgeAansluitingen:{[app.id]:{
  checkpoint:()=>({saved}),create:async surface=>{
   const frame=f.el('iframe');surface.append(frame);starts++;
   return {resume:async()=>{throw new Error('resume refused');},suspend:async()=>({ok:true}),
    checkpoint:async()=>({saved,id:'owner-checkpoint'}),dispose:async()=>{disposed++;frame.remove();return {ok:true};}};
  }
 }}};
 const roots=[f.el('div'),f.el('div'),f.el('div')],owners=roots.map(r=>f.api.create(app,r));
 owners[0].open();await new Promise(r=>setImmediate(r));
 const buttons=roots[0].children[0].children;
 assert.equal(owners[0].active(),true,'onbevestigde resume blijft meetellen');
 assert.equal(buttons[0].hidden,true);assert.equal(buttons[2].hidden,false,'veilig sluiten blijft bereikbaar');
 owners[1].open();await new Promise(r=>setImmediate(r));owners[2].open();await new Promise(r=>setImmediate(r));
 assert.equal(starts,2,'geen derde document buiten het budget');
 buttons[2].click();await new Promise(r=>setImmediate(r));
 assert.equal(disposed,0,'checkpointweigering behoudt document');assert.equal(owners[0].active(),true);
 saved=true;buttons[2].click();await new Promise(r=>setImmediate(r));
 assert.equal(disposed,1);assert.equal(owners[0].active(),false);
 owners[2].open();await new Promise(r=>setImmediate(r));assert.equal(starts,3,'budget komt pas na bevestigde sluiting vrij');
 owners.forEach(o=>o.destroy());await new Promise(r=>setImmediate(r));assert.equal(disposed,3);
});

test('mislukte creatie zonder document geeft budget vrij voor opnieuw openen',async()=>{
 const f=fixture(),app=catalog[0];let starts=0;
 f.window.RTGDs={sessie:()=> 'first',edgeLevensloop:require('../public/ds/edge-levensloop'),edgeAansluitingen:{[app.id]:{
  checkpoint:()=>({saved:false}),create:async()=>{starts++;throw new Error('create refused');}
 }}};
 const root=f.el('div'),owner=f.api.create(app,root);
 for(let i=0;i<3;i++){owner.open();await new Promise(r=>setImmediate(r));assert.equal(owner.active(),false);}
 assert.equal(starts,3);assert.equal(root.children[0].children[0].hidden,false);owner.destroy();
});
