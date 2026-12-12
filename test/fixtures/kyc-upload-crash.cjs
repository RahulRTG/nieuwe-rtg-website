/* Gewone uploadhandler pauzeert na de echte bestandsaanmaak. De ouder doodt
   het proces vóór de accountmutatie en herstart daarna de gewone server. */
'use strict';
const fs=require('node:fs'),path=require('node:path');
const accounts=require('../../server/accounts');accounts.init();
const uploads=path.join(process.env.RTG_DATA_DIR,'uploads');fs.mkdirSync(uploads,{recursive:true});
(async()=>{
 const u=await accounts.createUser({email:'uploadcrash@voorbeeld.test',password:'geheim1234',realName:'Uploadcrash',tier:'rtg'});
 const scan=u.id+'-100.png',selfie=u.id+'-selfie-100.png',ander=(u.id+1000)+'-100.png';
 for(const naam of [scan,selfie,ander])fs.writeFileSync(path.join(uploads,naam),'bestaand bewijs '+naam);
 const md={selfie,behouden:'ander dossierwerk'};
 accounts.wijzigVerificatie(u.id,{status:'pending',docFilename:scan,memberState:md});
 const schrijf=fs.writeFileSync;
 fs.writeFileSync=function(bestand,...args){
  const uit=schrijf.call(fs,bestand,...args);
  if(path.dirname(String(bestand))===uploads){
   process.send({gebeurtenis:'uploadGeschreven',naam:path.basename(String(bestand))});
   Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,20000);
   throw new Error('Ouder heeft het crashpunt niet afgebroken.');
  }
  return uit;
 };
 const web=require('../../server/web'),app=web();
 require('../../server/routes/auth/verificatie')({app,express:web,accounts,UPLOAD_DIR:uploads,fs,path,crypto:require('node:crypto'),
  auth(req,res,next){req.session={account:{id:u.id}};next();}});
 const srv=await new Promise(r=>{const s=app.listen(0,'127.0.0.1',()=>r(s));});
 process.send({gebeurtenis:'gereed',id:u.id,scan,selfie,ander,md,basis:'http://127.0.0.1:'+srv.address().port});
})().catch(e=>{console.error(e);process.exitCode=1;process.disconnect();});
