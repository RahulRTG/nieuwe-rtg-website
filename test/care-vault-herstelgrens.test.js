'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const scope={key:'synthetisch-lid',aanbiederId:'synthetisch-org',intakeId:'deling',versie:1};
function wereld(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-vault-restore-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const map=path.join(root,'payload'),intrekkingsmap=path.join(root,'intrekkingen'),id=crypto.randomUUID();
 fs.mkdirSync(intrekkingsmap,{mode:0o700});fs.writeFileSync(path.join(intrekkingsmap,'.identiteit'),id,{mode:0o600});
 const kluisje=require('../server/kern/care/intakesleutel')({haalSleutel:()=>Buffer.alloc(32,21)});
 const maak=(extra={})=>require('../server/kern/care/health-vault')({map,kluisje,intrekkingen:{map:intrekkingsmap,id,herstelMappen:[map]},...extra});
 return {root,map,intrekkingsmap,id,maak,v:maak()};
}
test('herstel van oude payload kan de afzonderlijke actuele intrekking niet terugzetten',t=>{
 const {root,map,v,maak,intrekkingsmap}=wereld(t);const ref=v.bewaar(scope,'SYNTHETISCH');
 const backup=path.join(root,'snapshot');fs.cpSync(map,backup,{recursive:true});v.stop(ref,scope);
 assert.equal(fs.readdirSync(map).some(n=>n.endsWith('.stop')),false);
 assert.equal(fs.readdirSync(intrekkingsmap).filter(n=>n.endsWith('.stop')).length,1);
 fs.rmSync(map,{recursive:true});fs.cpSync(backup,map,{recursive:true});
 // macOS cp kan een nieuwe map met 0755 maken. Een herstel moet de private
 // bronmodus terugzetten; de productiepoort blijft onverminderd streng.
 fs.chmodSync(map,0o700);
 assert.equal(maak().lees(ref,scope),null);
 const andereScope={...scope,intakeId:'nieuw-vrijwillig'};const nieuw=maak().bewaar(andereScope,'NIEUW-SYNTHETISCH');
 assert.equal(maak().lees(nieuw,andereScope),'NIEUW-SYNTHETISCH');
});
test('ontbrekende intrekkingsopslag wordt niet stil opnieuw aangemaakt',t=>{
 const {v,maak,intrekkingsmap}=wereld(t),ref=v.bewaar(scope,'SYNTHETISCH');fs.rmSync(intrekkingsmap,{recursive:true});
 assert.equal(v.lees(ref,scope),null);assert.throws(()=>v.bewaar(scope,'SYNTHETISCH'));assert.throws(()=>maak());
 assert.equal(fs.existsSync(intrekkingsmap),false);
});
test('verkeerde, lege of te ruim toegankelijke intrekkingsidentiteit sluit de kluis',t=>{
 const {v,maak,intrekkingsmap,id}=wereld(t),ref=v.bewaar(scope,'SYNTHETISCH');const f=path.join(intrekkingsmap,'.identiteit');
 for(const inhoud of ['',crypto.randomUUID()]){fs.writeFileSync(f,inhoud);assert.equal(v.lees(ref,scope),null);assert.throws(()=>maak());}
 fs.writeFileSync(f,id);fs.chmodSync(f,0o644);assert.equal(v.lees(ref,scope),null);assert.throws(()=>maak());
});
test('de intrekkingsopslag mag niet samenvallen met of onder de payload liggen',t=>{
 const {maak,map,id}=wereld(t);
 assert.throws(()=>maak({intrekkingen:{map,id,herstelMappen:[map]}}));
 assert.throws(()=>maak({intrekkingen:{map:path.join(map,'intrekkingen'),id,herstelMappen:[map]}}));
});
test('twee kluisinstanties lezen iedere keer dezelfde actuele intrekkingsstand',t=>{
 const {v,maak}=wereld(t),ander=maak(),ref=v.bewaar(scope,'SYNTHETISCH');assert.equal(ander.lees(ref,scope),'SYNTHETISCH');
 v.stop(ref,scope);assert.equal(ander.lees(ref,scope),null);assert.throws(()=>ander.bewaar({...scope,versie:2},'TE LAAT'));
});

