'use strict';
const assert=require('node:assert/strict');
async function offline(ctx,native,input){
 await ctx.setOffline(true);
 let preserved,confirmed;
 try{
  await input.fill('hallo');
  await native.locator('#uitPaneel').filter({hasText:/verbinding is onderbroken/}).waitFor();
  preserved=(await input.inputValue())==='hallo';
  confirmed=await native.evaluate(()=>RTGVertaler.edgeCheckpoint().saved);
  assert.equal(preserved,true);assert.equal(confirmed,true,'bevestigde lokale opslag blijft offline beschikbaar');
 }finally{await ctx.setOffline(false);}
 const response=native.page().waitForResponse(r=>r.url().endsWith('/api/vertaal')&&r.request().frame()===native);
 await input.dispatchEvent('input');assert.equal((await response).status(),200);
 await native.locator('#uitPaneel').filter({hasText:/hello/i}).waitFor();
 return {draftPreserved:preserved,localCheckpointConfirmed:confirmed,translationResumed:(await input.inputValue())==='hallo'};
}
async function reconcile(page,native,input){
 const key=await native.evaluate(()=>Object.keys(localStorage).find(k=>k.startsWith('rtg_vertaal_eigen_v1:')));
 const interrupt=route=>route.request().frame()===native?route.abort():route.continue();
 await page.route('**/api/vertaal',interrupt);
 try{return await require('./foundation-recovery-checks').reconcile(native,input,key,'RTGVertaler',
  ()=>native.locator('#uitPaneel').filter({hasText:/verbinding is onderbroken/}).waitFor());}
 finally{await page.unroute('**/api/vertaal',interrupt);}
}
async function reopen(page,card,input){
 let release,checked=0;
 const gate=new Promise(resolve=>{release=resolve;});
 const authorize=async route=>{
  if(route.request().frame().url().includes('/apps/vertaler.html')){checked++;await gate;}
  await route.continue();
 };
 await page.route('**/api/auth/me',authorize);
 try{
  await card.getByRole('button',{name:'Werk in Vertaler',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('[data-widget=vertaler] iframe')?.contentWindow.RTGVertaler);
  const hidden=(await input.inputValue())==='';
  assert.equal(hidden,true,'oud werk blijft verborgen voordat nieuwe toegang is bevestigd');
  assert.equal(await page.evaluate(()=>document.querySelector('[data-widget=vertaler] iframe').contentWindow.RTGVertaler.edgeCheckpoint().saved),false);
  release();
  await page.waitForFunction(()=>document.querySelector('[data-widget=vertaler] iframe').contentDocument.querySelector('#invoer').value==='hallo');
  assert.ok(checked>0,'herstel raadpleegt de echte accountpoort opnieuw');
  return {freshAccessChecked:checked>0,restoreBlockedUntilGranted:hidden};
 }finally{release();await page.unroute('**/api/auth/me',authorize);}
}
module.exports={offline,reconcile,reopen};
