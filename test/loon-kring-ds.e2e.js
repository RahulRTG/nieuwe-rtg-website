/* Loonkantoor en Genootschap: DS-presentatie houdt voorbereiding los van bronbesluiten. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,kantoorAlsPersoon,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {haalSessies}=require('../scripts/lib/proefsessies');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop}=require('./lib/ds-toets');
const pw=laadPlaywright(),skip=geenBrowser(pw);let srv,tmp,browser,lid,kantoor;
test.before(async()=>{if(skip)return;tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-loon-kring-'));srv=await startServer({env:{RTG_DATA_DIR:tmp,SMTP_URL:'',RTG_AI_UIT:'1'}});const r=await haalSessies(srv.base,['lid'],{betaaldeTestDatamap:tmp});assert.deepEqual(r.overgeslagen,[]);lid=r.sessies.lid;kantoor=await kantoorAlsPersoon(srv.base);assert.ok(kantoor);browser=await pw.chromium.launch(browserOpties(pw,{headless:true}));});
test.after(async()=>{if(browser)await browser.close();if(srv)await stop(srv);if(tmp)fs.rmSync(tmp,{recursive:true,force:true});});
async function open(app,login=true,omgeving={}){
 const ctx=await browser.newContext({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
 await ctx.addInitScript(({lid,kantoor,app,login})=>{localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');if(login){if(app==='payroll')localStorage.setItem('rtg_office_token',kantoor);else localStorage.setItem(lid.sleutel,lid.waarde);}},{lid,kantoor:omgeving.kantoor||kantoor,app,login});
 const p=await ctx.newPage(),fouten=[];p.setDefaultTimeout(15000);letOpFouten(p,fouten);
 const voorraad=app==='payroll'&&login?p.waitForResponse(r=>r.url().endsWith('/api/office/payroll/overzicht')&&r.request().method()==='POST'):Promise.resolve(null);
 try{
  const [response]=await Promise.all([voorraad,p.goto((omgeving.base||srv.base)+({payroll:'/apps/payroll.html',genootschap:'/apps/genootschap.html'}[app]))]);
  await p.waitForSelector('body[data-rtg-desktop-state="ready"]');
  if(response)assert.equal(response.status(),200);
  return {ctx,p,fouten,overzicht:response?await response.json():null};
 }catch(e){await ctx.close();throw e;}
}
async function vergroot(p){await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');}
for(const demo of [false,true])test('Payroll DS: '+(demo?'voorbeeldrun alleen in Magnaat Test':'vier echte werktafels zonder voorbeeldrun')+', geen loonbesluit door navigatie',{skip,timeout:120000},async()=>{
 let extra,dir,ctx;
 try{
  const omgeving={};
  if(!demo){
   dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-payroll-echt-'));
   const eigenaar='payroll-eigenaar@example.test',bootstrap=require('node:crypto').randomUUID();
   extra=await startServer({env:{RTG_DATA_DIR:dir,SMTP_URL:'',RTG_AI_UIT:'1',RTG_EXTERNE_AI_UIT:'1',RTG_MAGNAAT_TEST:'0',RTG_DEMO:'0',RTG_OWNER_EMAIL:eigenaar,RTG_OWNER_BOOTSTRAP:bootstrap}});
   const post=async(pad,body,token)=>{const r=await fetch(extra.base+pad,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});assert.equal(r.status,200);return r.json();};
   const owner=await post('/api/auth/register',{name:'Lokale payroll-eigenaar',email:eigenaar,password:'Lokale-Payroll-proef-2026!',geboortedatum:'1990-01-01',eigenaarSleutel:bootstrap});assert.ok(owner.token);
   omgeving.base=extra.base;omgeving.kantoor=(await post('/api/account/start',{rol:'kantoor'},owner.token)).token;assert.ok(omgeving.kantoor);
  }
  const geopend=await open('payroll',true,omgeving);ctx=geopend.ctx;const {p,fouten,overzicht}=geopend;
  assert.equal(overzicht.voorbeeldrun,demo);assert.equal(await p.locator('#tabVoorbeeld').isVisible(),demo);
  let writes=0;p.on('request',r=>{if(/\/api\/office\/payroll\/(?:loonrun|component|contract|regels\/(?:keur|haal)|run\/(?:open|verklaar|keur|definitief)|aangifte(?:\/indienen)?|bron|verklaar|herbouw)$/.test(new URL(r.url()).pathname))writes++;});
  const tafels=[['Wie werkt waar','tabOverzicht'],...(demo?[['Voorbeeldrun','tabLoonrun']]:[]),['Matching','tabMatch'],['Loonrun (OS)','tabOs'],['Wereldwijd','tabWereld']];
  for(const [naam,id] of tafels){await openActie(p,naam);assert.equal(await p.locator('#'+id).isVisible(),true);await weergaven(p,'payroll-'+(demo?'voorbeeld-':'')+id);await vergroot(p);}
  assert.equal(writes,0);
  if(overzicht.mensen.length){
   assert.equal(await p.locator('.ds-uitvoer-host').evaluate(e=>getComputedStyle(e).position),'static');
   await openActie(p,'Meenemen');await p.locator('.ds-uitvoer-blad').waitFor();
  }else assert.equal(await p.locator('.ds-uitvoer-host').count(),0,'zonder medewerkers is geen uitvoerbron beschikbaar');
  assert.deepEqual(fouten,[]);
 }finally{if(ctx)await ctx.close();if(extra)await stop(extra.child);if(dir)fs.rmSync(dir,{recursive:true,force:true});}
});
test('Genootschap DS: voorbereiden zonder oprichting, bronhandeling en duurzame groep',{skip,timeout:120000},async()=>{const {ctx,p,fouten}=await open('genootschap');let writes=0;p.on('request',r=>{if(/\/api\/genootschap\/(?:richt-op|roep-bijeen|prik)$/.test(new URL(r.url()).pathname))writes++;});try{await p.locator('#main').filter({hasText:'nog niet aangesloten'}).waitFor();await weergaven(p,'genootschap-leeg');await openActie(p,'Oprichten');await openActie(p,'Naam voorbereiden');assert.equal(await p.locator('#nnaam').evaluate(e=>e===document.activeElement),true);assert.equal(writes,0);await weergaven(p,'genootschap-oprichten');await vergroot(p);await p.locator('#nnaam').fill('DS Kring');await p.locator('#nover').fill('Een eigen kring, met expliciete keuzes.');await p.locator('#bnieuw').click();await p.locator('[data-open]').first().waitFor();await p.locator('[data-open]').first().click();await p.locator('#bwat').waitFor();for(const [actie,id] of [['Bijeenkomst voorbereiden','bwat'],['Prikbord voorbereiden','ptekst']]){await openActie(p,actie);assert.equal(await p.locator('#'+id).evaluate(e=>e===document.activeElement),true);}assert.equal(writes,1);await weergaven(p,'genootschap-groep');await vergroot(p);await p.reload();await p.locator('#main').filter({hasText:'DS Kring'}).waitFor();for(const naam of ['Mijn agenda','Zoeken','Mijn genootschappen']){await openActie(p,naam);await weergaven(p,'genootschap-'+naam.replaceAll(' ','-'));}assert.deepEqual(fouten,[]);}finally{await ctx.close();}});
test('Payroll DS: gesloten kantoor toont de bestaande toegangsdeur',{skip,timeout:60000},async()=>{const {ctx,p,fouten}=await open('payroll',false);try{await p.locator('#main a[href*="personeel.html"]').waitFor();assert.equal(await p.locator('#osKeur').count(),0);await weergaven(p,'payroll-toegang');assert.deepEqual(fouten,[]);}finally{await ctx.close();}});
