/* De WorkOS-leesvloer bewaart domeineigenaarschap en presenteert bronuitval eerlijk. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,maakBetaaldRtgTestaccount,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop,beeld}=require('./lib/ds-toets');
const pw=laadPlaywright();
test('WorkOS: brongegevens, drie voordeuren en Edge zonder zakelijke mutatie',{skip:geenBrowser(pw),timeout:120000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-work-home-'));
 const srv=await startServer({env:{SMTP_URL:'',RTG_DATA_DIR:dir,RTG_EXTERNE_AI_UIT:'1'}}),browser=await pw.chromium.launch(browserOpties(pw));
 try{
 const api=async(p,b,t)=>(await fetch(srv.base+p,{method:'POST',headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:JSON.stringify(b||{})})).json();
 const lid=await api('/api/auth/register',{name:'Work DS',email:'work-ds@example.test',password:'geheim123',geboortedatum:'1980-03-03'});assert.ok(lid.token);
 maakBetaaldRtgTestaccount(dir,'work-ds@example.test');
 const morgen=new Date(Date.now()+864e5).toISOString().slice(0,10);
 const afspraak=await api('/api/agenda/bewaar',{titel:'Overleg over inrichting',datum:morgen,tijd:'09:30'},lid.token);assert.equal(afspraak.ok,true);
 const ctx=await browser.newContext({viewport:{width:390,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
 await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_cookieinfo_v1','1');localStorage.setItem('rtg_lang','nl');},lid.token);
 const p=await ctx.newPage(),errors=[],writes=[];p.setDefaultTimeout(10000);letOpFouten(p,errors);
 p.on('request',r=>{if(/\/api\/(agenda\/(bewaar|toevoegen)|partner\/aanvraag)/.test(r.url()))writes.push(r.url());});
 await p.goto(srv.base+'/apps/kantoor.html');
 await p.locator('#werkdag .reis').filter({hasText:'Overleg over inrichting'}).waitFor();
 assert.equal(await p.locator('#werkdag .reis').filter({hasText:'Overleg over inrichting'}).getAttribute('href'),'/apps/agenda.html');
 await weergaven(p,'work-vandaag');
 await openActie(p,'Bekijk uw organisatie');
 for(const [actie,paneel] of [['Voor uw team','personeel'],['Voor uw onderneming','ondernemers'],['Bereid een bedrijfsaanmelding voor','aanmelden']]){
  await openActie(p,actie);assert.equal(await p.locator('[data-work-paneel="'+paneel+'"]').isVisible(),true);
  assert.equal(await p.locator('[data-work-paneel]:not([hidden])').count(),1);
  await weergaven(p,'work-'+paneel);
  await p.locator('[data-work-paneel="'+paneel+'"]').scrollIntoViewIfNeeded();await beeld(p,'work-'+paneel+'-inhoud');
 }
 assert.deepEqual(writes,[]);
 await openActie(p,'Bekijk alle werkapps');assert.equal(await p.locator('.wereldapps').isVisible(),true);
 await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
 await p.reload();assert.equal(await p.locator('[data-work-paneel="aanmelden"]').isVisible(),true);
 await p.route('**/api/kantoor/wereld',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Onderhoud aan de werkbron.'})}));
 await p.reload();await p.waitForFunction(()=>document.body.dataset.worldHomeState==='error');
 assert.equal(await p.locator('#werkdag .reis').count(),0);
 assert.equal(await p.locator('#stand').getAttribute('data-niveau'),'onbekend');
 assert.match(await p.locator('#rust').innerText(),/Onderhoud/);
 await p.unroute('**/api/kantoor/wereld');await p.reload();await p.locator('#werkdag .reis').filter({hasText:'Overleg over inrichting'}).waitFor();
 await beeld(p,'work-bron-herstel');assert.deepEqual(errors,[]);await ctx.close();
 }finally{await browser.close();await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
