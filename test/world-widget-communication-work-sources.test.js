/* Communicatie en werkvloer: minimale projecties, zonder deelname of bediening. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const no=()=>{throw Error('unexpected write or operation');};
test('Meetpreview toont alleen eigen en expliciet uitgenodigde recente kamers zonder migratie of deelcode',()=>{
 const db={data:{}},api=require('../server/kern/meet').maakMeet({db,save:no,bewerkCollectie:no,crypto,codenaamVan:k=>'naam-'+k});
 assert.deepEqual(api.meetMijn('a',{overzicht:true}).kamers,[]);assert.deepEqual(db.data,{});
 const at=new Date().toISOString();db.data.meetKamers=[{host:'a',titel:'Eigen',laatst:at,code:'PRIVATE',aanwezig:[{codenaam:'PRIVATE'}]},
  {host:'b',wieMag:['naam-a'],titel:'Uitgenodigd',laatst:at},{host:'b',titel:'Verborgen',laatst:at},
  {host:'a',titel:'Gesloten',gesloten_at:at,laatst:at},{host:'a',titel:'Oud',laatst:'2000-01-01'}];
 const before=JSON.stringify(db.data),r=api.meetMijn('a',{overzicht:true});assert.deepEqual(r.kamers.map(k=>k.titel),['Eigen','Uitgenodigd']);assert.equal(JSON.stringify(r).includes('PRIVATE'),false);assert.equal(JSON.stringify(db.data),before);
 db.data.meetKamers={};assert.throws(()=>api.meetMijn('a',{overzicht:true}),/verklaarde vorm/);
});
test('Servicepreview berekent gemiste oproepen zonder deelnemers, machtigingen of schrijfbijwerkingen',()=>{
 const db={data:{}},api=require('../server/kern/service/gesprek')({db,save:no,bewerkCollectie:no});
 assert.deepEqual(api.mijne('a',{overzicht:true}),[]);assert.deepEqual(db.data,{});
 db.data.serviceGesprekken=[{melder:'a',zaak:'SUP-1',at:'2000-01-01',status:'rinkelt',mens:'PRIVATE',video:true},{melder:'b',zaak:'ANDER',status:'bezig'}];
 const before=JSON.stringify(db.data),r=api.mijne('a',{overzicht:true});assert.deepEqual(r,[{zaak:'SUP-1',status:'gemist',at:'2000-01-01'}]);assert.equal(JSON.stringify(db.data),before);
});
test('Eye toont alleen namen van aangeleerde spullen van de huidige zaak',()=>{
 const db={data:{}},api=require('../server/kern/oog').maakOog({db,save:no}),s={code:'a'};
 assert.deepEqual(api.oogSpullen(s,{overzicht:true}),[]);assert.deepEqual(db.data,{});
 db.data.oogSpullen={a:Array.from({length:6},(_,i)=>({naam:'Spul '+i,sig:[1,2],door:'PRIVATE'})),b:[{naam:'Andere zaak'}]};
 const before=JSON.stringify(db.data),r=api.oogSpullen(s,{overzicht:true});assert.equal(r.length,4);assert.deepEqual(Object.keys(r[0]),['naam']);assert.equal(JSON.stringify(db.data),before);
 db.data.oogSpullen.a=null;assert.throws(()=>api.oogSpullen(s,{overzicht:true}),/ongeldige leesvorm/);
});
test('Chauffeurpreview behoudt vervoerdersgrens en laat reizigers, posities en voertuigbronnen weg',()=>{
 const rows=[{vervoerder:'a',ref:'R-1',status:'rijdt',reiziger:'PRIVATE',positie:{lat:1}},{vervoerder:'b',ref:'R-2',status:'rijdt'}, {vervoerder:'a',ref:'R-3',status:'voltooid'}],before=JSON.stringify(rows);
 const api=require('../server/kern/mobiliteit/dispatch')({opdrachtenVanVervoerder:code=>rows.filter(o=>o.vervoerder===code),opdrachtenOpen:()=>[],opslag:{vreemd:{leveranciers:()=>[]}},assetsVan:no,wachtOpAkkoord:()=>false});
 assert.deepEqual(api.dispatchBeeld('a',{chauffeurOverzicht:true}).lopend,[{ref:'R-1',status:'rijdt'}]);assert.deepEqual(api.dispatchBeeld('b',{chauffeurOverzicht:true}).lopend,[{ref:'R-2',status:'rijdt'}]);assert.equal(JSON.stringify(rows),before);
});
