'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {startServer,stop}=require('./helper');
test('gezinswidgets gebruiken hun eigen GET- en POST-poorten zonder ledencredentials', {timeout:90000}, async()=>{
 const srv=await startServer({env:{RTG_AI_UIT:'1'}});let module;
 async function post(url,body){const r=await fetch(srv.base+url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const j=await r.json();assert.equal(r.status,200,JSON.stringify(j));return j;}
 try {
  const a=await post('/api/foundation/gezin/maak',{gezinsnaam:'Widget gezin A',naam:'Ouder A',pin:'1234'});
  const b=await post('/api/foundation/gezin/maak',{gezinsnaam:'Widget gezin B',naam:'Ouder B',pin:'2345'});
  await post('/api/foundation/gezin/klus',{code:a.code,token:a.token,titel:'Eigen tafel dekken',sterren:2});
  await post('/api/foundation/gezin/droom/maak',{code:a.code,token:a.token,tekst:'Samen leren tekenen'});
  await post('/api/foundation/gezin/spaardoel/maak',{code:a.code,token:a.token,naam:'Een eigen fiets',doel:100});
  await post('/api/foundation/gezin/verjaardag/persoon',{code:a.code,token:a.token,naam:'Jarige A',dag:1,maand:4});
  await post('/api/rtf/tiener/toets-maak',{code:a.code,token:a.token,vak:'Eigen wiskunde',wat:'Breuken',datum:'2099-01-01'});
  await post('/api/rtf/baby/entry-maak',{code:a.code,token:a.token,tekst:'Eigen eerste stapjes'});
  let current={code:a.code,token:a.token,profiel:{id:'ouder-a',rol:'ouder'}}, calls=[];
  const window={Sessie:{huidig:()=>current},addEventListener(){},removeEventListener(){},RTGModuleSDK:{define:(_,factory)=>factory},
   fetch:(url,opts)=>{calls.push({url,method:opts.method});return fetch(srv.base+url,opts);}};
  vm.runInNewContext(fs.readFileSync('public/shared/interface/world-widget-data.js','utf8'),{window,AbortController});
  const data=window.RTGWidgetData;
  module=data.definition()({session:{unchanged:()=>false},request:()=>{throw Error('member request forbidden');},services:{familyRequest:data.familyRequest}});
  const read=id=>module.actions['desktop.widget.read'].run({id,fresh:true});
  for(const [id,title] of [['foundation-klusjes','Eigen tafel dekken'],['foundation-dromen','Samen leren tekenen'],['foundation-geld','Een eigen fiets'],['foundation-verjaardagen','Jarige A']]){
   const response=await read(id);assert.equal(data.overview(id,response).rows[0].title,title);
  }
  assert.ok(Array.isArray(data.overview('foundation-bieb',await read('foundation-bieb')).rows));
  assert.equal(calls.filter(c=>c.method==='GET').length,4);
  for(const id of ['foundation-mijnbanden','foundation-vrienden','foundation-schoolbieb','foundation-beroepen','foundation-geloofbieb','foundation-projecten','foundation-overhoren','foundation-keuken','foundation-ochtend','foundation-zakgeld']) {
    assert.ok(Array.isArray(data.overview(id,await read(id)).rows),id);
  }
  assert.equal(data.overview('foundation-toetsen',await read('foundation-toetsen')).rows[0].title,'Eigen wiskunde');
  assert.match(data.overview('foundation-babyboek',await read('foundation-babyboek')).rows[0].detail,/Eigen eerste stapjes/);
  assert.ok(calls.every(c=>!c.url.includes(a.token)),'profieltoken reist niet in de URL');
  await assert.rejects(data.familyRequest('/api/foundation/gezin/klus',{}),/unknown-family-source/);
  current={code:b.code,token:b.token,profiel:{id:'ouder-b',rol:'ouder'}};
  assert.equal(data.overview('foundation-klusjes',await read('foundation-klusjes')).rows.length,0);
  for(const id of ['foundation-toetsen','foundation-babyboek'])assert.equal(data.overview(id,await read(id)).rows.length,0);
  current={code:a.code,token:b.token,profiel:{id:'ouder-b',rol:'ouder'}};
  await assert.rejects(read('foundation-klusjes'),e=>[401,403].includes(e.status));
  current=null;await assert.rejects(read('foundation-bieb'),e=>e.status===401);
 }finally{if(module)module.destroy();await stop(srv);}
});
