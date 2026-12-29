'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const crypto=require('node:crypto'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
function wereld(healthVault){
 const db={data:{careAanbieders:[{id:'a',naam:'Synthetische kliniek',soort:'kliniek',supplierCode:'A',
  behandelaars:[{id:'p',lid:7}],behandelingen:[{id:'t',soort:'medisch',behandelaarId:'p',tijden:['10:00'],prijs:1}]}]}};
 const care=require('../server/kern/care')({db,save(){},crypto,schoon:String,notify(){},zorgMee:()=>null,zorgVoor:()=>null,
  persoonseis:{persoonVanActor:()=>({}),heeftStuk:()=>({ok:true})},healthVault});
 return {db,care};
}
test('aangesloten kluis bewaart medische payload buiten de operationele Care-collecties',()=>{
 let inhoud,scope;const w=wereld({bewaar:(s,t)=>{scope=s;inhoud=t;return 'ref';},lees:(r,s)=>r==='ref'&&s.key===scope.key?inhoud:null});
 const d=w.care.careIntakeDeel('lid','a','SYNTHETISCH-VAULT');assert.equal(d.ok,true);
 const rij=w.db.data.careIntake[0];assert.equal(rij.medisch,undefined);assert.equal(rij.vaultRef,'ref');
 assert.equal(scope.aanbiederId,'a');assert.equal(scope.intakeId,d.intake.id);
 const b=w.care.careBoek({key:'lid',tier:'rtg'},'Test',{aanbiederId:'a',behandelingId:'t',datum:'2090-01-01',tijd:'10:00'});
 assert.equal(b.boeking.intake,'SYNTHETISCH-VAULT');w.db.data.careBoekingen[0].paid=true;
 assert.equal(w.care.careAgenda('A','2090-01-01',{lid:7}).afspraken[0].intake,inhoud);
 w.care.careIntakeStop('lid',d.intake.id);
 assert.equal(w.care.careAgenda('A','2090-01-01',{lid:7}).afspraken[0].intake,null);
 assert.ok(!JSON.stringify(w.db.data).includes('SYNTHETISCH-VAULT'));
});
test('uitgevallen kluis heeft geen stille terugval naar de algemene database',()=>{
 const w=wereld({bewaar(){throw Error('opslag offline');},lees(){return null;}});
 assert.equal(w.care.careIntakeDeel('lid','a','SYNTHETISCH').status,503);
 assert.equal(w.db.data.careIntake.length,0);
});
test('een kluisverwijzing zonder beschikbare provider opent geen achtergebleven kopie',()=>{
 const sleutel=require('../server/kern/care/intakesleutel')({haalSleutel:()=>Buffer.alloc(32,8)});
 const deling={id:'i',key:'lid',aanbiederId:'a',versie:1,vaultRef:'ref',medisch:sleutel.sluit('OUD','intake|i|lid')};
 const bron=require('../server/kern/care/intakebron')({intakeActief:()=>deling,intakesleutel:sleutel});
 assert.equal(bron.voorBoeking({key:'lid',aanbiederId:'a',intakeId:'i',intakeVersie:1}),null);
});
function bestandKluis(t, extra={}) {
 const map=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-synthetic-vault-'));
 t.after(()=>fs.rmSync(map,{recursive:true,force:true}));
 const kluisje=require('../server/kern/care/intakesleutel')({haalSleutel:()=>Buffer.alloc(32,9)});
 const maak=()=>require('../server/kern/care/health-vault')({map,kluisje,...extra});
 return {map,maak,kluis:maak()};
}
const scope={key:'synthetisch-lid',aanbiederId:'synthetisch-a',intakeId:'i',versie:1};
test('afzonderlijke bestandskluis heropent na herstart en bindt de volledige context',t=>{
 const {map,maak,kluis}=bestandKluis(t),tekst='ALLEEN-SYNTHETISCHE-INHOUD';
 const ref=kluis.bewaar(scope,tekst);assert.equal(maak().lees(ref,scope),tekst);
 for(const wijziging of [{key:'ander'},{aanbiederId:'ander'},{intakeId:'ander'},{versie:2}])
  assert.equal(kluis.lees(ref,{...scope,...wijziging}),null);
 const bestand=path.join(map,ref+'.dat');assert.ok(!fs.readFileSync(bestand,'utf8').includes(tekst));
 assert.equal(fs.statSync(bestand).mode&0o077,0);assert.equal(fs.statSync(map).mode&0o077,0);
 assert.equal(kluis.lees('../ander',scope),null);
 fs.unlinkSync(bestand);assert.equal(kluis.lees(ref,scope),null);
});
test('schrijffout geeft geen kluisbevestiging of operationele deling',t=>{
 const {kluis}=bestandKluis(t,{schrijf(){throw Error('synthetische schijffout');}});
 const w=wereld(kluis);assert.equal(w.care.careIntakeDeel('lid','a','SYNTHETISCH').status,503);
 assert.equal(w.db.data.careIntake.length,0);
});
test('gewijzigde revisie maakt een bestaande boeking niet opnieuw bevoegd',t=>{
 const {kluis}=bestandKluis(t),w=wereld(kluis);
 w.care.careIntakeDeel('lid','a','EERSTE-SYNTHETISCHE-TEKST');
 w.care.careBoek({key:'lid',tier:'rtg'},'Test',{aanbiederId:'a',behandelingId:'t',datum:'2090-01-01',tijd:'10:00'});
 w.db.data.careBoekingen[0].paid=true;
 const oud=w.db.data.careIntake[0].vaultRef;
 w.care.careIntakeDeel('lid','a','TWEEDE-SYNTHETISCHE-TEKST');
 assert.notEqual(w.db.data.careIntake[0].vaultRef,oud);
 assert.equal(w.care.careAgenda('A','2090-01-01',{lid:7}).afspraken[0].intake,null);
});
test('bestaande kluisdeling wordt niet teruggezet naar algemene opslag bij provideruitval',()=>{
 const w=wereld();w.db.data.careIntake=[{id:'i',key:'lid',aanbiederId:'a',status:'actief',vervaltOp:'2099-01-01',versie:1,vaultRef:'ref'}];
 const voor=JSON.stringify(w.db.data.careIntake);
 assert.equal(w.care.careIntakeDeel('lid','a','SYNTHETISCH').status,503);
 assert.equal(JSON.stringify(w.db.data.careIntake),voor);
});
test('bestandskluis weigert onveilige rechten, symlinks en onversleutelde inhoud',t=>{
 const {map,kluis}=bestandKluis(t),ref=kluis.bewaar(scope,'SYNTHETISCH'),bestand=path.join(map,ref+'.dat');
 fs.chmodSync(bestand,0o644);assert.equal(kluis.lees(ref,scope),null);
 fs.chmodSync(bestand,0o600);fs.writeFileSync(bestand,'PLAT');assert.equal(kluis.lees(ref,scope),null);
 fs.unlinkSync(bestand);const ander=path.join(map,'ander');fs.writeFileSync(ander,'SYNTHETISCH',{mode:0o600});
 fs.symlinkSync(ander,bestand);assert.equal(kluis.lees(ref,scope),null);
 fs.chmodSync(map,0o755);assert.throws(()=>kluis.bewaar(scope,'SYNTHETISCH'));assert.equal(kluis.lees(ref,scope),null);
});
test('vergeten wist elke versie uit de kluis, en maakt een onderbroken wissing af',t=>{
 const {map,kluis}=bestandKluis(t),w=wereld(kluis),dat=()=>fs.readdirSync(map).filter(f=>f.endsWith('.dat'));
 w.care.careIntakeDeel('lid','a','EEN');w.care.careIntakeDeel('lid','a','TWEE');w.care.careIntakeDeel('ander','a','BLIJFT');
 assert.equal(dat().length,3);
 const i=w.db.data.careIntake[0];fs.unlinkSync(path.join(map,i.vaultEerder[0].ref+'.dat'));
 kluis.stop(i.vaultRef,{key:'lid',aanbiederId:'a',intakeId:i.id,versie:i.versie});
 w.care.careVergeet('lid');
 assert.equal(dat().length,1);assert.deepEqual(w.db.data.careIntake.map(x=>x.key),['ander']);
 const b=w.db.data.careIntake[0];
 assert.throws(()=>kluis.wis({key:'vreemd',aanbiederId:'a',intakeId:b.id,versie:1},[{ref:b.vaultRef,versie:1}]));
 assert.equal(dat().length,1,'andermans verwijzing wist niets');
});
test('intrekken is pas klaar als de opslag het bevestigt, en mag daarna opnieuw',async()=>{
 let zeker=false;
 const db={data:{careAanbieders:[{id:'a',naam:'Synthetische kliniek',soort:'kliniek',supplierCode:'A',behandelaars:[],behandelingen:[]}]}};
 const care=require('../server/kern/care')({db,save(){},crypto,schoon:String,notify(){},zorgMee:()=>null,zorgVoor:()=>null,persoonseis:{},
  stopVastleggen:async werk=>{const r=werk();return zeker||r.error?r:require('../server/lib/opslagfout').onzeker();}});
 const id=care.careIntakeDeel('lid','a','SYNTHETISCH').intake.id,v=care.vastleggingDeel('lid','a').vastlegging.id;
 for(const [stop,x,lijst] of [[care.careIntakeStop,id,()=>care.careOverzicht('lid').intakes],[care.vastleggingStop,v,()=>care.vastleggingenVan('lid').vastleggingen]]){
  zeker=false;assert.equal((await stop('lid',x)).status,503);
  assert.equal(lijst()[0].stopOnbevestigd,true,'het lid ziet dat het nog openstaat');
  zeker=true;assert.equal((await stop('lid',x)).ok,true);assert.deepEqual(lijst(),[]);
 }
});
