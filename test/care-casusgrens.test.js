'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const crypto=require('node:crypto');
function wereld(){
 let geldig=true,saves=0,metingen=0;const meldingen=[];
 const aanbieders=[{id:'a',supplierCode:'A',soort:'kliniek',naam:'Synthetische kliniek',
   behandelaars:[{id:'p',lid:7,naam:'Testprofessional'}]},
   {id:'w',supplierCode:'W',soort:'spa',naam:'Synthetische spa',behandelaars:[]}];
 const rij={id:'b',ref:'MEDISCH',aanbiederId:'a',key:'subject-1',behandelaarId:'p',soort:'medisch',
   datum:'2000-01-01',tijd:'10:00',paid:true,status:'geboekt',behandelingNaam:'Synthetische behandeling'};
 const db={data:{careAanbieders:aanbieders,careBoekingen:[rij],careIntake:[]}};
 const persoonseis={persoonVanActor:a=>({key:'lid-'+a.lid}),heeftStuk:()=>({ok:geldig})};
 const care=require('../server/kern/care')({db,save:()=>{saves++;},crypto,schoon:String,
   notify:(...x)=>meldingen.push(x),zorgVoor:()=>null,zorgMee:()=>null,persoonseis,
   metingVanBehandelaar:()=>{metingen++;return {ok:true,onderwerp:'slaap'};}});
 return {care,db,rij,meldingen,intrekken:()=>{geldig=false;},tellers:()=>({saves,metingen})};
}
test('medische agenda en gemiste afspraken zijn casusgebonden, niet alleen organisatiegebonden',()=>{
 const w=wereld();for(const actor of [undefined,{manager:true},{lid:8,manager:true}]){
  assert.deepEqual(w.care.careAgenda('A','2000-01-01',actor).afspraken,[]);
 }
 assert.equal(w.care.careAgenda('A','2000-01-01',{lid:7}).afspraken.length,1);
 w.rij.status='nietVerschenen';
 assert.equal(w.care.careGemist('A',{lid:8}).aantal,0);
 assert.equal(w.care.careGemist('A',{lid:7}).aantal,1);
 assert.equal(w.care.careGemist('W',{lid:7}).aantal,0);
 w.intrekken();assert.equal(w.care.careGemist('A',{lid:7}).aantal,0);
});
test('onbevoegd afronden of gemist markeren verandert niets en stuurt geen melding',()=>{
 for(const actor of [undefined,{manager:true},{lid:8},{lid:7}]){
  const w=wereld();if(actor?.lid===7)w.intrekken();
  assert.equal(w.care.careAfronden('A','MEDISCH',actor).status,403);
  assert.equal(w.care.careNietVerschenen('A',{ref:'MEDISCH'},actor).status,403);
  assert.equal(w.rij.status,'geboekt');assert.deepEqual(w.tellers(),{saves:0,metingen:0});
  assert.equal(w.meldingen.length,0);
 }
});
test('toegewezen actuele professional mag afronden en gemist registreren, andere organisatie niet',()=>{
 const w=wereld();assert.equal(w.care.careAfronden('W','MEDISCH',{lid:7}).status,404);
 assert.equal(w.care.careAfronden('A','MEDISCH',{lid:7}).ok,true);
 const v=wereld();assert.equal(v.care.careNietVerschenen('A',{ref:'MEDISCH'},{lid:7}).ok,true);
 assert.equal(v.rij.status,'nietVerschenen');
});
test('wellnessadministratie houdt bestaande leveranciersrechten',()=>{
 const w=wereld();Object.assign(w.rij,{aanbiederId:'w',soort:'wellness'});
 assert.equal(w.care.careAgenda('W','2000-01-01',{manager:true}).afspraken.length,1);
 assert.equal(w.care.careAfronden('W','MEDISCH',{manager:true}).ok,true);
});
test('alle leveranciersroutes gebruiken de sessieactor, nooit een actor uit de body',async()=>{
 const handlers=new Map(),calls=[];const actor={lid:7};
 const kern={app:{post:(path,...f)=>handlers.set(path,f.at(-1))},supplierAuth(){},sseToSupplier(){},logActivity(){},managerOnly:()=>true,careUitval:{}};
 for(const naam of ['careAgenda','careAfronden','careVastleg','nietVerschenen','gemist','terug'])
  (naam.startsWith('care')?kern:kern.careUitval)[naam]=(...args)=>{calls.push({naam,args});return {ok:true};};
 require('../server/routes/supplier/care')(kern);
 /* de termijn is een instelling van de zaak en leest geen afspraak: geen casus, dus geen actor */
 handlers.delete('/api/supplier/care/termijn');
 for(const [path,f] of handlers){
  await f({supplier:{code:'A'},actor,body:{ref:'x',datum:'2000-01-01',actor:{lid:999}}},{json(){},status(){return this;}});
  const c=calls.at(-1);assert.equal(c.args.at(-1),actor,path);
 }
});
