/* De mediazalen: vorm en Edge veranderen; bronrechten en expliciete aanmelding blijven. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,kantoorAlsPersoon,nepMediaArgs,installeerNepMicrofoon,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {haalSessies}=require('../scripts/lib/proefsessies');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop}=require('./lib/ds-toets');
const pw=laadPlaywright(),skip=geenBrowser(pw);let srv,tmp,browser,lid;
test.before(async()=>{if(skip)return;tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-mediazaal-'));srv=await startServer({env:{RTG_DATA_DIR:tmp,SMTP_URL:'',RTG_AI_UIT:'1'}});const r=await haalSessies(srv.base,['lid'],{betaaldeTestDatamap:tmp});assert.deepEqual(r.overgeslagen,[]);lid=r.sessies.lid;browser=await pw.chromium.launch(browserOpties(pw,{headless:true,args:nepMediaArgs()}));});
test.after(async()=>{if(browser)await browser.close();if(srv)await stop(srv);if(tmp)fs.rmSync(tmp,{recursive:true,force:true});});
async function open(app,login=true){const ctx=await browser.newContext({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block',permissions:['camera','microphone']});await installeerNepMicrofoon(ctx);await ctx.addInitScript(({lid,login})=>{localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');if(login)localStorage.setItem(lid.sleutel,lid.waarde);},{lid,login});const p=await ctx.newPage(),fouten=[];p.setDefaultTimeout(15000);letOpFouten(p,fouten);await p.goto(srv.base+({theater:'/apps/theater.html',podium:'/apps/podium.html'}[app]));await p.waitForSelector('body[data-rtg-desktop-state="ready"]');return {ctx,p,fouten};}
for(const app of ['theater','podium']){
 test(app+' DS: zaal, Edge-voorbereiding, expliciete aanmelding en heropenen',{skip,timeout:120000},async()=>{
  const {ctx,p,fouten}=await open(app);const prefix=app==='theater'?'k':'m';let writes=0,devices=0;
  p.on('request',r=>{if(new URL(r.url()).pathname==='/api/'+app+'/kanaal/aanmeld')writes++;});
  await p.exposeFunction('mediaAangevraagd',()=>devices++);
  await p.evaluate(()=>{if(navigator.mediaDevices){const origineel=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);navigator.mediaDevices.getUserMedia=(...args)=>{window.mediaAangevraagd();return origineel(...args);};}});
  try{
   await p.locator('#'+prefix+'Naam').waitFor();await weergaven(p,app+'-zaal');
   await openActie(p,'Kanaal voorbereiden');assert.equal(await p.locator('#'+prefix+'Naam').evaluate(e=>e===document.activeElement),true);
   assert.equal(writes,0);assert.equal(devices,0);
   await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
   if(app==='podium'){await p.locator('#zoneBalk').getByRole('button',{name:'Creator',exact:true}).click();await p.waitForFunction(()=>Array.from(document.querySelectorAll('#zoneBalk button')).some(b=>b.textContent.trim()==='Creator'&&b.getAttribute('aria-current')==='true'));}
   await p.locator('#'+prefix+'Naam').fill('DS '+app);await p.locator('#'+prefix+'Bio').fill('Een eigen zaal voor verhalen.');await p.locator('#'+prefix+'Start').click();
   await p.locator('#mijnBlok').filter({hasText:'wacht op goedkeuring'}).waitFor();assert.equal(writes,1);assert.equal(devices,0);
   await p.reload();await p.locator('#mijnBlok').filter({hasText:'DS '+app}).waitFor();assert.equal(await p.locator('#'+prefix+'Naam').count(),0);await weergaven(p,app+'-wacht');
   if(app==='podium'){
    const namen=await p.locator('#zoneBalk button').allTextContents();assert.ok(namen.length>1);
    await openActie(p,namen[1]);await p.waitForFunction(()=>document.querySelectorAll('#zoneBalk button')[1]?.getAttribute('aria-current')==='true');await geenOverloop(p);
   }
   assert.deepEqual(fouten,[]);
  }finally{await ctx.close();}
 });
 test(app+' DS: zonder lidmaatschap geen makersformulier',{skip,timeout:60000},async()=>{
  const {ctx,p,fouten}=await open(app,false);try{await p.locator('#vPoort:not(.weg)').waitFor();assert.equal(await p.locator('#vZaal').isVisible(),false);assert.equal(await p.locator('[data-ds-actie="Kanaal voorbereiden"]').count(),0);await weergaven(p,app+'-toegang');assert.deepEqual(fouten,[]);}finally{await ctx.close();}
 });
}
test('DS bewaart watermerk, slot en ontgrendeling van de bestaande media-owner',{skip,timeout:60000},async()=>{
 for(const app of ['theater','podium']){
  const {ctx,p}=await open(app,false);try{
   const beeld=await p.evaluate(()=>{
    const video=document.querySelector('video');const wrap=RTGProtect.guard(video,{watermark:'DS controle'});
    RTGProtect.lock(video);
    const dicht={filter:getComputedStyle(video).filter,bediening:getComputedStyle(video).pointerEvents,slot:getComputedStyle(wrap.querySelector('.rtgp-lock')).display,watermerk:wrap.querySelectorAll('.rtgp-mark span').length,overlay:getComputedStyle(wrap.querySelector('.rtgp-overlay')).position};
    RTGProtect.unlock(video);return {dicht,open:getComputedStyle(wrap.querySelector('.rtgp-lock')).display};
   });
   assert.match(beeld.dicht.filter,/blur\(34px\)/);assert.equal(beeld.dicht.bediening,'none');assert.equal(beeld.dicht.slot,'flex');assert.equal(beeld.dicht.watermerk,28);assert.equal(beeld.dicht.overlay,'absolute');assert.equal(beeld.open,'none');
  }finally{await ctx.close();}
 }
});
test('Podium DS: goedgekeurde studio opent met testcamera, zonder automatisch live te gaan',{skip,timeout:120000},async()=>{
 const office=await kantoorAlsPersoon(srv.base);
 const api=async(pad,body)=>{const r=await fetch(srv.base+pad,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+office},body:JSON.stringify(body||{})});assert.equal(r.status,200);return r.json();};
 const rij=(await api('/api/office/podium')).wacht.find(k=>k.naam==='DS podium');assert.ok(rij);assert.equal(rij.zone,'creator');await api('/api/office/podium/beslis',{id:rij.id,besluit:'goedgekeurd'});
 const {ctx,p,fouten}=await open('podium');let live=0;p.on('request',r=>{if(new URL(r.url()).pathname==='/api/podium/live')live++;});
 try{
  await p.locator('#mAbb').waitFor();await openActie(p,'Kanaalinstellingen');assert.equal(await p.locator('#mAbb').evaluate(e=>e===document.activeElement),true);
  await p.locator('#mStudio').click();await p.locator('#vStudio:not(.weg)').waitFor();assert.equal(await p.locator('#studioKnop').textContent(),'Ga live');assert.equal(await p.locator('#studioLiveDot').isVisible(),false);
  await weergaven(p,'podium-studio');assert.equal(live,0);
  await openActie(p,'Terug naar de zaal');await p.locator('#vZaal:not(.weg)').waitFor();assert.equal(live,0);assert.deepEqual(fouten,[]);
 }finally{await ctx.close();}
});
