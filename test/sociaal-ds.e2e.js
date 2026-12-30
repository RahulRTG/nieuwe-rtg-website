/* De sociale context blijft van de bronapps; één DS en één Edge. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stopHard,maakBetaaldRtgTestaccount,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop,beeld,alleenDs,nativeModalTab}=require('./lib/ds-toets');
const pw=laadPlaywright();
test('Sociaal DS: echte kring en bijeenkomst, filters, bronobject en context via Edge', {skip:geenBrowser(pw),timeout:180000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-sociaal-ds-'));const srv=await startServer({env:{RTG_DATA_DIR:dir,SMTP_URL:'',RTG_AI_UIT:'1'}});let browser;
 try{
 const api=async(url,body,token)=>{const r=await fetch(srv.base+url,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+(token||'')},body:JSON.stringify(body)});assert.equal(r.status,200,url);return r.json();};
 const {token}=await api('/api/auth/register',{name:'Sociaal proef',email:'sociaal-ds@e.test',phone:'0612345678',password:'geheim123',geboortedatum:'1990-02-02',tier:'rtg'});maakBetaaldRtgTestaccount(dir,'sociaal-ds@e.test');
 const g=await api('/api/genootschap/richt-op',{naam:'Onze kring',soort:'besloten'},token);
 await api('/api/genootschap/roep-bijeen',{groep:g.groep?.id||g.id,wat:'Een avond samen',datum:new Date().toISOString().slice(0,10),tijd:'20:00'},token);
 browser=await pw.chromium.launch(browserOpties(pw));const page=await browser.newPage({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});const errors=[];letOpFouten(page,errors);
 await page.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},token);
 await page.goto(srv.base+'/apps/sociaal.html',{waitUntil:'domcontentloaded'});await page.locator('[data-obj="event"]').waitFor();await page.waitForFunction(()=>window.RTGDs?.weergave);await weergaven(page,'sociaal-overzicht');
 await openActie(page,'Overzicht filteren');await page.locator('[data-sociaal-filter="gesprekken"]').click();assert.equal(await page.locator('#vandaagVak').isVisible(),false);
 await page.locator('#sociaalFilter').click();await page.keyboard.press('Home');await page.keyboard.press('Enter');assert.equal(await page.locator('#vandaagVak').isVisible(),true);
 await page.locator('[data-obj="event"]').click();await page.locator('#objpaneel .cap').first().waitFor();assert.equal(await page.locator('#objtitel').textContent(),'Een avond samen');await nativeModalTab(page,page.locator('#objpaneel'));await alleenDs(page);await page.keyboard.press('Escape');
 await openActie(page,'Sociale context bekijken');const dlg=page.locator('dialog.rtg-intel-scrim');await dlg.waitFor();assert.equal(await page.getByRole('dialog',{name:'Uw sociale overzicht',exact:true}).count(),1);await page.locator('#rtgGraphSourceList span').first().waitFor();
 for(const name of ['overview','policy','rahul','log']){
  await page.locator('[data-intel-panel="'+name+'"]').click();
  for(const width of [390,820,1440]){await page.setViewportSize({width,height:900});for(const m of ['licht','donker','bordeaux']){await page.evaluate(m=>RTGDs.weergave.zet(m),m);await geenOverloop(page);}await beeld(page,'sociaal-context-'+name+'-'+width);}
  await nativeModalTab(page,dlg);
 }
 await page.setViewportSize({width:390,height:900});await page.evaluate(()=>document.documentElement.dir='rtl');await geenOverloop(page);await page.evaluate(()=>{document.documentElement.dir='ltr';document.documentElement.style.fontSize='200%';});await geenOverloop(page);await page.evaluate(()=>document.documentElement.style.fontSize='');await page.keyboard.press('Escape');
 await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));await page.waitForFunction(()=>{const e=document.scrollingElement;return e.scrollTop>=e.scrollHeight-e.clientHeight-2;});await openActie(page,'Sociale context bekijken');await dlg.waitFor();await page.keyboard.press('Escape');await alleenDs(page);assert.equal(await page.locator('.ds-edge__balk').count(),1);assert.deepEqual(errors,[]);
 }finally{if(browser)await browser.close();await stopHard(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
