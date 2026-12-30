/* De Salon: alle bronsecties op één DS, bediening via Edge. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stopHard,maakBetaaldRtgTestaccount,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop,alleenDs}=require('./lib/ds-toets');
const pw=laadPlaywright();
test('Salon DS: zes secties, echte publicatie en profiel behouden de bronroute', {skip:geenBrowser(pw),timeout:180000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-salon-ds-'));const srv=await startServer({env:{RTG_DATA_DIR:dir,SMTP_URL:'',RTG_AI_UIT:'1'}});let browser;
 try{
 const r=await fetch(srv.base+'/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Salon proef',email:'salon-ds@e.test',phone:'0612345678',password:'geheim123',geboortedatum:'1990-02-02',tier:'rtg'})});assert.equal(r.status,200);const {token}=await r.json();maakBetaaldRtgTestaccount(dir,'salon-ds@e.test');
 browser=await pw.chromium.launch(browserOpties(pw));const page=await browser.newPage({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});page.setDefaultTimeout(15000);const errors=[];letOpFouten(page,errors);
 await page.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},token);
 await page.goto(srv.base+'/apps/salon.html',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.RTGDs?.weergave&&document.querySelector('[data-post],.rtg-first-steps'));await weergaven(page,'salon-feed');
 for(const [label,tab] of [['Ontdekken','ontdek'],['Bewaard','bewaard'],['Inzicht','inzicht'],['Mijn profiel','ik'],['Plaatsen','plaats']]){
  await openActie(page,label);await page.waitForFunction(t=>document.body.dataset.salonTab===t,tab);await weergaven(page,'salon-'+tab);
 }
 await page.setViewportSize({width:390,height:900});await page.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(page);await page.evaluate(()=>document.documentElement.style.fontSize='');
 let posts=0;page.on('request',r=>{if(r.url().endsWith('/api/salon/plaats'))posts++;});await page.locator('#ptekst').fill('Een moment uit onze kring.');await page.locator('#ppubliek').selectOption('alleenik');assert.equal(posts,0,'voorbereiden plaatst niets');await openActie(page,'Dit moment plaatsen');await page.waitForFunction(()=>document.querySelector('[data-post] .tekst')?.textContent.includes('Een moment'));assert.equal(posts,1);await weergaven(page,'salon-geplaatst');
 await openActie(page,'Mijn profiel');await page.locator('.raster [data-open]').first().waitFor();await page.reload({waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.RTGDs?.weergave);await alleenDs(page);assert.equal(posts,1,'herladen plaatst niets opnieuw');assert.deepEqual(errors,[]);
 const guest=await browser.newPage({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});await guest.addInitScript(()=>{localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');});await guest.goto(srv.base+'/apps/salon.html',{waitUntil:'domcontentloaded'});await guest.waitForFunction(()=>window.RTGDs?.weergave&&document.querySelector('.rtg-first-steps'));await weergaven(guest,'salon-aanmelden');assert.equal(await guest.locator('#plaatsknop').count(),0);await guest.close();
 }finally{if(browser)await browser.close();await stopHard(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
