/* Voorkeuren blijven optioneel; Edge opent alleen de bestaande bewerkvloer. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop,beeld}=require('./lib/ds-toets');
const pw=laadPlaywright();
test('Instellingen: Edge bereidt voor, voorkeuren bewaren en teruglezen, modale bediening en bronfout',{skip:geenBrowser(pw),timeout:120000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-settings-ds-'));
 const srv=await startServer({env:{SMTP_URL:'',RTG_DATA_DIR:dir,RTG_EXTERNE_AI_UIT:'1'}}),browser=await pw.chromium.launch(browserOpties(pw));
 try{
 const api=async(p,b,t)=>(await fetch(srv.base+p,{method:'POST',headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:JSON.stringify(b||{})})).json();
 const lid=await api('/api/auth/register',{name:'Settings DS',email:'settings-ds@example.test',password:'geheim123',geboortedatum:'1980-03-03'});assert.ok(lid.token);
 const ctx=await browser.newContext({viewport:{width:390,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
 await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_cookieinfo_v1','1');localStorage.setItem('rtg_lang','nl');},lid.token);
 const p=await ctx.newPage(),errors=[],writes=[];p.setDefaultTimeout(10000);letOpFouten(p,errors);
 p.on('request',r=>{if(/\/api\/ik\/(zet|geloof|toegankelijk\/zet)$/.test(new URL(r.url()).pathname))writes.push(r.url());});
 await p.goto(srv.base+'/apps/ik.html');await p.locator('#fase [data-fase]').first().waitFor({state:'attached'});
 await weergaven(p,'settings-overzicht');
 await p.locator('#instellingenZoek').fill('niet-bestaande-voorkeur');await p.locator('#instellingenLeeg').waitFor();assert.equal(await p.locator('.rtg-settings-row:visible').count(),0);
 await p.locator('#instellingenZoek').fill('passkey');assert.equal(await p.locator('.rtg-settings-row:visible').count(),1);
 await p.locator('#instellingenZoek').fill('');
 await openActie(p,'Bekijk uw profiel');assert.equal(writes.length,0);
 assert.equal(await p.locator('#instellingenDialoog').evaluate(e=>e.matches(':modal')),true);
 assert.equal(await p.locator('.rtg-settings-close').evaluate(e=>e===document.activeElement),true);
 await p.locator('#aanhef').fill('Alex');await p.locator('#vnw').fill('die/diens');await p.locator('#bewaar').click();
 await p.locator('#vmelding').filter({hasText:'Genoteerd.'}).waitFor();
 const saved=await api('/api/ik',{},lid.token);assert.equal(saved.aanhef,'Alex');assert.equal(saved.voornaamwoord,'die/diens');
 await p.reload();await openActie(p,'Bekijk uw profiel');await p.waitForFunction(()=>document.querySelector('#aanhef').value==='Alex');
 await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await beeld(p,'settings-profiel-tekst');await p.evaluate(()=>document.documentElement.style.fontSize='');
 // Native modal keeps keyboard focus inside, including backwards from the first control.
 await p.locator('.rtg-settings-close').focus();await p.keyboard.press('Shift+Tab');
 assert.equal(await p.evaluate(()=>document.querySelector('#instellingenDialoog').contains(document.activeElement)),true);
 await p.route('**/api/ik/zet',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Opslaan is tijdelijk niet beschikbaar.'})}));
 await p.locator('#aanhef').fill('Niet opgeslagen');await p.locator('#bewaar').click();await p.locator('#vmelding').filter({hasText:'Opslaan is tijdelijk niet beschikbaar.'}).waitFor();
 assert.equal((await api('/api/ik',{},lid.token)).aanhef,'Alex');
 await p.keyboard.press('Escape');assert.equal(await p.locator('#instellingenDialoog').isVisible(),false);
 assert.equal(await p.locator('.rtg-settings-row[data-open-settings="persoonlijk"]').evaluate(e=>e===document.activeElement),true);
 for(const [label,paneel] of [['Bekijk Rahul-voorkeuren','rahul'],['Pas taal en weergave aan','weergave'],['Kies uw bediening','bediening']]){
  await openActie(p,label);await p.locator('[data-settings-pane="'+paneel+'"][data-active="true"]').waitFor();await geenOverloop(p);await beeld(p,'settings-'+paneel);await p.keyboard.press('Escape');
 }
 await p.route('**/api/ik',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Voorkeuren niet bereikbaar.'})}));
 await p.reload();await openActie(p,'Bekijk uw profiel');await p.locator('#profielLaadmelding').filter({hasText:'konden niet worden geladen'}).waitFor();
 assert.equal(await p.locator('#bewaar').isDisabled(),true);
 await p.unroute('**/api/ik');await p.reload();await openActie(p,'Bekijk uw profiel');await p.waitForFunction(()=>document.querySelector('#aanhef').value==='Alex');assert.equal(await p.locator('#bewaar').isEnabled(),true);
 await beeld(p,'settings-profiel-herstel');
 await p.keyboard.press('Escape');
 for (const paneel of ['persoonlijk','rahul','weergave','bediening','levensbeschouwing','maker']) {
  await p.locator('.rtg-settings-row[data-open-settings="'+paneel+'"]').click();
  for (const width of [390,820,1440]) {
   await p.setViewportSize({width,height:900});
   for (const mode of ['licht','donker','bordeaux']) { await p.evaluate(m=>RTGDs.weergave.zet(m),mode);await geenOverloop(p); }
  }
  await p.keyboard.press('Escape');
 }
 assert.equal(await p.locator('[required]').count(),0);assert.deepEqual(errors,[]);await ctx.close();
 }finally{await browser.close();await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