test('bestaande lokale intrekking wordt bij aansluiting van een aparte opslag niet genegeerd',t=>{
 const {maak}=wereld(t),oud=maak({intrekkingen:undefined}),ref=oud.bewaar(scope,'SYNTHETISCH');
 oud.stop(ref,scope);assert.equal(maak().lees(ref,scope),null);
});
test('een symlink naar de intrekkingsopslag of identiteit houdt de kluis gesloten',t=>{
 const {root,maak,v,intrekkingsmap,id}=wereld(t),ref=v.bewaar(scope,'SYNTHETISCH');
 const alias=path.join(root,'alias');fs.symlinkSync(intrekkingsmap,alias);
 assert.throws(()=>maak({intrekkingen:{map:alias,id,herstelMappen:[root]}}));
 const identiteit=path.join(intrekkingsmap,'.identiteit'),kopie=path.join(root,'identiteit');
 fs.renameSync(identiteit,kopie);fs.symlinkSync(kopie,identiteit);
 assert.equal(v.lees(ref,scope),null);assert.throws(()=>maak());
});

test('herstelgrens is verplicht en moet de volledige payload afdekken',t=>{
 const {root,map,intrekkingsmap,id,maak}=wereld(t);
 const buiten=path.join(root,'ander');fs.mkdirSync(buiten,{mode:0o700});
 for(const herstelMappen of [undefined,[],['relatief'],[buiten],[null]])
  assert.throws(()=>maak({intrekkingen:{map:intrekkingsmap,id,herstelMappen}}));
 assert.doesNotThrow(()=>maak({intrekkingen:{map:intrekkingsmap,id,herstelMappen:[map,buiten]}}));
});
test('intrekkingsautoriteit buiten payload maar binnen herstelgebied wordt geweigerd',t=>{
 const {root,map,intrekkingsmap,id,maak}=wereld(t);
 for(const herstelMappen of [[root],[map,intrekkingsmap],[map,path.dirname(root)],[map,path.parse(root).root]])
  assert.throws(()=>maak({intrekkingen:{map:intrekkingsmap,id,herstelMappen}}));
});
test('canonieke herstelpaden verhinderen omzeiling via een ouderalias',t=>{
 const {root,map,intrekkingsmap,id,maak}=wereld(t),alias=path.join(root,'alias');
 fs.symlinkSync(root,alias);
 assert.throws(()=>maak({intrekkingen:{map:intrekkingsmap,id,herstelMappen:[map,path.join(alias,'intrekkingen')]}}));
});
test('verdwenen of omgeleide herstelgrens sluit ook een reeds geopende kluis',t=>{
 const {root,map,intrekkingsmap,id,maak}=wereld(t),ander=path.join(root,'herstel-extra');
 fs.mkdirSync(ander,{mode:0o700});
 const v=maak({intrekkingen:{map:intrekkingsmap,id,herstelMappen:[map,ander]}}),ref=v.bewaar(scope,'SYNTHETISCH');
 fs.rmdirSync(ander);assert.equal(v.lees(ref,scope),null);assert.throws(()=>v.stop(ref,scope));
 fs.symlinkSync(intrekkingsmap,ander);assert.equal(v.lees(ref,scope),null);assert.throws(()=>v.bewaar(scope,'SYNTHETISCH'));
});
test('aanroeper kan configuratie van een bestaande kluis niet achteraf ombuigen',t=>{
 const {root,map,intrekkingsmap,id,maak}=wereld(t),config={map:intrekkingsmap,id,herstelMappen:[map]};
 const v=maak({intrekkingen:config}),ref=v.bewaar(scope,'SYNTHETISCH');v.stop(ref,scope);
 const leeg=path.join(root,'lege-autoriteit');fs.mkdirSync(leeg,{mode:0o700});fs.writeFileSync(path.join(leeg,'.identiteit'),id,{mode:0o600});
 config.map=leeg;config.herstelMappen.length=0;
 assert.equal(v.lees(ref,scope),null);
});
