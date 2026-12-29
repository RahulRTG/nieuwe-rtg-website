'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), crypto=require('node:crypto');
const maak=require('../server/kern/care');
function wereld(demoAanbod){
 const db={data:{}};
 const care=maak({db,demoAanbod,save(){},crypto,schoon:s=>String(s||''),notify(){},zorgVoor:()=>null,zorgMee:()=>null});
 return {db,care};
}
test('lege Care-opslag schept standaard geen zorgcapaciteit of pakketten',()=>{
 const {care}=wereld();
 assert.deepEqual(care.careOverzicht('synthetisch').aanbieders,[]);
 assert.deepEqual(care.carePakketOverzicht().pakketten,[]);
 assert.equal(care.careBoek({key:'synthetisch',tier:'rtg'},'Synthetisch',{aanbiederId:'zenith'}).status,404);
});
test('alleen expliciete demo maakt voorbeeldcapaciteit die als demonstratie herkenbaar is',()=>{
 const {care}=wereld(true);
 const aanbod=care.careOverzicht('synthetisch').aanbieders;
 assert.ok(aanbod.length>0);
 assert.ok(aanbod.every(a=>a.demonstratie===true));
 assert.ok(care.carePakketOverzicht().pakketten.every(p=>p.demonstratie===true));
});
test('een truthy tekst is geen demo-autorisatie',()=>{
 assert.deepEqual(wereld('true').care.careOverzicht('synthetisch').aanbieders,[]);
});
