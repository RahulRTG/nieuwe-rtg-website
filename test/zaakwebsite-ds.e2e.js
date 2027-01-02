/* Een echte lokale zaakwebsite, geen publicatie naar een externe dienst. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop}=require('./lib/ds-toets');
const pw=laadPlaywright();
test('Zaakwebsite: genereren, bronacties, offline, hervatten en ongeldige planning',{skip:geenBrowser(pw),timeout:120000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-zaakwebsite-ds-'));
 const srv=await startServer({env:{SMTP_URL:'',RTG_DATA_DIR:dir,RTG_EXTERNE_AI_UIT:'1'}}),browser=await pw.chromium.launch(browserOpties(pw));
 try{
 const response=await fetch(srv.base+'/api/supplier/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'rahul',password:'Imran'})});
 const login=await response.json();assert.ok(login.token);
 const ctx=await browser.newContext({viewport:{width:390,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
 await ctx.addInitScript(t=>{localStorage.setItem('rtg_sup_token',t);localStorage.setItem('rtg_cookieinfo_v1','1');},login.token);
 const p=await ctx.newPage(),errors=[],calls=[];p.setDefaultTimeout(10000);letOpFouten(p,errors);
 p.on('request',r=>{if(r.url().includes('/api/supplier/site/'))calls.push(new URL(r.url()).pathname);});
 await p.goto(srv.base+'/apps/zaakweb.html');await p.locator('#maak').click();await p.locator('#uit').waitFor();
 const generated=calls.length;
 // Het app-menu hangt zijn knop later op dan de Edge; pas daarna is te zien of er twee menuknoppen staan.
 await p.locator('.ds-edge__mond').waitFor();await p.locator('#osMenuBtn').waitFor({state:'attached'});
 assert.equal(await p.locator('#osMenuBtn').isVisible(),false,'naast de Edge staat geen tweede menuknop');
 await openActie(p,'Bekijk de websitecijfers');await p.getByText('Niet gemeten:',{exact:false}).waitFor();
 await openActie(p,'Bekijk eerdere websiteversies');await p.locator('#histvak').getByText('Nog geen eerdere versies.',{exact:false}).waitFor();
 await openActie(p,'Bekijk wie op de website staat');await p.getByText('Alleen wie u hier aanzet,',{exact:false}).waitFor();
 await openActie(p,'Bekijk het publicatiespoor');await p.locator('#histvak p').first().waitFor();
 await openActie(p,'Lees de websitestatus opnieuw');await p.waitForFunction(()=>!document.querySelector('#vernieuw').disabled);
 assert.ok(calls.slice(generated).every(x=>/\/(mijn|cijfers|versies|team|spoor)$/.test(x)),'Edge publiceert niets');
 const before=calls.length;p.once('dialog',d=>d.accept('geen datum'));await p.locator('#plan').click();await p.getByText('Vul een geldig publicatiemoment in.',{exact:true}).waitFor();assert.equal(calls.length,before);
 await weergaven(p,'zaakwebsite');await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
 await p.locator('#uit').click();await p.locator('#aan').waitFor();await p.reload();await p.locator('#aan').waitFor();assert.match(await p.locator('#stand').innerText(),/Offline/);
 await p.locator('#aan').click();await p.locator('#uit').waitFor();
 await p.route('**/api/supplier/site/mijn',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Websitebron tijdelijk niet beschikbaar.'})}));await openActie(p,'Lees de websitestatus opnieuw');await p.getByText('Websitebron tijdelijk niet beschikbaar.',{exact:true}).waitFor();assert.equal(await p.locator('#uit').count(),0);
 await p.unroute('**/api/supplier/site/mijn');await openActie(p,'Lees de websitestatus opnieuw');await p.locator('#uit').waitFor();assert.deepEqual(errors,[]);
 await ctx.close();const guest=await browser.newPage();await guest.goto(srv.base+'/apps/zaakweb.html');await guest.getByText('Log eerst in op de zaak-app.',{exact:true}).waitFor();assert.equal(await guest.locator('#vernieuw').isVisible(),false);await guest.close();
 }finally{await browser.close();await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
