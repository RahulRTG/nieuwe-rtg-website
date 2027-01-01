'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function projections(){const window={};vm.runInNewContext(fs.readFileSync('public/shared/interface/world-widget-data.js','utf8'),{window});return window.RTGWidgetData;}
test('vervoerwidgets lezen zonder opslag, voertuigbeoordeling of inzetbesluit',()=>{
 const db={data:{}},writes=[],ctx={db,save:()=>writes.push(1),schoon:(s,n)=>String(s||'').slice(0,n),nu:()=> '2027-01-03T10:00:00Z',
  opslag:require('../server/kern/mobiliteit/opslag')({db}),findSupplier:code=>({code,name:code}),co2Van:()=>({gram:0}),
  modAan:()=>{throw Error('metadata vraagt geen modulebeoordeling');}};
 for(const name of ['assets','opdracht','zakelijk','dispatch'])Object.assign(ctx,require('../server/kern/mobiliteit/'+name)(ctx));
 assert.deepEqual(ctx.assetLijst('A',{overzicht:true}).assets,[]);
 assert.deepEqual(ctx.dispatchBeeld('A',{overzicht:true}).open,[]);
 assert.deepEqual(ctx.zakelijkOverzicht('A').ritten,[]);assert.deepEqual(db.data,{});
 db.data.suppliers=[{code:'A',city:'Antibes'},{code:'B',city:'Nice'}];
 const trip=(ref,vervoerder,stad,extra={})=>({ref,vervoerder,stad,organisatie:vervoerder,van:{label:'Station'},naar:{label:'Hotel'},status:'aangevraagd',gemaakt:'2027-01-03T09:00:00Z',...extra});
 db.data.mobOpdrachten=[trip('eigen','A','Antibes'),trip('ander','B','Nice'),trip('markt',null,'Antibes'),trip('andere-stad',null,'Nice'),trip('akkoord','A','Antibes',{goedkeuring:{status:'wacht'}})];
 db.data.mobAssets=[{id:'a',vervoerder:'A',naam:'Eigen auto',categorie:'taxi',registratie:'AA'}, {id:'b',vervoerder:'B',naam:'Andere auto',categorie:'taxi'}];
 const before=JSON.stringify(db.data),data=projections();
 const dispatch=data.overview('dispatch',ctx.dispatchBeeld('A',{overzicht:true}));
 assert.deepEqual(Array.from(dispatch.rows,x=>x.title),['eigen','markt']);
 const assets=data.overview('voertuig',ctx.assetLijst('A',{overzicht:true}));assert.equal(assets.rows[0].title,'Eigen auto');assert.equal(assets.rows.length,1);
 const business=data.overview('zakelijk',ctx.zakelijkOverzicht('A'));assert.deepEqual(Array.from(business.rows,x=>x.title),['eigen','akkoord']);
 assert.equal(JSON.stringify(db.data),before);assert.deepEqual(writes,[]);
 db.data.mobOpdrachten={};assert.throws(()=>ctx.zakelijkOverzicht('A'),/ongeldige leesvorm/);
});
test('vervoerpreview laat organisatiewisseling en leidinggevendenrechten bij de bestaande poorten',()=>{
 const routes={},calls=[];
 const supplierAuth=()=>{},managerOnly=(req,res)=>{if(req.actor.manager)return true;res.status(403).json({error:'Alleen leiding'});return false;};
 require('../server/routes/mobiliteit/werkkant')({app:{post:(p,...handlers)=>routes[p]=handlers},supplierAuth,managerOnly,
  accounts:{listStaff:()=>{throw Error('geen personeelslijst voor preview');}},
  mobiliteitLid:{},mobiliteitKantoor:{},mobiliteitZaak:{assetLijst:(code,where)=>{calls.push({code,where});return {ok:true,assets:[]};},dispatchBeeld:(code,where)=>{calls.push({code,where});return {ok:true,open:[]};},zakelijkOverzicht:code=>{calls.push({code});return {ok:true,ritten:[]};}}},
  {stuur:(res,data)=>res.json(data)});
 function run(path,manager){let status=200,result;const handlers=routes[path];assert.equal(handlers[0],supplierAuth);
  handlers.at(-1)({supplier:{code:'EIGEN'},actor:{manager},body:{overzicht:true,vervoerder:'ANDER',organisatie:'ANDER'}},{status(n){status=n;return this;},json:j=>result=j});return {status,result};}
 assert.equal(run('/api/supplier/mob/vloot',true).status,200);assert.equal(run('/api/supplier/mob/dispatch',false).status,200);
 assert.equal(run('/api/supplier/mob/zakelijk',false).status,403);assert.equal(calls.length,2);
 assert.equal(run('/api/supplier/mob/zakelijk',true).status,200);assert.ok(calls.every(c=>c.code==='EIGEN'));
 assert.equal(calls[0].where.overzicht,true);assert.equal(calls[1].where.overzicht,true);
});
