'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
test('Zakelijke mailpreview scheidt oude en nieuwe leidingpost zonder migratie, gelezen-markering of inhoud',()=>{
 const db={data:{}},no=()=>{throw Error('preview writes');};
 const api=require('../server/kern/rtmail')({db,save:no,crypto:require('node:crypto')});
 assert.deepEqual(api.overzicht('KIKUNOI@partner.rtg').berichten,[]);assert.deepEqual(db.data,{});
 const msg=(onderwerp,naar,soort='bericht',at='2027-01-01')=>({onderwerp,naar,soort,at,van:'rtg@rtmail',tekst:'PRIVATE',gelezen:false});
 db.data.rtmail={berichten:[msg('Gewoon','KIKUNOI@partner.rtg'),msg('Ander','TRANSIT@partner.rtg'),msg('Oude leiding','KIKUNOI-leiding@partner.rtg','personeel')],leiding:[msg('Leiding','KIKUNOI@partner.rtg','personeel'),msg('Andere leiding','TRANSIT@partner.rtg','personeel')]};
 const before=JSON.stringify(db.data);
 assert.deepEqual(api.overzicht('KIKUNOI@partner.rtg',false).berichten.map(m=>m.onderwerp),['Gewoon']);
 const r=api.overzicht('KIKUNOI@partner.rtg',true);assert.deepEqual(r.berichten.map(m=>m.onderwerp),['Gewoon','Leiding','Oude leiding']);assert.equal(JSON.stringify(r).includes('PRIVATE'),false);assert.equal(JSON.stringify(db.data),before);
 db.data.rtmail.berichten={};assert.throws(()=>api.overzicht('KIKUNOI@partner.rtg'),/ongeldige leeslijst/);
});
