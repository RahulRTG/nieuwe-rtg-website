'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function projections(){const window={};vm.runInNewContext(fs.readFileSync('public/shared/interface/world-widget-data.js','utf8'),{window});return window.RTGWidgetData;}
test('App Store previews maken geen opslag, keuring of publicatie en behouden eigenaarschap',()=>{
 const db={data:{}},S=require('../server/kern/appstore/staat')({db}),forbidden=()=>{throw Error('preview mag geen volledige versie of uitgeversdossier openen');};
 const queue=require('../server/kern/appstore/beoordelingsbeeld')({S,app:forbidden,versie:forbidden,publiekV:forbidden});
 const publisher=require('../server/kern/appstore/vervolg').maakUitgeverij({S,norm:s=>String(s).toUpperCase(),uitgever:forbidden,publiekU:forbidden,publiekV:forbidden,versie:forbidden});
 assert.deepEqual(queue.wachtrij({overzicht:true}),[]);assert.deepEqual(publisher.mijnUitgeverij('A',{overzicht:true}).apps,[]);assert.deepEqual(db.data,{});
 db.data.appstore={apps:{eigen:{org:'A',naam:'Eigen app',categorie:'leven',live:null},ander:{org:'B',naam:'Andere app',categorie:'werk'}},versies:{wacht:{manifest:{naam:'Wacht op beoordeling',versie:'1.0'},status:'wacht-op-mens',at:'2027-01-01'},live:{manifest:{naam:'Al gepubliceerd'},status:'gepubliceerd'}}};
 const before=JSON.stringify(db.data),data=projections();
 const preview=data.overview('appstore-kantoor',{inzendingen:queue.wachtrij({overzicht:true}),let:'Wacht op een mens'});
 assert.equal(preview.rows.length,1);assert.equal(preview.rows[0].title,'Wacht op beoordeling');assert.match(preview.rows[0].detail,/wacht-op-mens/);
 const own=data.overview('appstore-uitgever',publisher.mijnUitgeverij('a',{overzicht:true}));assert.equal(own.rows.length,1);assert.equal(own.rows[0].title,'Eigen app');
 assert.equal(JSON.stringify(db.data),before);assert.equal(db.data.appstore.apps.eigen.live,null);
 db.data.appstore.versies=[];assert.throws(()=>queue.wachtrij({overzicht:true}),/ongeldige leesvorm/);
});
test('uitgeverspreview gebruikt uitsluitend de actieve organisatie achter de zakelijke sessie',async()=>{
 const routes={},calls=[],supplierAuth=()=>{};let active=true,exists=true;
 require('../server/routes/appstore/uitgever')({app:{post:(p,...h)=>routes[p]=h},supplierAuth,
  tenant:{register:{vanZaak:code=>{assert.equal(code,'EIGEN');return exists?{org:'ORG-EIGEN',naam:'Eigen organisatie',actief:active}:null;}}},
  appstore:{mijnUitgeverij:(org,options)=>{calls.push({org,options});return {apps:[]};}}});
 async function read(){let status=200,body;const h=routes['/api/appstore/uitgever'];assert.equal(h[0],supplierAuth);
  await h.at(-1)({supplier:{code:'EIGEN'},body:{org:'ORG-ANDER',overzicht:true}},{status(n){status=n;return this;},json:j=>body=j});return {status,body};}
 assert.equal((await read()).status,200);assert.equal(calls[0].org,'ORG-EIGEN');assert.equal(calls[0].options.overzicht,true);
 active=false;assert.equal((await read()).status,403);exists=false;assert.equal((await read()).status,409);assert.equal(calls.length,1);
});
