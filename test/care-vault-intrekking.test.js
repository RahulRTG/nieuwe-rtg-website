'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const scope={key:'synthetisch',aanbiederId:'testorganisatie',intakeId:'deling',versie:1};
function wereld(t,schrijf){
 const map=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-revoke-'));t.after(()=>fs.rmSync(map,{recursive:true,force:true}));
 const kluisje=require('../server/kern/care/intakesleutel')({haalSleutel:()=>Buffer.alloc(32,13)});
 const maak=()=>require('../server/kern/care/health-vault')({map,kluisje,...(schrijf?{schrijf}:{})});
 return {map,maak,v:maak()};
}
test('intrekking blokkeert alle revisies, oude metadata en een nieuwe kluisinstantie',t=>{
 const {v,maak}=wereld(t),r1=v.bewaar(scope,'SYNTHETISCH-1'),s2={...scope,versie:2},r2=v.bewaar(s2,'SYNTHETISCH-2');
 v.stop(r2,s2);assert.equal(v.lees(r1,scope),null);assert.equal(maak().lees(r2,s2),null);
 const bron=require('../server/kern/care/intakebron')({healthVault:maak(),intakeActief:()=>({...scope,id:scope.intakeId,vaultRef:r1})});
 assert.equal(bron.voorBoeking({key:scope.key,aanbiederId:scope.aanbiederId,intakeId:scope.intakeId,intakeVersie:1}),null);
 assert.throws(()=>v.bewaar({...scope,versie:3},'TE-LATE-WRITE'));
});
test('verkeerde persoon, organisatie of intake kan geen andere deling intrekken',t=>{
 const {v}=wereld(t),ref=v.bewaar(scope,'SYNTHETISCH');
 for(const x of [{key:'ander'},{aanbiederId:'ander'},{intakeId:'ander'}])assert.throws(()=>v.stop(ref,{...scope,...x}));
 assert.equal(v.lees(ref,scope),'SYNTHETISCH');v.stop(ref,scope);v.stop(ref,scope);
});
test('marker zonder bevestigde directorysync blijft dicht maar meldt geen succes',t=>{
 const duurzaam=require('../server/db/opslag').schrijfDuurzaam;
 const {v,maak}=wereld(t,(p,b,m,o)=>{duurzaam(p,b,m,o);if(p.endsWith('.stop'))throw Error('synthetische syncfout');});
 const ref=v.bewaar(scope,'SYNTHETISCH');assert.throws(()=>v.stop(ref,scope));
 assert.equal(maak().lees(ref,scope),null);
});
function deling(v,save){
 const ref=v.bewaar(scope,'SYNTHETISCH');const rij={...scope,id:scope.intakeId,status:'actief',vaultRef:ref};
 const f=require('../server/kern/care/intakedeling')({intakes:()=>[rij],lijsten(){},save,healthVault:v,nu:()=>new Date().toISOString()});
 return {rij,f,ref};
}
test('metadata-savefout heropent ingetrokken kluis niet en kan opnieuw worden bevestigd',t=>{
 const {v,maak}=wereld(t);let fout=true;const {f,rij,ref}=deling(v,()=>{if(fout)throw Error('metadata offline');});
 const r=f.careIntakeStop(scope.key,scope.intakeId);assert.equal(r.status,503);assert.equal(r.ok,undefined);
 assert.equal(rij.status,'gestopt');assert.equal(maak().lees(ref,scope),null);
 fout=false;assert.equal(f.careIntakeStop(scope.key,scope.intakeId).ok,true);
});
test('provideruitval blokkeert lokaal, bevestigt niet en houdt intrekking herhaalbaar',t=>{
 const {v}=wereld(t);const echt=v.stop;let fout=true;v.stop=(...a)=>{if(fout)throw Error('provider offline');return echt(...a);};
 const {f,rij}=deling(v,()=>{});assert.equal(f.careIntakeStop(scope.key,scope.intakeId).status,503);
 assert.equal(rij.status,'gestopt');fout=false;assert.equal(f.careIntakeStop(scope.key,scope.intakeId).ok,true);
});
test('intrekking blijft actief in een volledig nieuw Node-proces',t=>{
 const {map,v}=wereld(t),ref=v.bewaar(scope,'SYNTHETISCH');v.stop(ref,scope);
 const modulePad=path.resolve('server/kern/care/health-vault.js'),sleutelPad=path.resolve('server/kern/care/intakesleutel.js');
 const code=`const kluisje=require(process.argv[2])({haalSleutel:()=>Buffer.alloc(32,13)});const v=require(process.argv[1])({map:process.argv[3],kluisje});process.stdout.write(JSON.stringify(v.lees(process.argv[4],JSON.parse(process.argv[5]))));`;
 const uit=require('node:child_process').execFileSync(process.execPath,['-e',code,modulePad,sleutelPad,map,ref,JSON.stringify(scope)],{encoding:'utf8'});
 assert.equal(uit,'null');
});
test('een writer die geen marker schrijft bevestigt geen intrekking',t=>{
 const duurzaam=require('../server/db/opslag').schrijfDuurzaam;
 const {v}=wereld(t,(p,...a)=>{if(!p.endsWith('.stop'))duurzaam(p,...a);});
 const ref=v.bewaar(scope,'SYNTHETISCH');assert.throws(()=>v.stop(ref,scope));
});
test('onbevestigde intrekking blijft voor eigenaar zichtbaar en herhaalbaar in Consent Center',()=>{
 const rij={id:'i',key:'eigenaar',aanbiederNaam:'Synthetisch',status:'actief',vervaltOp:'2099-01-01'};let fout=true;
 const leden=require('../server/kern/care/leden')({opslag:{bak:n=>n==='careIntake'?[rij]:[]},lijsten(){},
  vandaag:()=> '2026-12-26',nu:()=> '2026-12-26T00:00:00Z',save(){if(fout)throw Error('opslag offline');}});
 const centrum=require('../server/kern/consent')({kern:leden});
 const actie={laag:'care-intake',id:'i'};assert.equal(centrum.consentIntrek('eigenaar',actie).status,503);
 assert.equal(leden.careOverzicht('eigenaar').intakes[0].stopOnbevestigd,true);
 assert.match(centrum.consentVan('eigenaar').toestemmingen[0].wat,/Intrekking nog niet bevestigd/);
 assert.deepEqual(centrum.consentVan('ander').toestemmingen,[]);
 fout=false;assert.equal(centrum.consentIntrek('eigenaar',actie).ok,true);
 assert.deepEqual(centrum.consentVan('eigenaar').toestemmingen,[]);
 assert.equal(centrum.consentIntrek('eigenaar',actie).status,404);
});
