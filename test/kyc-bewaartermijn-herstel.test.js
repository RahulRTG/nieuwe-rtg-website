/* De echte bewaartermijnveger met SQLite en bestanden: ook een automatische
   wissing mag geen bewijs vernietigen voordat het dossierbesluit commit. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-kycbewaar-'));
Object.assign(process.env,{RTG_DATA_DIR:tmp,NODE_ENV:'test',RTG_MAGNAAT_TEST:'1'});
delete process.env.DATABASE_URL;delete process.env.PG_URL;
const accounts=require('../server/accounts');accounts.init();
const S=require('../server/accounts/state'),map=path.join(tmp,'uploads');fs.mkdirSync(map);
const identiteitsmap=require('../server/identiteitsmap').maakIdentiteitsmap(map);
const waarschuwingen=[];
const veger=require('../server/bewaarveger').maakBewaarveger({accounts,identiteitsmap,
 db:{data:{live:{}}},save(){},nu:()=>Date.parse('2026-12-09T00:00:00Z'),
 log:{schrijf(n,wat,data){waarschuwingen.push({n,wat,data});}}});
const rij=id=>S.db.prepare('SELECT verified,id_doc,member_state FROM users WHERE id=?').get(id);
async function dossier(naam,status='verified',datum='2020-01-01T00:00:00Z'){
 const u=await accounts.createUser({email:naam+'@voorbeeld.test',password:'geheim1234',realName:'Bewaarproef',tier:'rtg'});
 const scan=u.id+'-100.png',selfie=u.id+'-selfie-100.png';
 for(const n of [scan,selfie])fs.writeFileSync(path.join(map,n),'bewijs '+n);
 accounts.wijzigVerificatie(u.id,{status,docFilename:scan,memberState:{selfie,geverifieerdOp:datum,nationaliteit:'Nederlandse'}});
 return {id:u.id,bestanden:Object.fromEntries([scan,selfie].map(n=>[n,fs.readFileSync(path.join(map,n))]))};
}
function bewaard(d){for(const [n,b] of Object.entries(d.bestanden)){
 assert.ok(fs.existsSync(path.join(map,n)),'bestaand bewijs blijft aanwezig: '+n);
 assert.deepEqual(fs.readFileSync(path.join(map,n)),b);
}}
test.after(()=>{S.db.close();fs.rmSync(tmp,{recursive:true,force:true});});
for(const status of ['verified','rejected'])test(status+': mislukte automatische wissing behoudt rij en bytes, retry slaagt',async()=>{
 const d=await dossier(status,status),voor=rij(d.id);const start=waarschuwingen.length;
 try{
  S.db.exec("CREATE TRIGGER bewaartermijn_weigert BEFORE UPDATE OF member_state ON users BEGIN SELECT RAISE(ABORT,'bewaarbesluit onschrijfbaar'); END");
  try{
   const uit=await veger.veeg();bewaard(d);assert.deepEqual(rij(d.id),voor);
   assert.equal(uit.dossiers,0,'een geweigerde commit is geen gewist dossier');
   assert.ok(waarschuwingen.slice(start).some(r=>r.wat==='bewaarveger-account'));
  }finally{S.db.exec('DROP TRIGGER bewaartermijn_weigert');}
  assert.equal((await veger.veeg()).dossiers,1);
  assert.equal(rij(d.id).verified,status);assert.equal(rij(d.id).id_doc,null);
  assert.deepEqual(accounts.getMemberState(d.id),{geverifieerdOp:'2020-01-01T00:00:00Z',nationaliteit:'Nederlandse'});
  for(const n of Object.keys(d.bestanden))assert.equal(fs.existsSync(path.join(map,n)),false);
  assert.equal((await veger.veeg()).dossiers,0);
 }finally{accounts.deleteUser(d.id);}
});
test('een onleesbare bestandsinventaris is geen toestemming om de rest te wissen',async()=>{
 const d=await dossier('onleesbaar'),voor=rij(d.id),vreemd=path.join(map,d.id+'-vreemde-map');fs.mkdirSync(vreemd);
 try{assert.equal((await veger.veeg()).dossiers,0);bewaard(d);assert.deepEqual(rij(d.id),voor);}
 finally{accounts.deleteUser(d.id);}
});
test('een ongeldige goedkeuringsdatum is geen verlopen bewaartermijn',async()=>{
 const d=await dossier('datum','verified','geen geldige datum'),voor=rij(d.id);
 try{assert.equal((await veger.veeg()).dossiers,0);bewaard(d);assert.deepEqual(rij(d.id),voor);}
 finally{accounts.deleteUser(d.id);}
});
