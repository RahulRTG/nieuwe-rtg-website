'use strict';
const assert=require('node:assert/strict');
async function offline(ctx,native,input,api){
 const before=await input.inputValue();let refused=false;
 await ctx.setOffline(true);
 try{
  await native.evaluate(()=>Sessie.toegang());
  assert.equal(await input.inputValue(),before);
  refused=!(await native.evaluate(api=>window[api].edgeCheckpoint().saved,api));
  assert.equal(refused,true);
 }finally{await ctx.setOffline(false);}
 const access=await native.evaluate(()=>Sessie.toegang());
 assert.equal(access.toegestaan,true);
 const preserved=(await input.inputValue())===before;
 assert.equal(preserved,true);
 return {draftPreserved:preserved,checkpointRefusedOffline:refused,accessRechecked:access.toegestaan===true};
}
async function reconcile(native,input,key,api,settle){
 await native.evaluate(key=>{
  const read=Storage.prototype.getItem,write=Storage.prototype.setItem;
  window.reconcileProbe={writes:0,blocked:false,restore(){Storage.prototype.getItem=read;Storage.prototype.setItem=write;}};
  Storage.prototype.setItem=function(k,v){if(k===key){reconcileProbe.writes++;write.call(this,k,v);reconcileProbe.blocked=true;}else write.call(this,k,v);};
  Storage.prototype.getItem=function(k){if(k===key&&reconcileProbe.blocked)throw new Error('Controle na opslag onderbroken');return read.call(this,k);};
 },key);
 try{
  await input.fill('Bewaard maar nog niet bevestigd');
  if(settle)await settle();
  const unknownRefused=!(await native.evaluate(api=>window[api].edgeCheckpoint().saved,api));
  assert.equal(unknownRefused,true);
  assert.equal(await native.evaluate(()=>reconcileProbe.writes),1);
  await native.evaluate(()=>{reconcileProbe.blocked=false;});
  const confirmed=await native.evaluate(api=>window[api].edgeCheckpoint().saved,api);
  assert.equal(confirmed,true);
  const singleWrite=(await native.evaluate(()=>reconcileProbe.writes))===1;
  assert.equal(singleWrite,true);
  assert.ok((await native.evaluate(key=>localStorage.getItem(key),key)).includes('Bewaard maar nog niet bevestigd'));
  return {unknownRefused,ownerReadbackConfirmed:confirmed,noRepeatedWrite:singleWrite};
 }finally{await native.evaluate(()=>reconcileProbe.restore());}
}
module.exports={offline,reconcile};
