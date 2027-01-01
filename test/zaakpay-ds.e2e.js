/* Edge bereidt invoer voor; de bestaande zaakketen bewijst de geldmutaties. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop}=require('./lib/ds-toets');
const pw=laadPlaywright();
test('Zaakpay: Edge zonder mutatie, actuele bronnen, fout en heropenen',{skip:geenBrowser(pw),timeout:120000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-zaakpay-ds-'));
 const srv=await startServer({env:{SMTP_URL:'',RTG_DATA_DIR:dir,RTG_EXTERNE_AI_UIT:'1'}}),browser=await pw.chromium.launch(browserOpties(pw));
 try{
 const response=await fetch(srv.base+'/api/supplier/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'rahul',password:'Imran'})});
 const login=await response.json();assert.ok(login.token);
 const ctx=await browser.newContext({viewport:{width:390,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
 await ctx.addInitScript(t=>{localStorage.setItem('rtg_sup_token',t);localStorage.setItem('rtg_cookieinfo_v1','1');},login.token);
 const p=await ctx.newPage(),errors=[],calls=[];p.setDefaultTimeout(10000);letOpFouten(p,errors);
 p.on('request',r=>{if(r.url().includes('/api/supplier/pay/'))calls.push(new URL(r.url()).pathname);});
 await p.goto(srv.base+'/apps/zaakpay.html');await p.waitForFunction(()=>document.querySelector('#saldo').textContent.includes(','));
 assert.ok(await p.locator('#main .kaart').first().evaluate(e=>e.getBoundingClientRect().width>300),'Mobiel heeft een enkele leesbare kolom');
 await openActie(p,'Vul een betaalcode in');assert.equal(await p.locator('#iCode').evaluate(e=>e===document.activeElement),true);
 await openActie(p,'Vul een nieuw tegoed in');assert.equal(await p.locator('#tBedrag').evaluate(e=>e===document.activeElement),true);
 await openActie(p,'Lees saldo en tegoeden opnieuw');await p.waitForFunction(()=>!document.querySelector('#opnieuw').disabled);
 assert.ok(calls.every(x=>/^\/api\/supplier\/pay\/(overzicht|tegoed|rekening\/stand)$/.test(x)),'Edge schrijft geen geldmutaties');
 await weergaven(p,'zaakpay');await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
 await p.route('**/api/supplier/pay/overzicht',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Bron tijdelijk niet beschikbaar.'})}));
 await p.route('**/api/supplier/pay/tegoed',r=>r.fulfill({status:503,contentType:'application/json',body:'{}'}));
 await openActie(p,'Lees saldo en tegoeden opnieuw');await p.getByText('Niet beschikbaar',{exact:true}).waitFor();await p.getByText('Openstaande tegoeden konden niet worden opgehaald. Vernieuw om opnieuw te lezen.',{exact:true}).waitFor();
 assert.equal(await p.locator('#boekingen .regel').count(),0);
 await p.unroute('**/api/supplier/pay/overzicht');await p.unroute('**/api/supplier/pay/tegoed');await openActie(p,'Lees saldo en tegoeden opnieuw');await p.waitForFunction(()=>document.querySelector('#saldo').textContent.includes(','));
 await p.reload();await p.waitForFunction(()=>document.querySelector('#saldo').textContent.includes(','));assert.equal(await p.locator('#tNieuw').isVisible(),false);
 await p.route('**/api/supplier/pay/overzicht',r=>r.fulfill({status:401,contentType:'application/json',body:JSON.stringify({error:'Sessie verlopen.'})}));await openActie(p,'Lees saldo en tegoeden opnieuw');await p.locator('.rtgdeur').waitFor();assert.equal(await p.locator('#opnieuw').isVisible(),false);assert.deepEqual(errors,[]);
 await ctx.close();const guest=await browser.newPage();await guest.goto(srv.base+'/apps/zaakpay.html');await guest.locator('.rtgdeur').waitFor();assert.equal(await guest.locator('#opnieuw').isVisible(),false);await guest.close();
 }finally{await browser.close();await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
