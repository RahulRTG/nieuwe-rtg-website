/* Een geweigerd KYC-besluit mag de bestaande scan en selfie niet vernietigen.
 * Echte HTTP-upload, echte SQLite-trigger op de tweede schrijfzin, daarna
 * herstart en retry. De bestanden worden als bytes vergeleken, niet alleen
 * via verwijzingen uit een in-memory dossier.
 */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {DatabaseSync}=require('node:sqlite');
const {startServer,stopHard,kantoorAlsPersoon,verwachtServerfout}=require('./helper');
const PNG='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M8AAAMCAoHf3ZQAAAAASUVORK5CYII=';

test('mislukte afwijzing behoudt bewijs; na herstart kan de echte afwijzing slagen',async()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-kycbesluit-'));let srv,db;
 const start=()=>startServer({env:{RTG_DATA_DIR:tmp,RTG_STORE:'json',SMTP_URL:'',RTG_AI_UIT:'1'}});
 const post=async(pad,body,token)=>{
  const r=await fetch(srv.base+pad,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
  return {status:r.status,body:await r.json()};
 };
 try{
  srv=await start();
  const reg=await post('/api/auth/register',{name:'Herstelproef',email:'kycbesluit@voorbeeld.test',password:'geheim1234',geboortedatum:'1990-03-03',pasApp:'rtg'});
  assert.ok(reg.body.token);const id=reg.body.state.user.id;
  for(const pad of ['/api/verify/upload','/api/verify/selfie'])assert.equal((await post(pad,{image:PNG},reg.body.token)).status,200);
  let office=await kantoorAlsPersoon(srv.base,'RTG-OFFICE');assert.ok(office);
  db=new DatabaseSync(path.join(tmp,'rtg.db'));
  const rij=()=>db.prepare('SELECT verified,id_doc,member_state FROM users WHERE id=?').get(id);
  const voor=rij(),map=path.join(tmp,'uploads');
  const bestanden=Object.fromEntries(fs.readdirSync(map).filter(n=>n.startsWith(id+'-')).map(n=>[n,fs.readFileSync(path.join(map,n))]));
  assert.equal(Object.keys(bestanden).length,2);
  for(const decision of [undefined,'',null,'goedkeuren']){
   assert.equal((await post('/api/office/verify',{userId:id,decision},office)).status,400,
    'een ontbrekend of onbekend besluit is geen afwijzing');
   assert.deepEqual(rij(),voor);
   for(const [naam,bytes] of Object.entries(bestanden)) assert.deepEqual(fs.readFileSync(path.join(map,naam)),bytes);
  }
  db.exec('CREATE TRIGGER kyc_besluit_weigert BEFORE UPDATE OF member_state ON users WHEN NEW.id='+Number(id)+" BEGIN SELECT RAISE(ABORT,'dossier onschrijfbaar'); END");
  verwachtServerfout(/"fout":"dossier onschrijfbaar".*"p":"\/api\/office\/verify"/,
    'Deze echte SQLite-trigger weigert bewust de tweede schrijfzin van het KYC-besluit.');
  const fout=await post('/api/office/verify',{userId:id,decision:'reject'},office);
  assert.equal(fout.status,500);
  assert.deepEqual(rij(),voor,'status, verwijzing en dossier zijn niet gedeeltelijk gewijzigd');
  const spoor=JSON.parse(fs.readFileSync(path.join(tmp,'db.json'),'utf8')).inzageLog
    .find(r=>r.bron==='backoffice/verificaties'&&r.overId===String(id));
  assert.match(spoor.waarom,/KYC-voornemen/);
  assert.doesNotMatch(spoor.waarom,/bewijs gewist/,'een weigering krijgt geen verzonnen voltooiing');
  for(const [naam,bytes] of Object.entries(bestanden)){
   assert.ok(fs.existsSync(path.join(map,naam)),'een niet opgeslagen besluit wist geen '+naam);
   assert.deepEqual(fs.readFileSync(path.join(map,naam)),bytes);
  }
  db.exec('DROP TRIGGER kyc_besluit_weigert');
  await stopHard(srv.child);srv=null;srv=await start();
  office=await kantoorAlsPersoon(srv.base,'RTG-OFFICE');assert.ok(office);
  const goed=await post('/api/office/verify',{userId:id,decision:'reject'},office);
  assert.equal(goed.status,200);assert.equal(rij().verified,'rejected');assert.equal(rij().id_doc,null);
  assert.deepEqual(fs.readdirSync(map).filter(n=>n.startsWith(id+'-')),[]);
 }finally{if(db)db.close();if(srv)await stopHard(srv.child);fs.rmSync(tmp,{recursive:true,force:true});}
});

test('het echte kantoor weigert beide besluiten bij een onleesbaar dossier en bewaart de bytes',async()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-kyconleesbaar-'));let srv,db;
 const post=async(pad,body,token)=>{
  const r=await fetch(srv.base+pad,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body)});
  return {status:r.status,body:await r.json()};
 };
 try{
  srv=await startServer({env:{RTG_DATA_DIR:tmp,RTG_STORE:'json',SMTP_URL:'',RTG_AI_UIT:'1'}});
  const reg=await post('/api/auth/register',{name:'Beschadigd dossier',email:'kyconleesbaar@voorbeeld.test',password:'geheim1234',geboortedatum:'1990-03-03',pasApp:'rtg'},'');
  assert.ok(reg.body.token);const id=reg.body.state.user.id;
  for(const pad of ['/api/verify/upload','/api/verify/selfie'])assert.equal((await post(pad,{image:PNG},reg.body.token)).status,200);
  const office=await kantoorAlsPersoon(srv.base,'RTG-OFFICE');assert.ok(office);
  db=new DatabaseSync(path.join(tmp,'rtg.db'));const map=path.join(tmp,'uploads');
  const bestanden=Object.fromEntries(fs.readdirSync(map).filter(n=>n.startsWith(id+'-')).map(n=>[n,fs.readFileSync(path.join(map,n))]));
  assert.equal(Object.keys(bestanden).length,2);
  const rij=()=>db.prepare('SELECT verified,id_doc,member_state FROM users WHERE id=?').get(id);
  verwachtServerfout(/Het verificatiedossier is niet betrouwbaar leesbaar/,
   'Een bewust beschadigd dossier mag nooit als leeg dossier worden goedgekeurd of afgewezen.');
  for(const inhoud of ['RTGV2:beschadigd','null','[]']){
   db.prepare('UPDATE users SET member_state=? WHERE id=?').run(inhoud,id);const voor=rij();
   for(const decision of ['approve','reject']){
    assert.equal((await post('/api/office/verify',{userId:id,decision},office)).status,503);
    assert.deepEqual(rij(),voor);
    for(const [naam,bytes] of Object.entries(bestanden))assert.deepEqual(fs.readFileSync(path.join(map,naam)),bytes);
   }
  }
 }finally{if(db)db.close();if(srv)await stopHard(srv.child);fs.rmSync(tmp,{recursive:true,force:true});}
});
