/* Echte SQLite, uploadroutes, bestanden en de gewone opstart-/uurveger.
   Een onbekend of onleesbaar dossier is nooit een leeg dossier. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-kycrest-'));
Object.assign(process.env,{RTG_DATA_DIR:tmp,NODE_ENV:'test',RTG_MAGNAAT_TEST:'1'});
delete process.env.DATABASE_URL;delete process.env.PG_URL;
const accounts=require('../server/accounts');accounts.init();
const S=require('../server/accounts/state'),map=path.join(tmp,'uploads');fs.mkdirSync(map);
const waarschuwingen=[];
const veger=require('../server/opzet/bewaarveger')({accounts,UPLOAD_DIR:map,
 db:{data:{live:{}}},save(){},log:{warn(m){waarschuwingen.push(m);},schrijf(n,wat,d){waarschuwingen.push({n,wat,d});}}});
const rij=id=>S.db.prepare('SELECT verified,id_doc,member_state FROM users WHERE id=?').get(id);
async function dossier(naam){
 const u=await accounts.createUser({email:naam+'@voorbeeld.test',password:'geheim1234',realName:'Restantenproef',tier:'rtg'});
 const scan=u.id+'-100.png',selfie=u.id+'-selfie-100.png',rest=u.id+'-200.png';
 const md={selfie,behouden:'inhoud',geverifieerdOp:new Date().toISOString()};
 for(const n of [scan,selfie,rest])fs.writeFileSync(path.join(map,n),'bewijs '+n);
 accounts.wijzigVerificatie(u.id,{status:'pending',docFilename:scan,memberState:md});
 return {id:u.id,scan,selfie,rest,md,bytes:Object.fromEntries([scan,selfie,rest].map(n=>[n,fs.readFileSync(path.join(map,n))]))};
}
function bewaard(d,namen=Object.keys(d.bytes)){
 for(const n of namen)assert.deepEqual(fs.readFileSync(path.join(map,n)),d.bytes[n],n);
}
test.after(()=>{S.db.close();fs.rmSync(tmp,{recursive:true,force:true});});
test('zonder uploadretry verdwijnen alleen restanten; actuele verwijzingen en onbekende eigenaars blijven',async()=>{
 await veger.veeg();const d=await dossier('rest'),voor=rij(d.id);
 const onbekend=['0'+d.id+'-200.png','9007199254740993-200.png','999999999-200.png','geen-id.png'];
 for(const n of onbekend)fs.writeFileSync(path.join(map,n),'onbekende eigenaar');
 try{
  assert.equal((await veger.veeg()).dossiers,1);
  assert.equal(fs.existsSync(path.join(map,d.rest)),false);
  bewaard(d,[d.scan,d.selfie]);assert.deepEqual(accounts.getMemberState(d.id),d.md);
  assert.equal(rij(d.id).verified,voor.verified);assert.equal(rij(d.id).id_doc,d.scan);
  assert.notEqual(rij(d.id).member_state,voor.member_state,'ook na afmelden blijft de oorspronkelijke uploadbasis ongeldig');
  for(const n of onbekend)assert.equal(fs.readFileSync(path.join(map,n),'utf8'),'onbekende eigenaar');
  const na=rij(d.id);assert.equal((await veger.veeg()).dossiers,0);assert.deepEqual(rij(d.id),na);
 }finally{accounts.deleteUser(d.id);}
});
test('een geweigerde restantencommit wist niets; de volgende gewone ronde herstelt',async()=>{
 const d=await dossier('commit'),voor=rij(d.id);
 try{
  S.db.exec("CREATE TRIGGER restplan_weigert BEFORE UPDATE OF member_state ON users BEGIN SELECT RAISE(ABORT,'restplan onschrijfbaar'); END");
  try{assert.equal((await veger.veeg()).dossiers,0);bewaard(d);assert.deepEqual(rij(d.id),voor);}
  finally{S.db.exec('DROP TRIGGER restplan_weigert');}
  assert.equal((await veger.veeg()).dossiers,1);bewaard(d,[d.scan,d.selfie]);
  assert.equal(fs.existsSync(path.join(map,d.rest)),false);
 }finally{accounts.deleteUser(d.id);}
});
test('een nog niet afgemelde wisopdracht wordt niet vervangen door een nieuw restantenplan',async()=>{
 const d=await dossier('lopend'),identiteitsmap=require('../server/identiteitsmap').maakIdentiteitsmap(map);
 const wiswerk=require('../server/verificatie-wiswerk')({accounts,identiteitsmap});
 const md=accounts.getMemberState(d.id),taak=wiswerk.plan(d.id,md,[d.scan,d.selfie]);accounts.saveMemberState(d.id,md);
 const later=d.id+'-300.png';fs.writeFileSync(path.join(map,later),'later restant');
 try{
  S.db.exec("CREATE TRIGGER restack_weigert BEFORE UPDATE OF member_state ON users BEGIN SELECT RAISE(ABORT,'restack onschrijfbaar'); END");
  try{for(let i=0;i<2;i++){
   assert.equal((await veger.veeg()).dossiers,0);
   assert.equal(accounts.getMemberState(d.id).verificatieWiswerk.id,taak);
   assert.equal(fs.existsSync(path.join(map,d.rest)),false);
   assert.equal(fs.readFileSync(path.join(map,later),'utf8'),'later restant');bewaard(d,[d.scan,d.selfie]);
  }}finally{S.db.exec('DROP TRIGGER restack_weigert');}
  assert.equal((await veger.veeg()).dossiers,2);
  assert.equal(fs.existsSync(path.join(map,later)),false);bewaard(d,[d.scan,d.selfie]);
  assert.deepEqual(accounts.getMemberState(d.id),d.md);
 }finally{accounts.deleteUser(d.id);}
});
for(const inhoud of ['RTGV2:beschadigd','null','[]'])test('onleesbaar dossier '+inhoud+' blokkeert wissing en upload zonder byteverlies',async()=>{
 const d=await dossier('onleesbaar'+Buffer.from(inhoud).toString('hex'));
 S.db.prepare('UPDATE users SET verified=?,member_state=? WHERE id=?').run('verified',inhoud,d.id);
 const voor=rij(d.id),web=require('../server/web'),app=web();
 require('../server/routes/auth/verificatie')({app,express:web,accounts,UPLOAD_DIR:map,fs,path,crypto:require('node:crypto'),
  auth(req,res,next){req.session={account:{id:d.id}};next();}});
 app.use((err,req,res,next)=>res.status(err.status||500).json({code:err.code}));
 const srv=await new Promise(r=>{const s=app.listen(0,'127.0.0.1',()=>r(s));});
 try{
  assert.throws(()=>accounts.getMemberState(d.id,{streng:true}),e=>e.code==='KYC_DOSSIER_ONLEESBAAR'&&e.status===503);
  assert.equal((await veger.veeg()).dossiers,0);bewaard(d);assert.deepEqual(rij(d.id),voor);
  const namen=fs.readdirSync(map).sort();
  for(const route of ['/api/verify/upload','/api/verify/selfie']){
   const r=await fetch('http://127.0.0.1:'+srv.address().port+route,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({image:'data:image/png;base64,aGVsbG8='})});
   assert.equal(r.status,503);assert.equal((await r.json()).code,'KYC_DOSSIER_ONLEESBAAR');
  }
  assert.deepEqual(fs.readdirSync(map).sort(),namen);bewaard(d);assert.deepEqual(rij(d.id),voor);
  assert.ok(waarschuwingen.some(x=>x.d?.fout==='KYC_DOSSIER_ONLEESBAAR'));
 }finally{await new Promise(r=>{srv.close(r);srv.closeAllConnections();});accounts.deleteUser(d.id);}
});
test('ongeldige fysieke inventaris bewaart dossier en alle bytes',async()=>{
 const d=await dossier('inventaris'),voor=rij(d.id);fs.mkdirSync(path.join(map,d.id+'-vreemde-map'));
 try{assert.equal((await veger.veeg()).dossiers,0);bewaard(d);assert.deepEqual(rij(d.id),voor);}
 finally{accounts.deleteUser(d.id);}
});

test('een onleesbaar dossier verhindert het herstel van een ander bekend account niet',async()=>{
 const stuk=await dossier('stuk'),goed=await dossier('ander-gezond');
 S.db.prepare('UPDATE users SET member_state=? WHERE id=?').run('RTGV2:kapot',stuk.id);
 const voor=rij(stuk.id);
 try{
  assert.equal((await veger.veeg()).dossiers,1);bewaard(stuk);assert.deepEqual(rij(stuk.id),voor);
  assert.equal(fs.existsSync(path.join(map,goed.rest)),false);bewaard(goed,[goed.scan,goed.selfie]);
  assert.deepEqual(accounts.getMemberState(goed.id),goed.md);
 }finally{accounts.deleteUser(stuk.id);accounts.deleteUser(goed.id);}
});
