'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {startServer,stop}=require('./helper');
test('redactiewidgets lezen eigen concepten en behandelen ontbrekende werkvorm als ingetrokken toegang', {timeout:90000},async()=>{
 const srv=await startServer({env:{RTG_AI_UIT:'1'}}),modules=[];
 async function post(url,body,token){const r=await fetch(srv.base+url,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});return {http:r.status,...await r.json()};}
 async function login(code){const r=await post('/api/supplier/roster',{code});const s=await post('/api/supplier/login',{code,staffId:r.staff.find(x=>x.role==='manager').id,pin:'1234'});assert.ok(s.token);return s.token;}
 function client(token){
  const w={localStorage:{getItem:k=>k==='rtg_sup_token'?token:null},addEventListener(){},removeEventListener(){},RTGModuleSDK:{define:(_,factory)=>factory},fetch:(url,opts)=>fetch(srv.base+url,opts)};
  const sandbox={window:w,AbortController};
  for(const file of ['workspace-session.js','world-widget-data.js'])vm.runInNewContext(fs.readFileSync('public/shared/interface/'+file,'utf8'),sandbox);
  const m=w.RTGWidgetData.definition()({session:{unchanged:()=>false},request:()=>{throw Error('wrong identity');}});modules.push(m);
  return {data:w.RTGWidgetData,read:id=>m.actions['desktop.widget.read'].run({id,fresh:true})};
 }
 try {
  const token=await login('BODE'),other=await login('KIKUNOI');
  const saved=await post('/api/supplier/redactie/artikel/bewaar',{titel:'Eigen redactieconcept',inhoud:'Niet gepubliceerd.'},token);assert.equal(saved.http,200,JSON.stringify(saved));
  const a=client(token),b=client(other);
  for(const id of ['redactie','redactie-pda']){
   const before=await a.read(id),shown=a.data.overview(id,before);
   assert.ok(shown.rows.some(r=>r.title==='Eigen redactieconcept'));assert.equal(JSON.stringify(shown).includes('Niet gepubliceerd.'),false);
   assert.deepEqual(a.data.overview(id,await a.read(id)),shown);
   await assert.rejects(b.read(id),e=>e.status===403);
  }
 }finally{modules.forEach(m=>m.destroy());await stop(srv);}
});
test('samengestelde widget behoudt ontbrekende bronnen en bewijsstatus zonder te gokken',()=>{
 const w={};vm.runInNewContext(fs.readFileSync('public/shared/interface/world-widget-data.js','utf8'),{window:w});const view=w.RTGWidgetData.overview;
 assert.equal(view('tijdlijn',{maanden:[],storingen:['bron weg']}).partial,true);
 assert.equal(view('sociaal',{regels:[],stil:[]}).partial,false);
 assert.throws(()=>view('tijdlijn',{maanden:[],storingen:'niet beschikbaar'}),/invalid-widget-data/);
 assert.equal(view('bewijsmap',{bron:false,eisen:[]}).partial,true);
 assert.equal(view('bewijsmap',{bron:true,eisen:[{naam:'Bewijs',voldoet:false}]}).rows[0].status,'proofUnconfirmed');
 assert.throws(()=>view('bewijsmap',{bron:true,eisen:[{naam:'Bewijs'}]}),/invalid-widget-state/);
 assert.equal(view('overheid',{berichten:[{titel:'Brief',gelezen:false}]}).rows[0].status,'mailUnread');
});
