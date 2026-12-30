/* Studio: echte lege stukken, opslag en herladen. Geen audio nodig voor de vormproef. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stopHard,maakBetaaldRtgTestaccount,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop,beeld}=require('./lib/ds-toets');
const pw=laadPlaywright();
test('Studio DS: lijst, arrangement, mastering, samenwerking en export behouden hun eigenaar',
 {skip:geenBrowser(pw),timeout:180000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-studio-ds-'));
 const srv=await startServer({env:{RTG_DATA_DIR:dir,SMTP_URL:'',RTG_AI_UIT:'1'}});let browser;
 const post=async(p,b,t)=>{const r=await fetch(srv.base+p,{method:'POST',headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:JSON.stringify(b)});assert.equal(r.status,200);return r.json();};
 try{
 const reg=await post('/api/auth/register',{name:'Studio ontwerpproef',email:'studio-ds@e.test',phone:'0612345678',password:'geheim123',geboortedatum:'1990-02-02',tier:'rtg'});
 maakBetaaldRtgTestaccount(dir,'studio-ds@e.test');
 browser=await pw.chromium.launch(browserOpties(pw));const page=await browser.newPage({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
 await page.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},reg.token);
 const errors=[];letOpFouten(page,errors);let writes=0;
 page.on('request',r=>{if(/\/api\/muziek\/(maak|bewaar|nodig|uitgeven|weg)$/.test(new URL(r.url()).pathname))writes++;});
 await page.goto(srv.base+'/apps/klankwerk.html',{waitUntil:'domcontentloaded'});await page.locator('#nieuwLeeg').waitFor({state:'attached'});await page.waitForFunction(()=>window.RTGDs?.weergave);
 await weergaven(page,'studio-lijst');assert.equal(writes,0);
 await openActie(page,'Leeg beginnen');await page.locator('#werkVlak').waitFor();await page.locator('#tNaam').fill('Stille ontwerpproef');await page.locator('#tNaam').press('Tab');
 await page.waitForFunction(()=>window.RTGDeel?.delen().includes('mastering'));
 const start=writes;
 for(const [label,id] of [['Het raster','het-raster'],['Mastering','mastering'],['Samen produceren','samen-produceren'],['Meenemen','meenemen']]){
  await openActie(page,label);await page.locator('.ds-deelmenu-knop[aria-current="true"]').filter({hasText:label}).waitFor();
  await weergaven(page,'studio-'+id);
  if(id==='mastering'){await page.locator('#masterPreset').scrollIntoViewIfNeeded();await beeld(page,'studio-master-inhoud');}
 }
 assert.equal(writes,start,'navigeren en voorbereiden doen geen zakelijke mutatie');
 await openActie(page,'Mastering');await page.locator('#masterPreset').selectOption('warm');
 const saved=page.waitForResponse(r=>r.url().endsWith('/api/muziek/bewaar'));await openActie(page,'Bewaren');assert.equal((await saved).status(),200);
 await page.waitForFunction(()=>document.querySelector('#melding').textContent==='Bewaard.');
 await page.reload();await page.locator('.stuk').filter({hasText:'Stille ontwerpproef'}).click();await page.locator('#werkVlak').waitFor();await page.waitForFunction(()=>window.RTGDeel?.delen().includes('mastering'));await openActie(page,'Mastering');assert.equal(await page.locator('#masterLaag').inputValue(),'3');
 await page.setViewportSize({width:390,height:900});await page.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(page);await page.evaluate(()=>document.documentElement.style.fontSize='');await beeld(page,'studio-master-herladen');

 // De server bewaart echt, maar de browser ontvangt het antwoord niet.
 await page.locator('#masterPreset').selectOption('helder');
 const beforeLost=writes;
 await page.route('**/api/muziek/bewaar',async r=>{await r.fetch();await r.abort('failed');},{times:1});
 await page.keyboard.press('Control+s');
 await page.locator('#fout').filter({hasText:'Opslaan is nog niet bevestigd'}).waitFor();
 assert.notEqual(await page.locator('#melding').textContent(),'Bewaard.');
 assert.equal(writes,beforeLost+1,'geen automatische herhaling na verloren antwoord');
 const trackId=await page.evaluate(()=>RTGKlankwerk.track().id);
 const real=await post('/api/muziek/open',{id:trackId},reg.token);assert.equal(real.track.masterHoog,4);
 assert.equal(await page.evaluate(()=>RTGKlankwerk.isVuil()),true,'lokale wijzigingen blijven beschikbaar');
 page.once('dialog',d=>d.accept());await page.reload();await page.locator('.stuk').filter({hasText:'Stille ontwerpproef'}).click();await page.waitForFunction(()=>window.RTGDeel?.delen().includes('mastering'));await openActie(page,'Mastering');assert.equal(await page.locator('#masterHoog').inputValue(),'4');
 // Een expliciete weigering blijft zichtbaar totdat een nieuw gebruikersakkoord slaagt.
 await page.route('**/api/muziek/bewaar',r=>r.fulfill({status:403,contentType:'application/json',body:JSON.stringify({error:'Opslaan geweigerd in deze proef'})}),{times:1});
 await page.keyboard.press('Control+s');await page.locator('#fout').filter({hasText:'Opslaan geweigerd'}).waitFor();
 const retry=page.waitForResponse(r=>r.url().endsWith('/api/muziek/bewaar'));await openActie(page,'Bewaren');assert.equal((await retry).status(),200);await page.locator('#fout').waitFor({state:'hidden'});
 assert.equal(await page.locator('#melding').textContent(),'Bewaard.');

 await page.locator('#tKlaar').check();const ready=page.waitForResponse(r=>r.url().endsWith('/api/muziek/bewaar'));await openActie(page,'Bewaren');await ready;
 await openActie(page,'Uitgeven');await page.getByRole('button',{name:'Uitgeven onder mijn codenaam',exact:true}).waitFor();
 let published=0;page.on('request',r=>{if(r.url().endsWith('/api/muziek/uitgeven'))published++;});
 await page.route('**/api/muziek/bewaar',r=>r.fulfill({status:403,contentType:'application/json',body:JSON.stringify({error:'Opslag voor publicatie geweigerd'})}),{times:1});
 await page.getByRole('button',{name:'Uitgeven onder mijn codenaam',exact:true}).click();await page.locator('#fout').filter({hasText:'Opslag voor publicatie geweigerd'}).waitFor();
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));assert.equal(published,0,'publiceren stopt wanneer de voorafgaande opslag niet bevestigd is');
 assert.deepEqual(errors,[]);
 const guest=await browser.newPage({viewport:{width:390,height:900}});await guest.goto(srv.base+'/apps/klankwerk.html');await guest.getByRole('heading',{name:'Log eerst in'}).waitFor();assert.equal(await guest.locator('#bewaar').isVisible(),false);await guest.close();
 }finally{if(browser)await browser.close();await stopHard(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
