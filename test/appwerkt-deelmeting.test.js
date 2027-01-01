/* Een gefilterde APPWERKT-ronde mag nooit het platformregister verkleinen.
   Echte schrijfproeven in wegwerpmappen bewaken beide bewijsbestanden. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {bewaarMeting}=require('../scripts/appwerkt');
const {REGISTER}=require('../scripts/lib/bewijsraakvlak');
function tijdelijk(fn){const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-appwerkt-scope-'));try{fn(root);}finally{fs.rmSync(root,{recursive:true,force:true});}}
const meting={stempel:{commit:'voorbeeld'},regels:[{app:'Een app'}],gemeten:{onderdelen:1}};
test('deelmeting bewaart beide platformbestanden en draagt expliciet beperkt bereik',()=>tijdelijk(root=>{
 fs.writeFileSync(path.join(root,'APPWERKT.json'),'volledig platform');
 fs.writeFileSync(path.join(root,REGISTER),'platformhashes');
 for(const filter of ['foundation','../../APPWERKT.json','/apps/notities.html']){
  const result=bewaarMeting(meting,{},filter,root);
  assert.equal(fs.readFileSync(path.join(root,'APPWERKT.json'),'utf8'),'volledig platform','deelmeting mag platformregister niet vervangen');
  assert.equal(fs.readFileSync(path.join(root,REGISTER),'utf8'),'platformhashes');
  assert.ok(result.startsWith(path.join(root,'artifacts','appwerkt')+path.sep));
  assert.deepEqual(JSON.parse(fs.readFileSync(result)).meetbereik,{type:'deelmeting',filter,platformbreed:false});
  assert.ok(fs.existsSync(path.join(path.dirname(result),REGISTER)));
 }
}));
test('volledige meting schrijft nog steeds beide centrale registers',()=>tijdelijk(root=>{
 const result=bewaarMeting(meting,{},'',root);
 assert.equal(result,path.join(root,'APPWERKT.json'));
 assert.deepEqual(JSON.parse(fs.readFileSync(result)),meting);
 assert.ok(fs.existsSync(path.join(root,REGISTER)));
}));

test('onderbroken ronde bewaart diagnose zonder platformbewijs te vervangen of oude rijen te hergebruiken',()=>tijdelijk(root=>{
 const {maakVoortgang}=require('../scripts/appwerkt');
 fs.writeFileSync(path.join(root,'APPWERKT.json'),'bestaand bewijs');
 fs.writeFileSync(path.join(root,REGISTER),'bestaande hashes');
 const lijst=[{functie:'een'},{functie:'twee'}],bron={commit:'kandidaat',boomVuil:false};
 const a=maakVoortgang(lijst,bron,root),rij={functie:'een',status:'GEBLOKKEERD_DOOR_DEFECT',nietKlikbaar:['voorbeeld']};
 a.bewaar(rij);
 assert.deepEqual(JSON.parse(fs.readFileSync(path.join(a.map,'regels.jsonl'))).rij,rij);
 assert.deepEqual(JSON.parse(fs.readFileSync(path.join(a.map,'run.json'))),{type:'diagnose',platformbreed:false,kwalificerend:false,stempel:bron,onderdelen:['een','twee']});
 assert.throws(()=>a.bewaar(rij),/dubbel/);assert.throws(()=>a.bewaar({functie:'vreemd'}),/onbekend/);
 const b=maakVoortgang(lijst,{commit:'andere kandidaat'},root);
 assert.notEqual(a.map,b.map);assert.equal(fs.existsSync(path.join(b.map,'regels.jsonl')),false);
 assert.equal(fs.readFileSync(path.join(root,'APPWERKT.json'),'utf8'),'bestaand bewijs');
 assert.equal(fs.readFileSync(path.join(root,REGISTER),'utf8'),'bestaande hashes');
}));
