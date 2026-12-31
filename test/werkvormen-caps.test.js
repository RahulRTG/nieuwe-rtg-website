/* Capabilities blijven dezelfde actuele werkvormprojectie, zonder de
   presentatie van alle werkvormen te bouwen voor iedere interne vraag. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createRequire}=require('node:module');
const {capsVan,vormenVan}=require('../server/kern/werkvormen');
function fixture(){return {data:{supplierTypes:{mixed:{caps:['rides','orders','services']},empty:{caps:[]}},thuisHuizen:{a:{host:'zaak:A'}}}};}
test('capabilities stemmen bij gecombineerde bronvormen en extra vormen exact overeen met het openbare overzicht',()=>{
 const db=fixture();
 for(let bits=0;bits<512;bits++)for(const type of ['mixed','empty','missing']){
  const s={code:bits&1?'A':'B',type,staff:bits&2?[{},{}]:[],fleet:bits&4?[{}]:[],menu:bits&8?[{}]:[],rooms:bits&16?[{}]:[],activiteiten:bits&32?[{}]:[],collecties:bits&64?[{}]:[],settings:{extraVormen:bits&128?['tickets','vervoer','unknown']:[],zzp:!!(bits&256)}};
  const expected=[...new Set([...(db.data.supplierTypes[type]?.caps||[]),...vormenVan(db,s).flatMap(v=>v.caps),'location','pricing'])];
  assert.deepEqual(capsVan(db,s),expected,`combinatie ${bits}/${type}`);
 }
 assert.deepEqual(capsVan(db,null),[]);
});
test('iedere volgende vraag leest intrekking en gewijzigde bronrelaties opnieuw',()=>{
 const db=fixture(),s={code:'B',type:'empty',staff:[{},{}],settings:{extraVormen:['tickets']}};
 const first=capsVan(db,s);assert.ok(first.includes('tickets'));s.settings.extraVormen=[];
 assert.ok(!capsVan(db,s).includes('tickets'));
 db.data.thuisHuizen.a.host='zaak:B';assert.ok(capsVan(db,s).includes('doors'));
 delete db.data.thuisHuizen.a;assert.ok(!capsVan(db,s).includes('doors'));
 db.data.supplierTypes.empty.caps=['rides'];assert.ok(capsVan(db,s).includes('rides'));
 db.data.supplierTypes.empty.caps=[];assert.ok(!capsVan(db,s).includes('rides'));
 first.push('ongeoorloofd');assert.ok(!capsVan(db,s).includes('ongeoorloofd'));
});
test('een interne capabilityvraag leest geen presentatielabels of appnamen',()=>{
 const file=path.join(__dirname,'../server/kern/werkvormen.js');let reads=0;
 const watched=new Proxy(Object,{get(target,key){
  if(key!=='entries')return Reflect.get(target,key);
  return value=>Object.entries(value).map(([id,v])=>[id,new Proxy(v,{get(target,key,receiver){if(key==='label'||key==='app')reads++;return Reflect.get(target,key,receiver);}})]);
 }});
 const module={exports:{}};vm.runInNewContext(fs.readFileSync(file,'utf8'),{module,require:createRequire(file),Object:watched},{filename:file});
 const db=fixture(),s={code:'A',type:'mixed',staff:[{}],settings:{extraVormen:['tickets']}};
 reads=0;const actual=module.exports.capsVan(db,s);assert.ok(actual.length>0);
 assert.equal(reads,0,'capabilityvraag bouwt geen presentatie');
 module.exports.vormenVan(db,s);assert.ok(reads>0,'dezelfde teller ziet de publieke presentatie wel');
});
