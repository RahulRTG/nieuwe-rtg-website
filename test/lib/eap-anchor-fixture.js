'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
module.exports=async t=>{
 const fixture=await require('./eap-witness-fixture')(t,{purpose:'trust-anchor'});
 const keyFile=path.join(fixture.root,'reader.pem');fs.writeFileSync(keyFile,fixture.privateKeys.application,{mode:0o600});
 return {...fixture,get url(){return fixture.url;},
  reader:()=>({url:fixture.url,tenant:'rtg-test',publicKey:fixture.keys.receiver,signingKeyFile:keyFile}),
  async checkpoint(epoch,blocked,checkpointDigest){
   const state=await fixture.inspect(),body={epoch,blocked,checkpointDigest,expectedRevision:state.revision};
   const approval=fixture.envelope('authority','checkpoint',body);
   const out=await fixture.send(fixture.envelope('operator','checkpoint',{...body,approval}));
   assert.equal(out.status,200,JSON.stringify(out));return out.body.result;
  }
 };
};
