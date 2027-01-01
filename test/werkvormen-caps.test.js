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
test('bronlijsten, profielversies en capabilities behouden de gouden combinatiematrix',()=>{
 const m=require('../server/kern/werkvormen'),h=require('node:crypto').createHash('sha256'),db=fixture();
 for(let bits=0;bits<512;bits++)for(const type of ['mixed','empty','missing']){
  const s={code:bits&1?'A':'B',type,staff:bits&2?[{},{}]:[],fleet:bits&4?[{}]:[],menu:bits&8?[{}]:[],rooms:bits&16?[{}]:[],activiteiten:bits&32?[{}]:[],collecties:bits&64?[{}]:[],settings:{extraVormen:bits&128?['tickets','unknown']:[],zzp:!!(bits&256)}};
  h.update(JSON.stringify([m.vormenVan(db,s),m.capsVan(db,s),m.profielVan(db,s)]));
 }
 assert.equal(h.digest('hex'),'39402016d3affb4113ddba86aa6dc4400b3ddea6bc1c176b0aec15d1d8e9d7d3');
});
test('een capabilityvraag bouwt geen bronlijsten; de openbare uitleg blijft ze leveren',()=>{
 const file=path.join(__dirname,'../server/kern/werkvormen.js');let reads=0;
 const watched=new Proxy(Object,{get(target,key){
  if(key!=='entries')return Reflect.get(target,key);
  return value=>Object.entries(value).map(([id,v])=>[id,new Proxy(v,{get(target,key,receiver){
   if(key==='bronnen')reads++;
   return Reflect.get(target,key,receiver);
  }})]);
 }});
 const module={exports:{}};vm.runInNewContext(fs.readFileSync(file,'utf8'),{module,require:createRequire(file),Object:watched},{filename:file});
 const db=fixture(),s={code:'A',type:'mixed',staff:[{}],settings:{extraVormen:['tickets']}};
 module.exports.capsVan(db,s);assert.equal(reads,0,'capabilityvraag bouwt geen bronlijsten');
 const uitleg=module.exports.vormenVan(db,s);assert.ok(reads>0);assert.ok(uitleg.every(v=>v.bronnen.length>0));
});
test('selectie leest alle bronvoorwaarden in volgorde, ook na een eerdere treffer',()=>{
 const {VORMEN}=require('../server/kern/werkvormen'),gelezen=[];
 const s={get fleet(){gelezen.push('fleet');return [{}];},get ovLijnen(){gelezen.push('ovLijnen');return [{}];}};
 assert.equal(VORMEN.vervoer.wanneer(s,['rides'],{}),true);
 assert.deepEqual(gelezen,['fleet','ovLijnen'],'een vroege treffer slaat geen latere bronvoorwaarde over');
 assert.throws(()=>VORMEN.vervoer.wanneer({get fleet(){throw Error('bron onleesbaar');}},['rides'],{}),/bron onleesbaar/);
});
test('de openbare uitleg behoudt ook alle aanvullende bronnen naast het genre',()=>{
 const db=fixture();db.data.supplierTypes.all={caps:['rides','services','menu','bookings','tickets','retail']};
 const s={code:'A',type:'all',staff:[{}],fleet:[{}],ovLijnen:[{}],zzp:true,menu:[{}],rooms:[{}],bezorg:{aan:true,producten:[{}]},activiteiten:[{}],collecties:[{}],settings:{zzp:true}};
 const bronnen=()=>Object.fromEntries(vormenVan(db,s).map(v=>[v.id,v.bronnen]));
 assert.deepEqual(bronnen(),{
  vervoer:['genre:rides','zaak:fleet','zaak:ovLijnen'],
  zelfstandig:['genre:services','zaak:zzp','instelling:zzp','afleiding:maximaal-een-medewerker'],
  horeca:['genre:menu','zaak:menu'],verblijf:['genre:bookings','zaak:rooms','relatie:thuisHuizen'],
  bezorgen:['instelling:bezorg','zaak:bezorgproducten'],tickets:['genre:tickets','zaak:activiteiten'],
  winkel:['genre:retail','zaak:collecties'],kassa:['platform:alle-zaken']
 });
 s.staff.push({});assert.deepEqual(bronnen().werkgever,['afleiding:meerdere-medewerkers']);
 assert.ok(!bronnen().zelfstandig.includes('afleiding:maximaal-een-medewerker'));
});
