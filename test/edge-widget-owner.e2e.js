'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {startServer,stop,laadPlaywright,startBrowser,geenBrowser}=require('./helper');
const {edgeKeuze}=require('./edge-weergave-helper');
const pw=laadPlaywright();
test('Native widgets behouden echte invoer op mobiel, begrenzen documenten en wissen bij sessiewissel',{skip:geenBrowser(pw),timeout:120000},async()=>{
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
  for(const id of ['vertaler','foundation-budget','foundation-memorie'])await page.locator('[data-widget-keuze="'+id+'"]').check();
  await page.getByRole('button',{name:'Wijzig widgets',exact:true}).click();
  const card=page.locator('.ds-edgewerk__widgets [data-widget="vertaler"]');
  assert.equal(await card.locator('iframe').count(),0,'geen automatisch document of verzoek');
  await card.getByRole('button',{name:'Werk in Vertaler',exact:true}).click();
  const frame=card.frameLocator('iframe'),input=frame.locator('#invoer');await frame.locator('#taalVan option').nth(9).waitFor({state:'attached'});await input.fill('hallo');
  await frame.locator('#uitPaneel').filter({hasText:/hello/i}).waitFor();
  await frame.locator('#bewaarZin').click();
  await frame.locator('#bewaard').filter({hasText:/hallo/i}).waitFor();
  assert.ok(await page.evaluate(()=>localStorage.getItem('rtg_vertaal_vast').includes('hallo')),'eigen bewaarhandeling werkt vanuit de widget');
  await card.getByRole('button',{name:'Vergroot werkvlak',exact:true}).click();assert.equal(await input.inputValue(),'hallo');
  await card.getByRole('button',{name:'Vergroot werkvlak',exact:true}).click();
  await page.getByRole('button',{name:'Wijzig widgets',exact:true}).click();
  await page.locator('[data-widget-keuze="vertaler"]').click();
  assert.equal(await page.locator('[data-widget-keuze="vertaler"]').isChecked(),true,'wijzigen verliest geen geopend werk');
  assert.equal(await input.inputValue(),'hallo');
  await page.getByRole('button',{name:'Wijzig widgets',exact:true}).click();
  page.once('dialog',d=>d.dismiss());await card.getByRole('button',{name:'Sluit werkvlak',exact:true}).click();
  assert.equal(await input.inputValue(),'hallo');
  const budget=page.locator('.ds-edgewerk__widgets [data-widget="foundation-budget"]');
  await budget.getByRole('button',{name:'Werk in Maandbegroting',exact:true}).click();
  await budget.locator('iframe').waitFor();
  const third=page.locator('.ds-edgewerk__widgets [data-widget="foundation-memorie"]');
  await third.getByRole('button',{name:/Werk in/}).click();assert.equal(await third.locator('iframe').count(),0,'harde grens zonder stille verwijdering');
  assert.equal(await input.inputValue(),'hallo');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'geen horizontale overflow');
  if(process.env.RTG_WIDGET_SCREENSHOT){await card.scrollIntoViewIfNeeded();await page.screenshot({path:process.env.RTG_WIDGET_SCREENSHOT});}
  await page.evaluate(()=>dispatchEvent(new StorageEvent('storage',{key:'rtg_member_token',newValue:'nieuwe-sessie'})));
  assert.equal(await page.locator('.ds-edgewerk__widgets .wd-owner-frame').count(),0);
  await ctx.close();
 }finally{if(browser)await browser.close();await stop(srv);}
});
