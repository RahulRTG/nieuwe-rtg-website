'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const os=require('node:os'),path=require('node:path'),{startServer,stop}=require('./helper');
function client(request=()=>{throw Error('unexpected request');}) {
 const window={addEventListener(){},removeEventListener(){},RTGModuleSDK:{define:(_,factory)=>factory}};
 vm.runInNewContext(fs.readFileSync('public/shared/interface/world-widget-data.js','utf8'),{window,AbortController});
 const data=window.RTGWidgetData,module=data.definition()({session:{unchanged:()=>true},request});
 return {data,module,read:id=>module.actions['desktop.widget.read'].run({id,fresh:true})};
}
test('Life leest eigen gewoonten begrensd, zonder redenen, historie of prestatiereeksen',()=>{
 const db={data:{}},api=require('../server/kern/gewoonten')({db,save(){throw Error('write');}}),f=client(),nu=new Date('2027-01-12T12:00:00Z');
 assert.deepEqual(api.gewoontenVan('a',nu,{overzicht:true}).gewoonten,[]);assert.deepEqual(db.data,{});
 db.data.gewoonten=Array.from({length:6},(_,i)=>({key:'a',naam:'Gewoonte '+i,status:'loopt',dagen:['2027-01-12'],waarom:'PRIVATE',reeksAan:true}));
 db.data.gewoonten.unshift({key:'b',naam:'Ander',dagen:[]},{key:'a',naam:'Gestopt',status:'weg',dagen:[]});
 const before=JSON.stringify(db.data),data=api.gewoontenVan('a',nu,{overzicht:true}),view=f.data.overview('life',data);
 assert.equal(data.gewoonten.length,4);assert.deepEqual(Object.keys(data.gewoonten[0]),['naam','vandaagGedaan']);
 assert.equal(view.rows.length,3);assert.equal(view.more,true);assert.equal(view.rows[0].status,'habitDone');assert.equal(view.context,'ownHabits');
 assert.equal(api.gewoontenVan('a',new Date('2027-01-13T12:00:00Z'),{overzicht:true}).gewoonten[0].vandaagGedaan,false);
 assert.equal(JSON.stringify(db.data),before);assert.equal(JSON.stringify(data).includes('PRIVATE'),false);
 db.data.gewoonten[2].dagen={};assert.throws(()=>api.gewoontenVan('a',nu,{overzicht:true}),/ongeldige leesvorm/);
 db.data.gewoonten={};assert.throws(()=>api.gewoontenVan('a',nu,{overzicht:true}),/verklaarde vorm/);f.module.destroy();
});
test('Rustpreview rekent verlopen standen uit zonder opslaan of persoonlijke notitie',()=>{
 const db={data:{}},opslag=require('../server/kern/veiligheid/opslag')({db}),api=require('../server/kern/veiligheid/rust')({opslag,save(){throw Error('write');}}),f=client();
 assert.deepEqual(api.rustStand('a',{overzicht:true}),{naam:'Rust',aan:false,tot:null});assert.deepEqual(db.data,{});
 db.data.veilig={rust:{a:{aan:true,stand:'werk',tot:new Date(Date.now()+3600000).toISOString(),notitie:'PRIVATE'},b:{aan:true,stand:'reis',tot:'2999-01-01'}}};
 const before=JSON.stringify(db.data),data=api.rustStand('a',{overzicht:true});
 assert.equal(data.naam,'Diep werk');assert.deepEqual(Object.keys(data),['naam','aan','tot']);assert.equal(f.data.overview('veilig-rust',{rust:data}).rows[0].status,'restOn');
 assert.equal(JSON.stringify(db.data),before);
 db.data.veilig.rust.a.tot='2000-01-01';const expired=JSON.stringify(db.data);
 assert.equal(api.rustStand('a',{overzicht:true}).aan,false);assert.equal(JSON.stringify(db.data),expired);
 assert.equal(api.rustStand('c',{overzicht:true}).aan,false);
 db.data.veilig.rust.a.tot='invalid';assert.throws(()=>api.rustStand('a',{overzicht:true}),/ongeldige leesvorm/);
 db.data.veilig.rust.a=null;assert.throws(()=>api.rustStand('a',{overzicht:true}),/ongeldige leesvorm/);
 db.data.veilig.rust=[];assert.throws(()=>api.rustStand('a',{overzicht:true}),/ongeldige leesvorm/);
 db.data.veilig=null;assert.throws(()=>api.rustStand('a',{overzicht:true}),/ongeldige leesvorm/);f.module.destroy();
});
test('Gewoonten en rust volgen de echte sessie; widgetinvoer kan geen eigenaar of mutatie kiezen',{timeout:90000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-widget-quiet-')),srv=await startServer({env:{RTG_AI_UIT:'1',RTG_DATA_DIR:dir}}),modules=[];
 async function post(url,body={},token){const r=await fetch(srv.base+url,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});const j=await r.json();if(!r.ok)throw Object.assign(Error(j.error||'request-failed'),{status:r.status});return j;}
 try {
  const register=name=>post('/api/auth/register',{name,email:name+Date.now()+'@widget.test',phone:'0612345678',password:'geheim123',geboortedatum:'1980-05-05',tier:'rtg'});
  const a=await register('eigen'),b=await register('ander'),calls=[];
  const own=client((path,body)=>{calls.push({path,body});return post(path,body,a.token);}),other=client((path,body)=>post(path,body,b.token)),guest=client(post);modules.push(own.module,other.module,guest.module);
  await post('/api/gewoonten/maak',{naam:'Even wandelen',waarom:'PRIVATE'},a.token);
  await post('/api/veiligheid/rust/aan',{stand:'werk',notitie:'PRIVATE',minuten:60},a.token);
  for(const id of ['life','veilig-rust']){
   const result=await own.read(id);assert.equal(JSON.stringify(result).includes('PRIVATE'),false);
   const resultOther=await other.read(id);assert.equal(JSON.stringify(resultOther).includes(id==='life'?'Even wandelen':'Diep werk'),false);
   await assert.rejects(guest.read(id),e=>e.status===401);
  }
  await own.module.actions['desktop.widget.read'].run({id:'life',fresh:true,body:{key:'ander',overzicht:false}});
  assert.ok(calls.every(c=>JSON.stringify(c.body)==='{"overzicht":true}'));
  const full=await post('/api/gewoonten',{},a.token);assert.equal(full.gewoonten[0].waarom,'PRIVATE');assert.equal(full.gewoonten[0].vandaagGedaan,false);
  assert.equal((await post('/api/veiligheid/rust',{},a.token)).rust.notitie,'PRIVATE');
 }finally{modules.forEach(m=>m.destroy());await stop(srv);fs.rmSync(dir,{recursive:true,force:true});}
});
