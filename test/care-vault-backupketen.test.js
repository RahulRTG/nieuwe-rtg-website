/* Care-herstel met de bestaande dagbackup, echte JSON/SQLite en verse processen.
   Alleen synthetische intake/boeking/payload; geen productie- of PG-herstelproef. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawnSync}=require('node:child_process');
const ROOT=path.resolve(__dirname,'..');
const init=`
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const d=require('./server/db');d.load();
const opslag=require('./server/kern/care/opslag')({db:d.db});
const type={careIntake:opslag.bezit.careIntake,careBoekingen:opslag.bezit.careBoekingen};
const DATA_DIR=process.env.RTG_DATA_DIR,autoriteit=process.env.PROEF_AUTORITEIT;
const scope={key:'synthetisch-lid',aanbiederId:'synthetisch-org',intakeId:'deling',versie:1};
const kluisje=require('./server/kern/care/intakesleutel')({haalSleutel:()=>Buffer.alloc(32,47)});
const maak=()=>require('./server/kern/care/health-vault')({map:path.join(DATA_DIR,'bestanden','health-vault'),kluisje,
 intrekkingen:{map:autoriteit,id:'synthetische-autoriteit',herstelMappen:[DATA_DIR]}});
const bron=v=>require('./server/kern/care/intakebron')({healthVault:v,intakesleutel:kluisje,
 intakeActief:(key,org)=>d.db.data.careIntake.find(r=>r.key===key&&r.aanbiederId===org&&r.status==='actief')});
`;
for(const store of ['json','sqlite'])test(store+': oude database en payload herstellen geen gestopte deling',t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-care-backup-'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const data=path.join(root,'data'),autoriteit=path.join(root,'autoriteit');
 fs.mkdirSync(data,{mode:0o700});fs.mkdirSync(autoriteit,{mode:0o700});
 fs.writeFileSync(path.join(autoriteit,'.identiteit'),'synthetische-autoriteit',{mode:0o600});
 const env={...process.env,RTG_STORE:store,RTG_DATA_DIR:data,PROEF_AUTORITEIT:autoriteit,RTG_SAVE_MS:'3600000',
 DATABASE_URL:'',PG_URL:'',REDIS_URL:'',RTG_ENC_KEY:'',RTG_BACKUP_DIR:'',RTG_VERRAAD:'',NODE_ENV:'test'};
 const draai=code=>spawnSync(process.execPath,['-e',init+'(async()=>{'+code+'})().catch(e=>{console.error(e);process.exit(1)});'],
  {cwd:ROOT,env,encoding:'utf8',timeout:20000});
 const seed=draai(`const v=maak(),ref=v.bewaar(scope,'SYNTHETISCH OUD');
  d.bewerkCollectie(type,s=>{
   s.careIntake=[{id:scope.intakeId,key:scope.key,aanbiederId:scope.aanbiederId,versie:1,status:'actief',vaultRef:ref}];
   s.careBoekingen=[{id:'synthetische-boeking',key:scope.key,aanbiederId:scope.aanbiederId,intakeId:scope.intakeId,intakeVersie:1}];
  },{duurzaam:true});
  assert.equal(bron(v).voorBoeking(d.db.data.careBoekingen[0]),'SYNTHETISCH OUD');
  const backup=require('./server/opzet/backup')({fs,path,DATA_DIR,db:{leider:true},accounts:{checkpoint(){}},checkpointSqlite(){},checkpointGrootboek(){}});
  assert.equal(await backup.backupData(),true);process.exit(0);`);
 assert.equal(seed.status,0,seed.stderr);
 const dag=fs.readdirSync(path.join(data,'backups')).find(n=>/^\d{4}-\d{2}-\d{2}$/.test(n));
 assert.ok(dag);const snapshot=path.join(root,'snapshot');fs.cpSync(path.join(data,'backups',dag),snapshot,{recursive:true});
 assert.ok(fs.existsSync(path.join(snapshot,'.complete')));
 assert.ok(fs.existsSync(path.join(snapshot,store==='sqlite'?'store.db':'db.json')));
 assert.equal(fs.readdirSync(path.join(snapshot,'bestanden','health-vault')).filter(n=>n.endsWith('.dat')).length,1);
 assert.equal(fs.existsSync(path.join(snapshot,'autoriteit')),false);
 const stop=draai(`const r=d.db.data.careIntake[0];assert.equal(maak().stop(r.vaultRef,scope),true);
  d.bewerkCollectie(type,s=>{s.careIntake[0].status='gestopt';s.careIntake[0].versie++;},{duurzaam:true});process.kill(process.pid,'SIGKILL');`);
 assert.equal(stop.signal,'SIGKILL',stop.stderr);
 const markers=fs.readdirSync(autoriteit).sort().map(n=>[n,fs.readFileSync(path.join(autoriteit,n),'hex')]);
 assert.equal(markers.filter(([n])=>n.endsWith('.stop')).length,1);
 // Destructief uitsluitend binnen deze synthetische wegwerpmap; autoriteit blijft staan.
 fs.rmSync(data,{recursive:true});fs.cpSync(snapshot,data,{recursive:true});
 const herstel=draai(`const v=maak(),r=d.db.data.careIntake[0];assert.equal(r.status,'actief');assert.equal(r.versie,1);
  assert.equal(v.lees(r.vaultRef,scope),null);assert.equal(bron(v).voorBoeking(d.db.data.careBoekingen[0]),null);
  assert.throws(()=>v.bewaar({...scope,versie:2},'TE LAAT'));
  const nieuw={...scope,intakeId:'nieuwe-vrijwillige-deling'},ref=v.bewaar(nieuw,'SYNTHETISCH NIEUW');
  assert.equal(v.lees(ref,nieuw),'SYNTHETISCH NIEUW');assert.equal(v.lees(ref,{...nieuw,aanbiederId:'andere-org'}),null);
  fs.renameSync(path.join(autoriteit,'.identiteit'),path.join(autoriteit,'.tijdelijk'));
  assert.equal(v.lees(ref,nieuw),null);assert.throws(()=>maak());
  fs.renameSync(path.join(autoriteit,'.tijdelijk'),path.join(autoriteit,'.identiteit'));process.exit(0);`);
 assert.equal(herstel.status,0,herstel.stderr);
 assert.deepEqual(fs.readdirSync(autoriteit).sort().map(n=>[n,fs.readFileSync(path.join(autoriteit,n),'hex')]),markers);
});
