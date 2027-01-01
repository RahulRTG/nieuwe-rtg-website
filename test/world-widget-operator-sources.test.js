'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {startServer,stop}=require('./helper');
function client(base,token){
 const window={localStorage:{getItem:k=>k==='rtg_sup_token'?token:null},addEventListener(){},removeEventListener(){},RTGModuleSDK:{define:(_,factory)=>factory},fetch:(url,opts)=>fetch(base+url,opts)};
 const sandbox={window,AbortController};for(const file of ['workspace-session.js','world-widget-data.js'])vm.runInNewContext(fs.readFileSync('public/shared/interface/'+file,'utf8'),sandbox);
 const data=window.RTGWidgetData,module=data.definition()({session:{unchanged:()=>false},request:()=>{throw Error('member request forbidden');}});
 return {data,module,read:id=>module.actions['desktop.widget.read'].run({id,fresh:true,code:'ANDER'})};
}
test('OV-preview leest alleen eigen bestaande lijnen zonder seed, voertuigposities of reizigers',()=>{
 const no=()=>{throw Error('ongevraagde bron of seed');},api=require('../server/kern/ov/overzicht')({data:no,ensureOv:no});
 const zaak={code:'A',lijnen:Array.from({length:6},(_,i)=>({naam:'Eigen lijn '+i,soort:'bus',haltes:[{naam:'Privé'}],tarief:{basis:123}}))},before=JSON.stringify(zaak),f=client('',null);
 const data=api(zaak,{overzicht:true});assert.equal(data.lijnen.length,4);assert.deepEqual(Object.keys(data.lijnen[0]),['naam','soort']);
 for(const id of ['ovcontrol','ovdienst','ovroutes']){const view=f.data.overview(id,data);assert.equal(view.rows.length,3);assert.equal(view.more,true);assert.equal(view.context,'operatorLines');}
 assert.equal(JSON.stringify(zaak),before);assert.deepEqual(api({code:'B'},{overzicht:true}).lijnen,[]);
 assert.throws(()=>api({lijnen:null},{overzicht:true}),/ongeldige leesvorm/);f.module.destroy();
});
test('Sportclubpreview leest teammetadata zonder spelers, trainers of demo-inrichting',()=>{
 const db={data:{}},no=()=>{throw Error('write or seed');},api=require('../server/kern/sportclub/sportief')({db,seed:no,club:no}),f=client('',null);
 assert.deepEqual(api.teams('A',{overzicht:true}).teams,[]);assert.deepEqual(db.data,{});
 db.data.sportclubs={A:{teams:[{naam:'Eigen team',categorie:'senioren',competitie:'Regio',trainer:'PRIVATE',spelers:['SECRET']}]},B:{teams:[{naam:'Ander team'}]}};
 const before=JSON.stringify(db.data),data=api.teams('A',{overzicht:true}),view=f.data.overview('sportclub',data);
 assert.equal(view.rows[0].title,'Eigen team');assert.equal(view.context,'clubTeams');assert.deepEqual(Object.keys(data.teams[0]),['naam','categorie','competitie']);assert.equal(JSON.stringify(db.data),before);
 db.data.sportclubs.A=null;assert.throws(()=>api.teams('A',{overzicht:true}),/ongeldige leesvorm/);f.module.destroy();
});
test('OV- en clubwidgets gebruiken echte zaaksessies en behouden de genrepoort',{timeout:90000},async()=>{
 const srv=await startServer({env:{RTG_AI_UIT:'1'}}),modules=[];
 async function post(url,body={},token){const r=await fetch(srv.base+url,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});return {status:r.status,...await r.json()};}
 try {
  async function login(code){const roster=await post('/api/supplier/roster',{code}),manager=roster.staff.find(x=>x.role==='manager');const login=await post('/api/supplier/login',{code,staffId:manager.id,pin:'1234'});assert.equal(login.status,200);return login.token;}
  const transit=client(srv.base,await login('TRANSIT')),clubToken=await login('FCRTG'),club=client(srv.base,clubToken),guest=client(srv.base,null);modules.push(transit.module,club.module,guest.module);
  await post('/api/sport/team/maak',{naam:'Eigen widgetteam',categorie:'senioren'},clubToken);
  for(const id of ['ovcontrol','ovdienst','ovroutes']){
   const first=await transit.read(id),again=await transit.read(id);delete first.widgetReadAt;delete again.widgetReadAt;assert.deepEqual(first,again);
   assert.ok(transit.data.overview(id,first).rows.length>0);
   await assert.rejects(club.read(id),e=>e.status===403);await assert.rejects(guest.read(id),e=>e.status===401);
  }
  assert.equal(club.data.overview('sportclub',await club.read('sportclub')).rows[0].title,'Eigen widgetteam');
  await assert.rejects(transit.read('sportclub'),e=>e.status===403);await assert.rejects(guest.read('sportclub'),e=>e.status===401);
 }finally{modules.forEach(m=>m.destroy());await stop(srv);}
});
