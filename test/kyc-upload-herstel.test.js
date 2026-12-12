/* Echte uploadhandlers, SQLite en versleutelde bestanden. De sessie is alleen
   de ingang van deze gerichte proef; de gewone browserproef bewaakt de login. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-kycupload-'));
process.env.RTG_DATA_DIR=tmp;process.env.NODE_ENV='test';process.env.RTG_MAGNAAT_TEST='1';
process.env.RTG_ENC_KEY='b'.repeat(64);delete process.env.DATABASE_URL;delete process.env.PG_URL;
const accounts=require('../server/accounts');accounts.init();
const S=require('../server/accounts/state'),web=require('../server/web');
const uploads=path.join(tmp,'uploads');
const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M8AAAMCAoHf3ZQAAAAASUVORK5CYII=';

test('uploadvervanging bewaart bewijs bij schrijfuitval en overschrijft nooit een gelijktijdige naam',async t=>{
 const u=await accounts.createUser({email:'upload@voorbeeld.test',password:'geheim1234',realName:'Uploadproef',tier:'rtg'});
 accounts.saveMemberState(u.id,{behouden:'ander dossierwerk'});
 const app=web();
 require('../server/routes/auth/verificatie')({app,express:web,accounts,UPLOAD_DIR:uploads,fs,path,crypto:require('node:crypto'),
  auth(req,res,next){req.session={account:{id:u.id}};next();}});
 app.use((err,req,res,next)=>res.status(err.status||500).json({error:err.message}));
 const srv=await new Promise((ja,nee)=>{const s=app.listen(0,'127.0.0.1',()=>ja(s));s.on('error',nee);});
 const basis='http://127.0.0.1:'+srv.address().port;
 const post=async route=>{const r=await fetch(basis+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({image})});return {status:r.status,body:await r.json()};};
 const row=()=>S.db.prepare('SELECT verified,id_doc,member_state FROM users WHERE id=?').get(u.id);
 const refs=()=>[accounts.getUserById(u.id).id_doc,accounts.getMemberState(u.id).selfie].filter(Boolean).sort();
 const namen=()=>fs.readdirSync(uploads).filter(n=>n.startsWith(u.id+'-')).sort();
 const naam=soort=>soort==='scan'?accounts.getUserById(u.id).id_doc:accounts.getMemberState(u.id).selfie;
 try{
  for(const [soort,route] of [['scan','/api/verify/upload'],['selfie','/api/verify/selfie']]){
   await t.test(soort+': twee uploads op dezelfde milliseconde krijgen verschillende bestanden',async()=>{
    const now=Date.now,zelfdeTijd=now();let eerste,tweede;
    try{
     Date.now=()=>zelfdeTijd;
     assert.equal((await post(route)).status,200);eerste=naam(soort);
     assert.equal((await post(route)).status,200);tweede=naam(soort);
    }finally{Date.now=now;}
    assert.notEqual(eerste,tweede);assert.deepEqual(namen(),refs());
    const bytes=fs.readFileSync(path.join(uploads,tweede));
    assert.deepEqual(require('../server/kluis').ontsleutelBestand(bytes,tweede),Buffer.from(image.split(',')[1],'base64'));
    assert.equal(fs.statSync(path.join(uploads,tweede)).mode&0o777,0o600);
    assert.equal(fs.statSync(uploads).mode&0o777,0o700);
   });
  }
  for(const [soort,route] of [['scan','/api/verify/upload'],['selfie','/api/verify/selfie']]){
   await t.test(soort+': een geweigerde dossierstap behoudt de rij en bytes; retry ruimt de mislukte upload mee op',async()=>{
    const voor=row(),oud=Object.fromEntries(namen().map(n=>[n,fs.readFileSync(path.join(uploads,n))]));
    S.db.exec("CREATE TRIGGER upload_dossier_weigert BEFORE UPDATE OF member_state ON users BEGIN SELECT RAISE(ABORT,'uploaddossier onschrijfbaar'); END");
    try{
     const r=await post(route);assert.equal(r.status,500);assert.match(r.body.error,/uploaddossier onschrijfbaar/);
     assert.deepEqual(row(),voor,'ook de voorafgaande verificatiestatus en scanverwijzing zijn teruggerold');
     for(const [n,b] of Object.entries(oud))assert.deepEqual(fs.readFileSync(path.join(uploads,n)),b);
    }finally{S.db.exec('DROP TRIGGER upload_dossier_weigert');}
    assert.equal((await post(route)).status,200);
    assert.deepEqual(namen(),refs(),'de volgende bevestigde upload laat alleen beide huidige verwijzingen staan');
    assert.equal(accounts.getMemberState(u.id).behouden,'ander dossierwerk');
    assert.equal(accounts.getMemberState(u.id).verificatieWiswerk,undefined);
    const andere=Object.keys(oud).find(n=>soort==='scan'?n.includes('-selfie-'):!n.includes('-selfie-'));
    assert.deepEqual(fs.readFileSync(path.join(uploads,andere)),oud[andere]);
   });
  }
  await t.test('een tijdens de sessie verwijderd account kan geen nieuw bestand opslaan',async()=>{
   accounts.deleteUser(u.id);const voor=namen();
   for(const route of ['/api/verify/upload','/api/verify/selfie'])assert.equal((await post(route)).status,401);
   assert.deepEqual(namen(),voor);
  });
 }finally{await new Promise(r=>{srv.close(r);srv.closeAllConnections();});S.db.close();fs.rmSync(tmp,{recursive:true,force:true});}
});
