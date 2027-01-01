'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const no=()=>{throw Error('preview must not write');};
test('Genootschappreview toont uitsluitend eigen lidmaatschappen zonder leden of uitnodigingen te openen',()=>{
 const db={data:{}},api=require('../server/kern/genootschap')({db,save:no});
 assert.deepEqual(api.mijn({key:'a'},{overzicht:true}).groepen,[]);assert.deepEqual(db.data,{});
 db.data.genootschap={groepen:Array.from({length:6},(_,i)=>({naam:'Groep '+i,soort:'geheim',leden:[{key:'a',rol:'lid'}],regels:'PRIVATE'})).concat([{naam:'Anders',leden:[{key:'b',rol:'beheerder'}],uitnodigingen:['a']}])};
 const before=JSON.stringify(db.data),r=api.mijn({key:'a'},{overzicht:true});assert.equal(r.groepen.length,4);assert.deepEqual(r.groepen[0],{naam:'Groep 0',soort:'geheim',rol:'lid'});assert.equal(JSON.stringify(r).includes('PRIVATE'),false);assert.equal(JSON.stringify(db.data),before);
 db.data.genootschap.groepen={};assert.throws(()=>api.mijn({key:'a'},{overzicht:true}),/ongeldige leesvorm/);
});
test('Concernpreview gebruikt dezelfde gedateerde feiten zonder opslag, bevoegdheid of registratie te verzinnen',()=>{
 const db={data:{}},api=require('../server/kern/concern')({db,save:no,crypto,vandaag:()=> '2027-01-10'});
 assert.deepEqual(api.entiteitOverzicht('a').entiteiten,[]);assert.deepEqual(db.data,{});
 db.data.concern={entiteiten:{a:{id:'a',eigenaar:'a',land:'NL'},b:{id:'b',eigenaar:'b',land:'BE'}},feiten:[
  {entiteit:'a',soort:'naam',waarde:'Eigen bedrijf',van:'2027-01-01',tot:null},
  {entiteit:'a',soort:'naam',waarde:'Toekomst',van:'2028-01-01',tot:null},
  {entiteit:'a',soort:'registratie',waarde:'PRIVATE',van:'2027-01-01',tot:null},
  {entiteit:'b',soort:'naam',waarde:'Ander bedrijf',van:'2027-01-01',tot:null}]};
 const before=JSON.stringify(db.data),r=api.entiteitOverzicht('a');assert.deepEqual(r.entiteiten,[{naam:'Eigen bedrijf',land:'NL',rechtsvorm:null}]);assert.equal(JSON.stringify(db.data),before);assert.equal(JSON.stringify(r).includes('PRIVATE'),false);
 db.data.concern.feiten={};assert.throws(()=>api.entiteitOverzicht('a'),/ongeldige leestak/);
});
test('Neigingpreview behoudt grond en weigering en laat opruiming aan de eigenaar',()=>{
 const db={data:{}},deps={db,crypto,save(){},nu:()=> '2027-01-01T00:00:00Z'},bewaren=require('../server/kern/neiging/bewaren')(deps);
 const api=require('../server/kern/neiging/geheugen')({neiging:bewaren});assert.deepEqual(api.geheugen('a',{overzicht:true}).neigingen,[]);assert.deepEqual(db.data,{});
 bewaren.bewaarNeiging('a',{onderwerp:'reizen',grond:'gezegd'});const n=bewaren.bewaarNeiging('a',{onderwerp:'drukte',grond:'afgeleid'}).neiging;bewaren.nietVoor('a',n.id,'tonen');bewaren.bewaarNeiging('b',{onderwerp:'PRIVATE',grond:'gezegd'});
 const actor=require('../server/kern/neiging/opslag')({db,crypto}).actor('a');db.data.neigingen.perActor[actor].push({...db.data.neigingen.perActor[actor][0],onderwerp:'verlopen',vervalt:'2000-01-01'});
 const before=JSON.stringify(db.data),r=api.geheugen('a',{overzicht:true});assert.equal(r.neigingen.length,2);assert.equal(r.neigingen.find(x=>x.onderwerp==='drukte').telt,false);assert.equal(JSON.stringify(r).includes('PRIVATE'),false);assert.equal(JSON.stringify(db.data),before);assert.match(r.uitleg,/geen vastgestelde feiten/);
 db.data.neigingen.perActor[actor]={};assert.throws(()=>api.geheugen('a',{overzicht:true}),/ongeldige actorlijst/);
});
test('Marktpreview bewaart de volledige verkopersidentiteit en laat chats en verwijderde advertenties buiten beeld',()=>{
 const db={data:{}},api=require('../server/kern/markt').maakMarkt({db,save:no,crypto}),seller={soort:'rtf',id:'gezin:ouder'};
 assert.deepEqual(api.mijn(seller,{overzicht:true}),[]);assert.deepEqual(db.data,{});
 const ad=(soort,id,titel)=>({verkoper:{soort,id},titel,status:'te-koop',beschrijving:'PRIVATE'});
 db.data.markt={ads:[ad('rtf','gezin:ouder','Eigen'),ad('rtf','ander:ouder','Ander'),ad('zaak','gezin:ouder','Ander domein'),{...ad('rtf','gezin:ouder','Weg'),verwijderd:true}],chats:{private:'PRIVATE'}};
 const before=JSON.stringify(db.data);assert.deepEqual(api.mijn(seller,{overzicht:true}),[{titel:'Eigen',status:'te-koop'}]);assert.equal(JSON.stringify(db.data),before);
 db.data.markt.ads={};assert.throws(()=>api.mijn(seller,{overzicht:true}),/ongeldige leeslijst/);
});
test('Stichtingswinkelpreview haalt eigen bestelstatus uit dezelfde bron zonder koop of gift te bevestigen',()=>{
 const db={data:{}},bronoverzichten=require('../server/kern/rtfos/bronoverzichten')(require('../server/kern/rtfos/opslag')({db}));
 const api=require('../server/kern/rtfos/winkel')({bronoverzichten,schoon:s=>s,S:no,save:no});
 assert.deepEqual(api.mijn('a',{overzicht:true}).bestellingen,[]);assert.deepEqual(db.data,{});
 db.data.rtfos={winkelbestellingen:[{codenaam:'a',naam:'Eigen aankoop',stand:'klaar',at:'2027-01-01',centen:400},{codenaam:'b',naam:'PRIVATE'}]};
 const before=JSON.stringify(db.data);assert.deepEqual(api.mijn('a',{overzicht:true}).bestellingen,[{artikel:'Eigen aankoop',stand:'klaar',at:'2027-01-01'}]);assert.equal(JSON.stringify(db.data),before);
 db.data.rtfos.winkelbestellingen={};assert.throws(()=>api.mijn('a',{overzicht:true}),/ongeldige leesvorm/);
});
