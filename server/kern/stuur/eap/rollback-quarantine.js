/* A detected rollback is a durable incident, not a transient request failure.
   Release uses the existing offline recovery review, never a successful retry. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {DATA_DIR}=require('../../../db/opslag');
function sync(dir){const fd=fs.openSync(dir,'r');try{fs.fsyncSync(fd);}finally{fs.closeSync(fd);}}
module.exports=()=>{
 const dir=path.join(DATA_DIR,'.eap-restore-block');
 try{fs.mkdirSync(dir,{mode:0o700});}catch(e){if(e.code==='EEXIST')return;throw e;}
 // Persist the blocking directory first. Even a crash before restore-id is
 // written leaves execution closed; an operator must complete recovery setup.
 sync(DATA_DIR);
 const fd=fs.openSync(path.join(dir,'restore-id'),'wx',0o600);
 try{fs.writeFileSync(fd,'epoch-incident-'+crypto.randomUUID()+'\n');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
 sync(dir);
};
