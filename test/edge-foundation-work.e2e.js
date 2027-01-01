'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {inrichting}=require('./lib/foundation-route-browser');
const {context}=require('./lib/foundation-kind-browser');
const recovery=require('./lib/foundation-recovery-checks');
const catalog=require('../public/shared/interface/world-widget-catalog.json').apps;
const f=inrichting(test);
const specs=[
 {id:'foundation-cv',page:'cv',api:'RTGFoundationCV',input:'[data-f="naam"]',key:'cv'},
 {id:'foundation-budget',page:'budget',api:'RTGFoundationBudget',input:'#doelnaam',key:'budget'},
 {id:'foundation-presenteren',page:'presenteren',api:'RTGFoundationPresenteren',input:'#onderwerp',key:'presenteren'}
];
async function mount(p,app){
 await p.waitForFunction(()=>window.RTGWidgetOwner&&RTGDs.edgeAansluitingen);
 await p.evaluate(app=>{const el=document.createElement('section');el.id='native-proof';el.className='wd-widget-content';document.querySelector('#main').prepend(el);window.nativeOwner=RTGWidgetOwner.create(app,el);},app);
 await p.locator('#native-proof').getByRole('button',{name:'Werk in '+app.name,exact:true}).click();
}
for(const spec of specs)test(spec.id+': echt ownerwerk, checkpointweigering, hervatten en profielisolatie',{skip:f.skip,timeout:90000},async(t)=>{
 const observations={};
 const ctx=await context(f.browser,f.sessie);let saved;
 const key='rtf_'+spec.key+'_'+f.sessie.code+'_'+f.sessie.profiel.id;
 try{
  const p=await ctx.newPage();p.setDefaultTimeout(15000);await f.land(p,spec.page,f.srv.base);
  await mount(p,catalog.find(a=>a.id===spec.id));
  const card=p.locator('#native-proof'),frame=card.frameLocator('iframe'),input=frame.locator(spec.input);
  await input.fill('Mijn eigen widgetwerk');
  const native=p.frames().find(x=>x.url().includes('/foundation/'+spec.page+'.html?embed'));
  assert.equal(await native.evaluate(api=>window[api].edgeCheckpoint().saved,spec.api),true);
  await p.evaluate(()=>{window.originalNative=document.querySelector('#native-proof iframe').contentDocument;});
  await card.getByRole('button',{name:'Vergroot werkvlak',exact:true}).click();
  assert.equal(await p.evaluate(()=>window.originalNative===document.querySelector('#native-proof iframe').contentDocument),true);
  assert.equal(await input.inputValue(),'Mijn eigen widgetwerk');
  observations['unfinished-work:surface-switch']={sameDocument:await p.evaluate(()=>window.originalNative===document.querySelector('#native-proof iframe').contentDocument),inputPreserved:(await input.inputValue())==='Mijn eigen widgetwerk'};
  await native.evaluate(()=>{window.oldStore=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k.startsWith('rtf_')&&k!=='rtf_sessie')throw new DOMException('Vol','QuotaExceededError');return oldStore.call(this,k,v);};});
  await input.fill('Onbewaard werk blijft open');
  await card.getByRole('button',{name:'Sluit werkvlak',exact:true}).click();
  await card.getByRole('status').filter({hasText:'nog niet bevestigd'}).waitFor();
  assert.equal(await card.locator('iframe').count(),1);assert.equal(await input.inputValue(),'Onbewaard werk blijft open');
  assert.equal(await native.evaluate(api=>window[api].edgeCheckpoint().saved,spec.api),false);
  observations['unfinished-work:save-failure']={checkpointRefused:!(await native.evaluate(api=>window[api].edgeCheckpoint().saved,spec.api)),documentRetained:(await card.locator('iframe').count())===1,draftRetained:(await input.inputValue())==='Onbewaard werk blijft open'};
  await p.route('**/api/rtf/toegang',r=>r.fulfill({status:503,contentType:'application/json',body:'{}'}));
  await native.evaluate(()=>Sessie.toegang());
  await native.evaluate(()=>window.dispatchEvent(new StorageEvent('storage',{key:'rtf_sessie'})));
  assert.equal(await input.inputValue(),'Onbewaard werk blijft open','tijdelijke storing en onveranderd profiel wissen geen invoer');
  assert.equal(await native.evaluate(()=>{const e=new Event('beforeunload',{cancelable:true});window.dispatchEvent(e);return e.defaultPrevented;}),true,'onbewaard werk blijft beschermd tijdens toegangsuitval');
  await p.unroute('**/api/rtf/toegang');await native.evaluate(()=>Sessie.toegang());
  await native.evaluate(()=>{Storage.prototype.setItem=oldStore;});
  observations['interruption-recovery:offline']=await recovery.offline(ctx,native,input,spec.api);
  observations['interruption-recovery:reconcile']=await recovery.reconcile(native,input,key,spec.api);
  await input.fill('Mijn eigen widgetwerk');
  if(spec.page==='presenteren'){
   if(!await frame.locator('#startknop').isVisible())await frame.locator('.rtgdeel-balk').getByRole('button',{name:'Hardop oefenen',exact:true}).click();
   await frame.locator('#startknop').click();await native.waitForFunction(()=>document.querySelector('#klok').textContent!=='00:00');
  }
  const acknowledged=await native.evaluate(api=>window[api].edgeCheckpoint().saved,spec.api);
  await card.getByRole('button',{name:'Sluit werkvlak',exact:true}).click();
  await card.locator('iframe').waitFor({state:'detached'});saved=await p.evaluate(k=>localStorage.getItem(k),key);assert.ok(saved.includes('Mijn eigen widgetwerk'));
  observations['unfinished-work:durable-checkpoint']={acknowledged,stored:saved.includes('Mijn eigen widgetwerk'),disposed:(await card.locator('iframe').count())===0};
  let releaseAccess,checked=0;
  const gate=new Promise(resolve=>{releaseAccess=resolve;});
  await p.route('**/api/rtf/toegang',async route=>{checked++;await gate;await route.continue();});
  await card.getByRole('button',{name:/^Werk in /}).click();
  await p.waitForFunction(api=>{const f=document.querySelector('#native-proof iframe');return f&&f.contentWindow[api];},spec.api);
  const beforeAccess=(await input.inputValue())!=='Mijn eigen widgetwerk';
  assert.equal(beforeAccess,true,'bewaard werk blijft verborgen voordat de nieuwe toegang bevestigd is');
  releaseAccess();
  await input.waitFor({state:'attached'});await p.waitForFunction(({sel})=>document.querySelector('#native-proof iframe').contentDocument.querySelector(sel)?.value==='Mijn eigen widgetwerk',{sel:spec.input});
  assert.ok(checked>0,'heropenen raadpleegt de echte toegangspoort');
  await p.unroute('**/api/rtf/toegang');
  observations['interruption-recovery:reauthorize']={freshAccessChecked:checked>0,restoreBlockedUntilGranted:beforeAccess};
  observations['interruption-recovery:restart']={restoredInput:(await input.inputValue())==='Mijn eigen widgetwerk'};
  if(spec.page==='presenteren')assert.equal(await frame.locator('#startknop').innerText(),'Verder','oefenklok hervat alleen na bediening');
  const resumed=p.frames().find(x=>x.url().includes('/foundation/'+spec.page+'.html?embed'));
  await p.route('**/api/rtf/toegang',r=>r.fulfill({status:403,contentType:'application/json',body:JSON.stringify({toegestaan:false,reden:'Toegang ingetrokken'})}));
  await resumed.evaluate(()=>Sessie.toegang());
  assert.equal(await input.inputValue(),'','ingetrokken toegang wist oude invoer');
  assert.equal(await resumed.evaluate(api=>window[api].edgeCheckpoint().saved,spec.api),false);
  await p.unroute('**/api/rtf/toegang');
  // Meet de intrekking in dezelfde browsertaak: de profielwisseling mag daarna navigeren.
  const revoked=await p.evaluate(({session,key})=>{
   const original=document.querySelector('#native-proof iframe');
   Sessie.zet(session);
   return {removed:!!original&&!original.isConnected,stored:localStorage.getItem(key)};
  },{session:f.ouder,key});
  assert.equal(revoked.removed,true,'profielwisseling ontlaadt het oorspronkelijke werkvlak direct');
  assert.equal(revoked.stored,saved,'intrekking wist geen opgeslagen eigenaarwerk');
 }finally{await ctx.close();}
 const other=await context(f.browser,f.ouder);
 try{
  await other.addInitScript(({key,saved})=>localStorage.setItem(key,saved),{key,saved});
  const p=await other.newPage();await f.land(p,spec.page,f.srv.base);await mount(p,catalog.find(a=>a.id===spec.id));
  const input=p.locator('#native-proof').frameLocator('iframe').locator(spec.input);await input.waitFor({state:'attached'});
  assert.notEqual(await input.inputValue(),'Mijn eigen widgetwerk');
  observations['unfinished-work:owner-isolation']={draftHidden:(await input.inputValue())!=='Mijn eigen widgetwerk',savedContentHidden:!(await p.locator('#native-proof').frameLocator('iframe').locator('body').innerText()).includes('Mijn eigen widgetwerk')};
 }finally{await other.close();}
 require('../scripts/lib/experience/widget-proofs').observeFoundation(t,spec.id,observations,f.browser.version(),f.browser.browserType().name());
});
