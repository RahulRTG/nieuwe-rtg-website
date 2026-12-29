/* De echte JSON/SQLite-collectiepoort: synthetische migratie, SIGKILL en verse
   herlezing. SQLite controleert ook een wijziging vanuit een tweede proces. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawnSync}=require('node:child_process');
const ROOT=path.resolve(__dirname,'..');
const init=`const d=require('./server/db');d.load();
const opslag=require('./server/kern/care/opslag')({db:d.db});
const type={careIntake:opslag.bezit.careIntake};
const kluisje=require('./server/kern/care/intakesleutel')({haalSleutel:()=>Buffer.alloc(32,44)});
const werk=require('./server/kern/care/intakecommit')({opslag,kluisje,store:d.STORE,bewerkCollectie:d.bewerkCollectie});
const bron=()=>JSON.parse(JSON.stringify(d.db.data.careIntake));
const assert=require('node:assert/strict');`;
function fixture(t,store){
 const map=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-synthetic-commit-'));
 t.after(()=>fs.rmSync(map,{recursive:true,force:true}));
 const env={...process.env,RTG_STORE:store,RTG_DATA_DIR:map,RTG_SAVE_MS:'3600000',DATABASE_URL:'',PG_URL:'',REDIS_URL:'',RTG_ENC_KEY:'',RTG_VERRAAD:'',NODE_ENV:'test'};
 const draai=(code,extra={})=>spawnSync(process.execPath,['-e',init+'(async()=>{'+code+'})().catch(e=>{console.error(e);process.exit(1)});'],{cwd:ROOT,env:{...env,...extra},encoding:'utf8',timeout:20000});
 const seed=draai(`d.bewerkCollectie(type,s=>{s.careIntake=[{id:'i',key:'synthetisch-lid',aanbiederId:'a',status:'actief',versie:1,vervaltOp:'2099-01-01',medisch:'SYNTHETISCH'}]},{duurzaam:true});process.exit(0);`);
 assert.equal(seed.status,0,seed.stderr);
 return {draai};
}
for(const store of ['json','sqlite']) {
 test(store+': bevestigde migratie overleeft SIGKILL en blijft gesloten bij herstart',t=>{
  const {draai}=fixture(t,store);
  const commit=draai(`const p=werk.plan(bron());assert.equal(p.ok,true);assert.equal((await p.toepassen()).bevestigd,true);process.kill(process.pid,'SIGKILL');`);
  assert.equal(commit.signal,'SIGKILL',commit.stderr);
  const lees=draai(`const ids=Object.keys(d.db.data.careIntakeMigraties);assert.equal(ids.length,1);
    assert.deepEqual(await werk.herstel(ids[0]),{ok:true,herhaald:true,omgezet:1,bevestigd:true});
    const r=bron()[0];assert.equal(r.migratieGeblokkeerd,true);assert.equal(r.status,'actief');
    assert.equal(kluisje.open(r.medisch,'intake|i|synthetisch-lid'),'SYNTHETISCH');
    const b=require('./server/kern/care/intakebron')({intakesleutel:kluisje,intakeActief:()=>r});assert.equal(b.lees(r,r.key),null);
    const p=werk.plan(bron());assert.equal(p.rapport.omgezet,0);assert.equal((await p.toepassen()).bevestigd,true);process.exit(0);`);
  assert.equal(lees.status,0,lees.stderr);
 });
}
test('JSON: verloren write geeft geen bevestiging en laat de duurzame bron intact',t=>{
 const {draai}=fixture(t,'json');
 const fail=draai(`const voor=JSON.stringify(bron());const p=werk.plan(bron());assert.equal((await p.toepassen()).ok,false);
   assert.equal(JSON.stringify(bron()),voor);process.exit(0);`,{RTG_VERRAAD:'schrijf-verloren'});
 assert.equal(fail.status,0,fail.stderr);
 const lees=draai(`assert.equal(bron()[0].medisch,'SYNTHETISCH');assert.equal(bron()[0].migratieGeblokkeerd,undefined);process.exit(0);`);
 assert.equal(lees.status,0,lees.stderr);
});
test('SQLite: intrekking door een ander proces wint van een eerder voorbereid plan',t=>{
 const {draai}=fixture(t,'sqlite');
 const tweede=`const d=require('./server/db');d.load();const o=require('./server/kern/care/opslag')({db:d.db});d.bewerkCollectie({careIntake:o.bezit.careIntake},s=>{s.careIntake[0].status='gestopt'},{duurzaam:true});process.exit(0);`;
 const r=draai(`const p=werk.plan(bron());const kind=require('node:child_process').spawnSync(process.execPath,['-e',${JSON.stringify(tweede)}],{env:process.env,encoding:'utf8',timeout:15000});
   assert.equal(kind.status,0,kind.stderr);const uit=await p.toepassen();assert.equal(uit.code,'BRON_GEWIJZIGD');process.exit(0);`);
 assert.equal(r.status,0,r.stderr);
 const lees=draai(`assert.equal(bron()[0].status,'gestopt');assert.equal(bron()[0].medisch,'SYNTHETISCH');process.exit(0);`);
 assert.equal(lees.status,0,lees.stderr);
});

for(const store of ['json','sqlite']) {
 test(store+': ontvangst na herstart kan latere intrekking niet overschrijven',t=>{
  const {draai}=fixture(t,store);
  const commit=draai(`const p=werk.plan(bron());assert.equal((await p.toepassen()).ok,true);process.kill(process.pid,'SIGKILL');`);
  assert.equal(commit.signal,'SIGKILL',commit.stderr);
  const stop=draai(`d.bewerkCollectie(type,s=>{s.careIntake[0].status='gestopt';s.careIntake[0].versie++;},{duurzaam:true});process.exit(0);`);
  assert.equal(stop.status,0,stop.stderr);
  const lees=draai(`const id=Object.keys(d.db.data.careIntakeMigraties)[0];const voor=JSON.stringify(bron());
    assert.equal((await werk.herstel(id)).code,'NACONTROLE_VERSCHIL');assert.equal(JSON.stringify(bron()),voor);process.exit(0);`);
  assert.equal(lees.status,0,lees.stderr);
 });
}
