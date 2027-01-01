/* Media: native collecties en lokale studio met één DS en één Edge. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stopHard,maakBetaaldRtgTestaccount,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop,beeld,alleenDs,nativeModalTab}=require('./lib/ds-toets');
const pw=laadPlaywright();
test('Media DS: collectie, bibliotheek en vijf productiegereedschappen behouden eigenaar', {skip:geenBrowser(pw),timeout:180000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-media-ds-'));const srv=await startServer({env:{RTG_DATA_DIR:dir,SMTP_URL:'',RTG_AI_UIT:'1'}});let browser;
 try{
 const r=await fetch(srv.base+'/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Media proef',email:'media-ds@e.test',phone:'0612345678',password:'geheim123',geboortedatum:'1990-02-02',tier:'rtg'})});assert.equal(r.status,200);const {token}=await r.json();maakBetaaldRtgTestaccount(dir,'media-ds@e.test');
 browser=await pw.chromium.launch(browserOpties(pw));const page=await browser.newPage({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});const errors=[];letOpFouten(page,errors);
 await page.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},token);
 await page.goto(srv.base+'/apps/media.html',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.RTGDs?.weergave && window.RTGMediaOS);
 await weergaven(page,'media-collectie');
 for(const label of ['Bibliotheek','Lijsten','Mijn bord']){
  await openActie(page,label);await page.locator('#lade.open').waitFor();for(const width of [390,820,1440]){await page.setViewportSize({width,height:900});for(const m of ['licht','donker','bordeaux']){await page.evaluate(m=>RTGDs.weergave.zet(m),m);await geenOverloop(page);}await beeld(page,'media-'+label.toLowerCase().replace(' ','-')+'-'+width);}await nativeModalTab(page,page.locator('#lade'));await alleenDs(page);await page.getByRole('button',{name:'Sluit details',exact:true}).click();
 }
 await openActie(page,'Nieuwe productie');await page.locator('#mediaStudio').waitFor();await weergaven(page,'media-upload');
 await page.setInputFiles('#mediaBestand',path.join(__dirname,'..','public','images','start','dagdelen','hero-avond.jpg'));
 await page.waitForFunction(()=>RTGMediaEditor.bron()?.soort==='foto');
 for(const tab of ['kleur','kader','lagen','geluid','export']){
  await page.locator('[data-pro-tab="'+tab+'"]').click();await weergaven(page,'media-'+tab);
 }
 await page.setViewportSize({width:390,height:900});await page.evaluate(()=>document.documentElement.style.fontSize='200%');assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1&&!e.closest('.pro-tijdlijn,.standen,.media-ruimtes,.pro-tabs,[hidden]')).map(e=>e.tagName+'.'+e.className+':'+Math.round(e.getBoundingClientRect().right))),[],'tekstvergroting houdt inhoud binnen het scherm');await geenOverloop(page);await page.evaluate(()=>document.documentElement.style.fontSize='');
 await page.locator('[data-pro-tab="kleur"]').click();await page.locator('[data-pro-waarde="warmte"]').fill('25');assert.equal(await page.evaluate(()=>RTGMediaEditor.staat().warmte),25);
 await openActie(page,'Bewerking ongedaan maken');assert.equal(await page.evaluate(()=>RTGMediaEditor.staat().warmte),0);
 await openActie(page,'Bewerking opnieuw uitvoeren');assert.equal(await page.evaluate(()=>RTGMediaEditor.staat().warmte),25);
 await page.locator('#rechtenKnop').click();await page.locator('#mediaRechten').waitFor();await nativeModalTab(page,page.locator('#mediaRechten'));assert.match(await page.locator('#mediaRechten').textContent(),/nog niet aangesloten/);assert.equal(await page.getByRole('button',{name:'Controle starten',exact:true}).count(),0);await page.keyboard.press('Escape');await page.locator('#mediaRechten').waitFor({state:'hidden'});
 await page.locator('#proCanvas').scrollIntoViewIfNeeded();await beeld(page,'media-bewerking');await openActie(page,'Studio sluiten');assert.equal(await page.locator('#rtg-inhoud').isVisible(),true);assert.deepEqual(errors,[]);
 }finally{if(browser)await browser.close();await stopHard(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
