'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {startServer,stop}=require('./helper');
const no=()=>{throw Error('read must not write or finish');};
test('Spelpreview hergebruikt de bewaartermijn zonder opruiming, beurtwisseling of uitnodigingsantwoord',()=>{
 const db={data:{}},{S}=require('../server/kern/spellen/opslag')({db});
 const preview=require('../server/kern/spellen/lobby-overzicht'),{vervallen}=require('../server/kern/spellen/opruimen');
 const ctx={S,SOORTEN:{schaak:'Schaken',quiz:'Quiz',reactie:'Reactie'},klok:{vervalMs:()=>30*864e5}};
 assert.deepEqual(preview(ctx,'a',{}).potjes,[]);assert.deepEqual(db.data,{});
 const at=new Date().toISOString();db.data.spellen={potjes:{
  a:{soort:'schaak',spelers:['a','b'],uitgenodigd:[],status:'bezig',at,geheim:'PRIVATE'},
  b:{soort:'quiz',spelers:['b'],uitgenodigd:['a'],status:'wacht',at},
  c:{soort:'reactie',spelers:['b'],uitgenodigd:['c'],status:'wacht',at},
  d:{soort:'schaak',spelers:['a'],uitgenodigd:[],status:'wacht',at:'2000-01-01'},
  e:{soort:'schaak',spelers:['a','b'],uitgenodigd:[],status:'klaar',at}}};
 const before=JSON.stringify(db.data);assert.deepEqual(preview(ctx,'a',{}).potjes,[{naam:'Schaken',status:'bezig'},{naam:'Quiz',status:'uitgenodigd'}]);
 assert.deepEqual(preview(ctx,'a',{soorten:['quiz']}).potjes,[{naam:'Quiz',status:'uitgenodigd'}]);assert.deepEqual(preview(ctx,'a',{soorten:['reactie']}).potjes,[]);
 assert.equal(vervallen({status:'wacht',at},Date.now(),ctx.klok.vervalMs),false);assert.equal(vervallen({status:'bezig',at:'2000-01-01'},Date.now(),ctx.klok.vervalMs),true);
 assert.equal(JSON.stringify(db.data),before);db.data.spellen.potjes=[];assert.throws(()=>preview(ctx,'a',{}),/ongeldige leesvorm/);
});
test('Kwestiepreview volgt ook eigen volgersrechten zonder terugkoppeling als gezien te markeren',()=>{
 const rows={a:{inbrenger:'a',onderwerp:'Eigen kwestie',at:'2027-01-01',rondes:[{stand:'open'}],tijdlijn:['PRIVATE']},b:{inbrenger:'b',volgers:['a'],onderwerp:'Gevolgd',at:'2027-01-02',rondes:[{stand:'gesloten'}]},c:{inbrenger:'c',onderwerp:'Verborgen',rondes:[]}};
 const api=require('../server/kern/democratie/lid').maakLid({kaart:no,kijk:()=>rows,koppeling:{nummersVan:k=>k==='user-a'?['a']:[]},ontvangersVan:k=>[k.inbrenger,...(k.volgers||[])],publiek:no});
 const before=JSON.stringify(rows);assert.deepEqual(api.mijn('user-a',{overzicht:true}).kwesties,[{onderwerp:'Gevolgd',stand:'gesloten'},{onderwerp:'Eigen kwestie',stand:'open'}]);assert.deepEqual(api.mijn('user-b',{overzicht:true}).kwesties,[]);assert.equal(JSON.stringify(rows),before);
});
test('Leden- en gezinswidget gebruiken de bestaande spelpoort en vaste filters',{timeout:90000},async()=>{
 const srv=await startServer({env:{RTG_AI_UIT:'1'}});let module;
 async function post(url,body={},token){const r=await fetch(srv.base+url,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});const j=await r.json();if(!r.ok)throw Object.assign(Error(j.error||'request'),{status:r.status});return j;}
 try{
  const a=await post('/api/auth/register',{name:'Widget eigenaar',email:'spellen'+Date.now()+'@test.example',phone:'0612345678',password:'geheim123',geboortedatum:'1980-05-05'});
  const g=await post('/api/foundation/gezin/maak',{gezinsnaam:'Spelgezin',naam:'Ouder',pin:'1234'});
  let current={code:g.code,token:g.token,profiel:{id:'ouder',rol:'ouder'}},calls=[];
  const window={Sessie:{huidig:()=>current},addEventListener(){},removeEventListener(){},RTGModuleSDK:{define:(_,factory)=>factory},fetch:(url,opts)=>{calls.push(JSON.parse(opts.body));return fetch(srv.base+url,opts);}};
  vm.runInNewContext(fs.readFileSync('public/shared/interface/world-widget-data.js','utf8'),{window,AbortController});
  const data=window.RTGWidgetData;module=data.definition()({session:{unchanged:()=>true},request:(url,b)=>post(url,b,a.token),services:{familyRequest:data.familyRequest}});
  for(const id of ['spelen','foundation-arena','foundation-societeit','spelen-pas-foundation-open-magnaat']){
   const r=await module.actions['desktop.widget.read'].run({id,fresh:true,body:{overzicht:false,soorten:['proost']}});assert.deepEqual([...data.overview(id,r).rows],[]);
  }
  assert.deepEqual(calls.map(c=>c.soorten),[['flits','reactie','geheugen'],['quiz','schat','orde'],['magnaat']]);assert.ok(calls.every(c=>c.overzicht===true));
  await post('/api/foundation/markt/plaats',{code:g.code,token:g.token,titel:'Eigen fiets',beschrijving:'Een goede stadsfiets',akkoord:true,prijs:80});
  const market=await module.actions['desktop.widget.read'].run({id:'foundation-markt',fresh:true});
  assert.equal(data.overview('foundation-markt',market).rows[0].title,'Eigen fiets');assert.equal('postvak' in market,false);
  current=null;await assert.rejects(module.actions['desktop.widget.read'].run({id:'foundation-arena',fresh:true}),e=>e.status===401);
  await post('/api/ik/zet',{aanhef:'Beste',voornaamwoord:'die/diens'},a.token);
  const prefs=await module.actions['desktop.widget.read'].run({id:'ik',fresh:true});assert.ok(data.overview('ik',prefs).rows.some(x=>x.title==='Aanhef'&&x.detail==='Beste'));assert.equal('geloof' in prefs,false);assert.equal('fase' in prefs,false);
  await post('/api/member/democratie/kwestie/inbreng',{onderwerp:'De oversteek bij de school is onveilig',gebied:'PRIVATE-GEBIED'},a.token);
  const issue=await module.actions['desktop.widget.read'].run({id:'foundation-kwesties',fresh:true});assert.equal(data.overview('foundation-kwesties',issue).rows[0].title,'De oversteek bij de school is onveilig');assert.equal(JSON.stringify(issue).includes('PRIVATE-GEBIED'),false);
 }finally{if(module)module.destroy();await stop(srv);}
});
