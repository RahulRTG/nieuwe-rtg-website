/* LivingOS behoudt zijn echte agenda, lagen en bronfouten onder dezelfde DS-Edge. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,maakBetaaldRtgTestaccount,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop,beeld}=require('./lib/ds-toets');
const pw=laadPlaywright();
test('LivingOS: Vandaag, diensten, mensen en Edge gebruiken echte bronnen',{skip:geenBrowser(pw),timeout:120000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-living-home-'));
 const srv=await startServer({env:{SMTP_URL:'',RTG_DATA_DIR:dir,RTG_EXTERNE_AI_UIT:'1'}}),browser=await pw.chromium.launch(browserOpties(pw));
 try{
 const api=async(p,b,t)=>(await fetch(srv.base+p,{method:'POST',headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:JSON.stringify(b||{})})).json();
 const lid=await api('/api/auth/register',{name:'Living DS',email:'living-ds@example.test',password:'geheim123',geboortedatum:'1980-03-03'});assert.ok(lid.token);
 maakBetaaldRtgTestaccount(dir,'living-ds@example.test');
 const ctx=await browser.newContext({viewport:{width:390,height:900},timezoneId:'Europe/Amsterdam',serviceWorkers:'block',reducedMotion:'reduce'});
 await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_cookieinfo_v1','1');localStorage.setItem('rtg_lang','nl');},lid.token);
 const p=await ctx.newPage(),errors=[];p.setDefaultTimeout(10000);letOpFouten(p,errors);
 await p.goto(srv.base+'/apps/rtg.html');
 const audit=require('../scripts/lib/desktop-ds'), row={route:'/apps/rtg.html',http:200};
 await p.evaluate(()=>{const img=document.createElement('img');img.id='audit-lazy';img.loading='lazy';img.src='/audit-lazy.webp';img.width=40;img.height=40;img.style.cssText='position:absolute;top:100000px;left:0';document.body.appendChild(img);});
 assert.equal(await p.locator('#audit-lazy').evaluate(e=>e.complete),false);
 await audit(p,row,[]);assert.deepEqual(row.failures,[]);
 await p.locator('#audit-lazy').evaluate(e=>{e.loading='eager';e.src='data:image/png;base64,AA==';e.style.top='100px';});
 await audit(p,row,[]);assert.ok(row.failures.includes('broken-image'));
 await p.locator('#audit-lazy').evaluate(e=>e.remove());
 const datum=await p.evaluate(()=>{const n=new Date();return n.getFullYear()+'-'+String(n.getMonth()+1).padStart(2,'0')+'-'+String(n.getDate()).padStart(2,'0');});
 const afspraak=await api('/api/agenda/bewaar',{titel:'Duidelijke dagplanning',datum,tijd:'09:30'},lid.token);assert.equal(afspraak.ok,true);
 await p.reload();await p.locator('#kompasAgenda').filter({hasText:'Duidelijke dagplanning'}).waitFor();
 await p.locator('#dossier .mag-telling').waitFor();
 for(const [actie,paneel] of [['Bekijk Vandaag','vandaag'],['Bekijk alle diensten','alles'],['Bekijk uw mensen','mensen']]){
  assert.equal(await p.locator('[data-paneel="'+paneel+'"]').getAttribute('aria-controls'),'living-'+paneel,'de Living-knop koppelt haar bestaande paneel');
  assert.equal(await p.locator('#living-'+paneel).getAttribute('data-inhoud'),paneel);
  await openActie(p,actie);assert.equal(await p.locator('[data-inhoud="'+paneel+'"]').isVisible(),true);
  assert.equal(await p.locator('[data-inhoud]:not([hidden])').count(),1);
  await weergaven(p,'living-'+paneel);
  await p.locator('[data-inhoud="'+paneel+'"]').scrollIntoViewIfNeeded();await beeld(p,'living-'+paneel+'-inhoud');
 }
 await openActie(p,'Bekijk alle diensten');
 assert.equal(await p.locator('button[data-life-laag="rtg"]').getAttribute('aria-pressed'),'true');
 await p.locator('button[data-life-laag="business"]').click({force:true});
 await p.locator('#lifeLaagMelding').filter({hasText:'menselijke goedkeuring'}).waitFor();
 assert.equal(await p.locator('[data-life-laagpaneel="business"]').isVisible(),false);
 await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
 await openActie(p,'Bekijk Vandaag');
 await p.route('**/api/agenda/mijn-lijst',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Onderhoud'})}));
 await p.reload();await p.locator('#kompasAgenda').filter({hasText:'Uw agenda is nu niet op te halen.'}).waitFor();
 assert.equal(await p.locator('#volgendMoment').isVisible(),false);
 assert.equal(await p.locator('#kompasAgenda').innerText(),'Uw agenda is nu niet op te halen.');
 await p.unroute('**/api/agenda/mijn-lijst');await p.reload();await p.locator('#kompasAgenda').filter({hasText:'Duidelijke dagplanning'}).waitFor();
 await beeld(p,'living-bron-herstel');assert.deepEqual(errors,[]);
 await ctx.close();
 }finally{await browser.close();await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
