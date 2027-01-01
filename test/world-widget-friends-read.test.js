'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
test('vriendenpreview leest eigen actieve contacten zonder berichten, aanvragen of opslag te maken',()=>{
 const db={data:{}},forbidden=()=>{throw Error('preview mag deze functie niet openen');};
 const api=require('../server/kern/sociaal/vrienden/contact')({db,save:forbidden,commDm:forbidden,verbActief:c=>c.status==='accepted',codenaamVan:key=>'Codenaam '+key});
 assert.deepEqual(api.socialConnecties('a',{overzicht:true}).connections,[]);assert.deepEqual(db.data,{});
 db.data.connections=[{a:'a',b:'b',status:'accepted'},{a:'a',b:'c',status:'pending'},{a:'d',b:'e',status:'accepted'}];
 const before=JSON.stringify(db.data),r=api.socialConnecties('a',{overzicht:true});
 assert.deepEqual(r.connections,[{codename:'Codenaam b'}]);assert.deepEqual(r.requests,[]);assert.equal(JSON.stringify(db.data),before);
 db.data.connections={};assert.throws(()=>api.socialConnecties('a',{overzicht:true}),/ongeldige leesvorm/);
});
test('gezinsvriendenpreview maakt geen contactpins en haalt geen kindprofielen op',()=>{
 const routes={},forbidden=()=>{throw Error('preview mag geen contactpins of kindprofielen ophalen');};
 require('../server/routes/social/gezinnen/vrienden')({
  kern:{app:{post:(p,...h)=>routes[p]=h.at(-1)},express:{json:()=>()=>{}},rtf:{socialProfielen:forbidden},sociaalRoutes:{pinKaart:forbidden,socialTeKeuren:forbidden,
   socialConnecties:(handle,opts)=>{assert.equal(handle,'eigen');assert.equal(opts.overzicht,true);return {connections:[{codename:'Vriend'}]};}}},
  rtfSociaal:()=>({handle:'eigen',beheerder:true})});
 let result;routes['/api/rtf/social/connections']({body:{overzicht:true}},{json:j=>result=j});
 assert.deepEqual(result,{connections:[{codename:'Vriend'}]});
});
