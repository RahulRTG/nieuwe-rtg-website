'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {startServer,stop,laadPlaywright,startBrowser,geenBrowser}=require('./helper');
const {edgeKeuze}=require('./edge-weergave-helper');
const pw=laadPlaywright();
test('Native widgets behouden echte invoer op mobiel, begrenzen documenten en wissen bij sessiewissel',{skip:geenBrowser(pw),timeout:120000},async(t)=>{
 const observations={};
 const srv=await startServer({env:{RTG_AI_UIT:'1',ANTHROPIC_API_KEY:''}});let browser;
 try {
  const response=await fetch(srv.base+'/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Widget eigenaar',email:'native'+Date.now()+'@test.example',phone:'0612345678',password:'geheim123',geboortedatum:'1980-05-05',tier:'rtg',pasApp:'rtg'})});
  assert.equal(response.status,200);const account=await response.json();
  browser=await startBrowser(pw);const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block'});
  await ctx.addInitScript(token=>{localStorage.setItem('rtg_member_token',token);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},account.token);
  const page=await ctx.newPage();page.setDefaultTimeout(15000);
  await page.goto(srv.base+'/apps/rtg.html');await page.getByRole('button',{name:'Open Edge',exact:true}).click();
  await edgeKeuze(page,'Edge stand','werkruimte');await page.getByRole('button',{name:'Toon Widgets',exact:true}).click();
  await page.getByRole('button',{name:'Wijzig widgets',exact:true}).click();
  for(const id of ['vertaler','foundation-kleuren','foundation-memorie'])await page.locator('[data-widget-keuze="'+id+'"]').check();
  await page.getByRole('button',{name:'Wijzig widgets',exact:true}).click();
  const card=page.locator('.ds-edgewerk__widgets [data-widget="vertaler"]');
  assert.equal(await card.locator('iframe').count(),0,'geen automatisch document of verzoek');
  await card.getByRole('button',{name:'Werk in Vertaler',exact:true}).click();
  const frame=card.frameLocator('iframe'),input=frame.locator('#invoer');await frame.locator('#taalVan option').nth(9).waitFor({state:'attached'});await input.fill('hallo');
  await frame.locator('#uitPaneel').filter({hasText:/hello/i}).waitFor();
  await frame.locator('#bewaarZin').click();
  await frame.locator('#bewaard').filter({hasText:/hallo/i}).waitFor();
  assert.ok(await page.evaluate(()=>localStorage.getItem(Object.keys(localStorage).find(k=>k.startsWith('rtg_vertaal_eigen_v1:'))).includes('hallo')),'eigen bewaarhandeling werkt vanuit de widget');
  await page.evaluate(()=>{window.widgetDocument=document.querySelector('[data-widget=vertaler] iframe').contentDocument;});
  await page.evaluate(()=>window.dispatchEvent(new StorageEvent('storage',{key:'app_session_settings'})));
  assert.equal(await input.inputValue(),'hallo','opslagruis sluit geen open eigenaarwerk');
  await card.getByRole('button',{name:'Vergroot werkvlak',exact:true}).click();assert.equal(await input.inputValue(),'hallo');
  await card.getByRole('button',{name:'Vergroot werkvlak',exact:true}).click();
  await page.getByRole('button',{name:'Wijzig widgets',exact:true}).click();
  await page.locator('[data-widget-keuze="vertaler"]').click();
  assert.equal(await page.locator('[data-widget-keuze="vertaler"]').isChecked(),true,'wijzigen verliest geen geopend werk');
  assert.equal(await input.inputValue(),'hallo');
  await page.getByRole('button',{name:'Wijzig widgets',exact:true}).click();
  const nativeFrame=page.frames().find(f=>f.url().includes('/apps/vertaler.html'));
  const originalDocument=await card.locator('iframe').elementHandle();
  await nativeFrame.evaluate(()=>{window.savedSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k.startsWith('rtg_vertaal_eigen_v1:'))throw new DOMException('Vol','QuotaExceededError');return window.savedSet.call(this,k,v);};});
  await input.fill('Concept bij volle opslag');
  await card.getByRole('button',{name:'Sluit werkvlak',exact:true}).click();
  await card.getByRole('status').filter({hasText:/nog niet bevestigd/}).waitFor();
  observations['unfinished-work:save-failure']={checkpointRefused:!(await nativeFrame.evaluate(()=>RTGVertaler.edgeCheckpoint().saved)),
    documentRetained:await originalDocument.evaluate(el=>el.isConnected),draftRetained:(await input.inputValue())==='Concept bij volle opslag'};
  await nativeFrame.evaluate(()=>{Storage.prototype.setItem=window.savedSet;delete window.savedSet;});
  const recovery=require('./lib/vertaler-recovery-checks');
  observations['interruption-recovery:offline']=await recovery.offline(ctx,nativeFrame,input);
  observations['interruption-recovery:reconcile']=await recovery.reconcile(page,nativeFrame,input);
  await input.fill('hallo');await frame.locator('#uitPaneel').filter({hasText:/hello/i}).waitFor();
  observations['unfinished-work:surface-switch']={sameDocument:await page.evaluate(()=>window.widgetDocument===document.querySelector('[data-widget=vertaler] iframe').contentDocument),inputPreserved:(await input.inputValue())==='hallo'};
  const acknowledged=await page.evaluate(()=>document.querySelector('[data-widget=vertaler] iframe').contentWindow.RTGVertaler.edgeCheckpoint().saved);
  const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.startsWith('rtg_vertaal_eigen_v1:')))).draft.text==='hallo');
  await card.getByRole('button',{name:'Sluit werkvlak',exact:true}).click();
  await card.locator('iframe').waitFor({state:'detached'});
  observations['unfinished-work:durable-checkpoint']={acknowledged,stored,disposed:(await card.locator('iframe').count())===0};
  observations['interruption-recovery:reauthorize']=await recovery.reopen(page,card,input);
  await input.waitFor();await page.waitForFunction(()=>document.querySelector('[data-widget=vertaler] iframe').contentDocument.querySelector('#invoer').value==='hallo');
  assert.equal(await input.inputValue(),'hallo','eigenaar herstelt werk na werkelijk ontladen');
  observations['interruption-recovery:restart']={restoredInput:(await input.inputValue())==='hallo'};
  const budget=page.locator('.ds-edgewerk__widgets [data-widget="foundation-kleuren"]');
  await budget.getByRole('button',{name:'Werk in Kleuren en vormen',exact:true}).click();
  await budget.locator('iframe').waitFor();
  const third=page.locator('.ds-edgewerk__widgets [data-widget="foundation-memorie"]');
  await third.getByRole('button',{name:/Werk in/}).click();assert.equal(await third.locator('iframe').count(),0,'harde grens zonder stille verwijdering');
  assert.equal(await input.inputValue(),'hallo');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'geen horizontale overflow');
  if(process.env.RTG_WIDGET_SCREENSHOT){await card.scrollIntoViewIfNeeded();await page.screenshot({path:process.env.RTG_WIDGET_SCREENSHOT});}
  await page.evaluate(()=>{localStorage.removeItem('rtg_member_token');dispatchEvent(new StorageEvent('storage',{key:'rtg_member_token',newValue:null}));});
  assert.equal(await page.locator('.ds-edgewerk__widgets .wd-owner-frame').count(),0);
  const otherResponse=await fetch(srv.base+'/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Andere widgeteigenaar',email:'other-native'+Date.now()+'@test.example',phone:'0612345678',password:'geheim123',geboortedatum:'1980-05-05',tier:'rtg',pasApp:'rtg'})});
  assert.equal(otherResponse.status,200);const other=await otherResponse.json(),state=await ctx.storageState();
  for(const origin of state.origins){origin.localStorage=origin.localStorage.filter(item=>item.name!=='rtg_member_token');origin.localStorage.push({name:'rtg_member_token',value:other.token});}
  const otherContext=await browser.newContext({storageState:state,viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block'});
  try {
    const q=await otherContext.newPage();await q.goto(srv.base+'/apps/rtg.html');
    await q.getByRole('button',{name:'Open Edge',exact:true}).click();await edgeKeuze(q,'Edge stand','werkruimte');
    await q.getByRole('button',{name:'Toon Widgets',exact:true}).click();await q.getByRole('button',{name:'Wijzig widgets',exact:true}).click();
    await q.locator('[data-widget-keuze="vertaler"]').check();await q.getByRole('button',{name:'Wijzig widgets',exact:true}).click();
    const isolated=q.locator('.ds-edgewerk__widgets [data-widget="vertaler"]');await isolated.getByRole('button',{name:'Werk in Vertaler',exact:true}).click();
    const own=isolated.frameLocator('iframe');await own.locator('#taalVan option').nth(9).waitFor({state:'attached'});
    observations['unfinished-work:owner-isolation']={draftHidden:(await own.locator('#invoer').inputValue())==='',savedContentHidden:(await own.locator('#bewaard').innerText())===''};
  } finally {await otherContext.close();}
  require('../scripts/lib/experience/widget-proofs').observe(t,observations,browser.version(),browser.browserType().name());
  await ctx.close();
 }finally{if(browser)await browser.close();await stop(srv);}
});
