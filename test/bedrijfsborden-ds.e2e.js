/* Centrale bedrijfsborden: echte toegangsdeuren, alleen-lezen Edge en werkplekkeuze. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop}=require('./lib/ds-toets');
const pw=laadPlaywright();
const post=(base,pad,body)=>fetch(base+pad,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}).then(r=>r.json());
for(const soort of ['techniek','scherm'])test(soort+': centrale huid, echte deur en contextuele Edge',{skip:geenBrowser(pw)},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-borden-ds-'));
 const srv=await startServer({env:{RTG_DATA_DIR:dir,SMTP_URL:'',RTG_AI_UIT:'1',RTG_OWNER_EMAIL:'bord-eigenaar@example.test'}});
 let browser;
 try{
  browser=await pw.chromium.launch(browserOpties(pw));const p=await browser.newPage({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'}),errors=[];
  letOpFouten(p,errors);await p.addInitScript(()=>{localStorage.setItem('rtg_cookieinfo_v1','1');localStorage.setItem('rtg_lang','nl');});
  await p.goto(srv.base+(soort==='techniek'?'/apps/techniek.html':'/apps/scherm.html'));
  await p.locator(soort==='techniek'?'#vLogin':'#poort').waitFor();await weergaven(p,soort+'-deur');
  if(soort==='techniek'){
   await p.locator('#liLogin').fill('bord-eigenaar@example.test');await p.locator('#liPass').fill('Imran');await p.locator('#bLogin').click();await p.locator('#tellers .tel').first().waitFor();
   await weergaven(p,'techniek-status');await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
   for(const naam of ['Betaalproviders','De Wacht','Controlekamer','Statusbord']){await openActie(p,naam);await geenOverloop(p);}
   let mutaties=0;p.on('request',r=>{if(r.url().includes('/api/techniek/')&&!['GET','HEAD'].includes(r.method()))mutaties++;});
   const herladen=p.waitForResponse(r=>r.url().endsWith('/api/techniek/status'));await openActie(p,'Status vernieuwen');assert.equal((await herladen).status(),200);assert.equal(mutaties,0);
   await p.locator('#bUit').click();await p.locator('#vLogin').waitFor();await p.reload();await p.locator('#vLogin').waitFor();assert.equal(await p.locator('#vBord').isVisible(),false);
  }else{
   const roster=await post(srv.base,'/api/supplier/roster',{code:'KIKUNOI'});const manager=roster.staff.find(x=>x.role==='manager');assert.ok(manager);
   const login=await post(srv.base,'/api/supplier/login',{code:'KIKUNOI',staffId:manager.id,pin:'1234'});assert.ok(login.token);
   await p.evaluate(token=>localStorage.setItem('rtg_sup_token',token),login.token);await p.reload();await p.locator('#kies [data-werk]').first().waitFor();
   for(const naam of ['Keuken','Bar','Uit te serveren','Kassa vandaag','Reserveringen']){await openActie(p,naam);assert.ok((await p.locator('#doek').innerText()).trim());await geenOverloop(p);}
   await weergaven(p,'tweede-scherm');
   await openActie(p,'Hoofdscherm volgen');await p.evaluate(()=>{const c=new BroadcastChannel('rtg-scherm');c.postMessage({type:'werkplek',werk:'kassa'});c.close();});await p.locator('#doek .cijfers').waitFor();
   const hotel=await post(srv.base,'/api/supplier/roster',{code:'HOSHI'});const hm=hotel.staff.find(x=>x.role==='manager');assert.ok(hm);
   const hl=await post(srv.base,'/api/supplier/login',{code:'HOSHI',staffId:hm.id,pin:'1234'});assert.ok(hl.token);
   await p.evaluate(token=>localStorage.setItem('rtg_sup_token',token),hl.token);await p.reload();await p.locator('#kies [data-werk="gasten"]').waitFor();assert.equal(await p.locator('#kies [data-werk="kamers"],#kies [data-werk="keuken"]').count(),0);await openActie(p,'Reserveringen');assert.ok((await p.locator('#doek').innerText()).trim());await weergaven(p,'tweede-scherm-hotel');
   await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
   await p.evaluate(()=>localStorage.removeItem('rtg_sup_token'));await p.reload();await p.locator('#poort').waitFor();assert.equal(await p.locator('#kies [data-werk]').count(),0);
  }
  await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await geenOverloop(p);
  assert.deepEqual(errors,[]);
 }finally{if(browser)await browser.close();await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
