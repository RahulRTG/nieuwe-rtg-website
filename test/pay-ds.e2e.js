/* Edge bereidt alleen invoer voor; geld blijft bij de bestaande betaalbron. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop}=require('./lib/ds-toets');
const pw=laadPlaywright();
test('Pay: alle werkdelen, voorbereidende Edge, thema’s en heropenen',{skip:geenBrowser(pw),timeout:120000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-pay-ds-'));
 const srv=await startServer({env:{SMTP_URL:'',RTG_DATA_DIR:dir,RTG_EXTERNE_AI_UIT:'1'}}),browser=await pw.chromium.launch(browserOpties(pw));
 try{
 const api=async(p,b,t)=>(await fetch(srv.base+p,{method:'POST',headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:JSON.stringify(b)})).json();
 const lid=await api('/api/auth/register',{name:'Pay DS',email:'pay-ds@example.test',password:'geheim123',geboortedatum:'1980-03-03',tier:'rtg'});assert.ok(lid.token);
 await api('/api/verify/upload',{image:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='},lid.token);
 const ctx=await browser.newContext({viewport:{width:390,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
 await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_cookieinfo_v1','1');},lid.token);
 const p=await ctx.newPage(),errors=[],calls=[];p.setDefaultTimeout(10000);letOpFouten(p,errors);
 p.on('request',r=>{if(r.url().includes('/api/pay/'))calls.push(new URL(r.url()).pathname);});
 await p.goto(srv.base+'/apps/pay.html');await p.locator('#vPay:not([hidden])').waitFor();
 for(const [name,id,deel] of [['Vul een betaling in','xBedrag','Tikken'],['Vul een betaalverzoek in','tBedrag','Klompje, voor wie er niet bij is'],['Kies een ontvanger','sAan','Geld sturen'],['Vul een nieuw tegoed in','gBedrag','Tegoed voor een ander'],['Kies een betaalmaximum','kMax','Betalen aan de kassa']]){
  // The existing part navigation owns which section is visible.
  await openActie(p,deel);
  await openActie(p,name);assert.equal(await p.locator('#'+id).evaluate(e=>e===document.activeElement),true);
  await geenOverloop(p);
 }
 assert.ok(calls.every(x=>/\/(overzicht|tiks|tegoed)$/.test(x)),'Edge veroorzaakt geen financiële mutatie');
 await weergaven(p,'pay');
 await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
 await p.reload();await p.locator('#vPay:not([hidden])').waitFor();assert.equal(await p.locator('#gNieuw').isVisible(),false);assert.equal(await p.locator('#kasAan').isVisible(),false);assert.deepEqual(errors,[]);
 await p.route('**/api/pay/overzicht',r=>r.fulfill({status:401,contentType:'application/json',body:JSON.stringify({error:'Sessie verlopen.'})}));
 await p.reload();await p.locator('#vGate').waitFor();assert.equal(await p.locator('#vPay').isVisible(),false);
 await ctx.close();
 const guest=await browser.newPage();await guest.goto(srv.base+'/apps/pay.html');await guest.locator('#vGate').waitFor();assert.equal(await guest.locator('#vPay').isVisible(),false);await guest.close();
 }finally{await browser.close();await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
