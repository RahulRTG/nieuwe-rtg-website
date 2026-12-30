/* Een eigen training wordt hervat bij de bestaande bron, zonder advies of tweede meting. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const h=require('./helper'),pw=h.laadPlaywright();
test('trainingswidgets hervatten de gekozen bron en bevestigen aftekenen in schema en metingen',{skip:h.geenBrowser(pw)},async()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-widget-training-'));let srv,browser;
 try {
  srv=await h.startServer({env:{RTG_DATA_DIR:tmp,SMTP_URL:'',RTG_AI_UIT:'1',RTG_EXTERNE_AI_UIT:'1'}});
  async function api(pad,body,token){const r=await fetch(srv.base+'/api/'+pad,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+(token||'')},body:JSON.stringify(body||{})});assert.equal(r.status,200,await r.clone().text());return r.json();}
  const user=await api('auth/register',{name:'Widget Training',email:'widgettraining@voorbeeld.test',phone:'0612345678',password:'geheim12345',geboortedatum:'1980-01-01',tier:'rtg'}),token=user.token;
  const first=(await api('training/zet',{naam:'Mijn eerste training',wat:'Eigen instructie A',dagen:'1,2,3,4,5,6,7',duurMin:20,vanWie:'Mijn coach'},token)).schema[0];
  const second=(await api('training/zet',{naam:'Mijn tweede training',wat:'Eigen instructie B',dagen:'1,2,3,4,5,6,7',duurMin:30},token)).schema.find(x=>x.id!==first.id);
  browser=await h.startBrowser(pw);const ctx=await browser.newContext({viewport:{width:1440,height:1000},serviceWorkers:'block'});
  await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},token);
  const page=await ctx.newPage(),errors=h.letOpFouten(page,[]);await page.goto(srv.base+'/apps/wonen.html');
  await page.locator('.wd-app-controls > summary').click();await page.locator('#wdSearch').fill('Training');
  await page.locator('.wd-library [data-widget="training"] .wd-widget-pin').click();
  await page.locator('.wd-favorites [data-resume-training="'+first.id+'"]').click();
  const one=page.frameLocator('iframe[data-widget-instance="widget-1"]');
  await one.locator('#vandaag').getByText('Mijn eerste training',{exact:true}).waitFor();
  assert.equal(await one.locator('#schema').getByText('Mijn tweede training',{exact:true}).count(),0);
  await page.waitForFunction(id=>RTGEdgeRahulzicht.lees(window)?.context?.verwijzingen?.some(x=>x.id===id),first.id);
  assert.doesNotMatch(JSON.stringify(await page.evaluate(()=>RTGEdgeRahulzicht.lees(window).context)),/Eigen instructie|Mijn coach/);
  await page.locator('.wd-focus-head').getByRole('button',{name:'Terug naar uw overzicht'}).click();
  await page.locator('.wd-favorites [data-resume-training="'+second.id+'"]').click();
  const two=page.frameLocator('iframe[data-widget-instance="widget-2"]');await two.locator('#vandaag').getByText('Mijn tweede training',{exact:true}).waitFor();
  await page.locator('nav[data-widget-instances] [data-widget-instance="widget-1"]').click();
  await one.locator('[data-deed]').click();await one.locator('#vandaag').getByText(/afgetekend/).waitFor();
  const state=await api('training',{},token);assert.equal(state.vandaagOpSchema.find(x=>x.id===first.id).gedaan,true);assert.equal(state.vandaagOpSchema.find(x=>x.id===second.id).gedaan,false);
  assert.equal((await api('metingen',{},token)).beeld.beweging.vandaag,20);
  await page.waitForFunction(id=>document.querySelector('.wd-favorites [data-resume-training="'+id+'"]')?.closest('.wd-data-row')?.textContent.includes('Afgetekend'),first.id,{timeout:5000});
  assert.equal(await two.locator('[data-deed]').count(),1);
  await one.locator('#inhoud').screenshot({path:'/tmp/rtg-widget-training.png'});
  await api('training/weg',{id:first.id},token);
  const missing=await ctx.newPage();h.letOpFouten(missing,errors);await missing.goto(srv.base+'/apps/training.html?training='+first.id);
  await missing.getByText('Deze training is niet beschikbaar in uw schema.',{exact:true}).waitFor();assert.equal(await missing.locator('[data-deed],[data-weg]').count(),0);
  assert.equal(await missing.evaluate(()=>RTGAdaptief.context().object),null);
  assert.deepEqual(errors,[]);await ctx.close();
 }finally{if(browser)await browser.close();if(srv)await h.stop(srv.child);fs.rmSync(tmp,{recursive:true,force:true});}
});
