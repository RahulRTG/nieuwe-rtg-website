/* De echte woningbron blijft eigenaar van aanbod en opslag; Edge bereidt alleen voor. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,maakBetaaldRtgTestaccount,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop,beeld}=require('./lib/ds-toets');
const pw=laadPlaywright();
test('Thuis: zoeken, detail, wenslijst en hostbeheer via dezelfde Edge',{skip:geenBrowser(pw),timeout:120000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-thuis-ds-'));
 const srv=await startServer({env:{SMTP_URL:'',RTG_DATA_DIR:dir,RTG_EXTERNE_AI_UIT:'1'}}),browser=await pw.chromium.launch(browserOpties(pw));
 try{
 const api=async(p,b,t)=>(await fetch(srv.base+p,{method:'POST',headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:JSON.stringify(b||{})})).json();
 const host=await api('/api/login',{tier:'business'}),gast=await api('/api/auth/register',{name:'Thuis DS',email:'thuis-ds@example.test',password:'geheim123',geboortedatum:'1980-03-03',tier:'rtg'});assert.ok(host.token&&gast.token);
 maakBetaaldRtgTestaccount(dir,'thuis-ds@example.test');
 const woning=await api('/api/thuis/huis',{huis:{titel:'Duinhuis DS',plaats:'DSDuinen',prijs:120,maxGasten:4,instant:false,keyless:false}},host.token);assert.ok(woning.huis.id);
 const ctx=await browser.newContext({viewport:{width:390,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
 await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_cookieinfo_v1','1');},gast.token);
 const p=await ctx.newPage(),errors=[],writes=[];p.setDefaultTimeout(10000);letOpFouten(p,errors);
 p.on('request',r=>{if(/\/api\/thuis\/(huis|boek|wens|beslis|annuleer)$/.test(new URL(r.url()).pathname))writes.push(new URL(r.url()).pathname);});
 await p.goto(srv.base+'/apps/thuis.html');await p.locator('#zUit .huis').first().waitFor();
 await openActie(p,'Kies een bestemming');assert.equal(await p.locator('#zPlaats').evaluate(e=>e===document.activeElement),true);
 await p.getByLabel('Waarheen',{exact:true}).fill('DSDuinen');await p.locator('#zGo').click();await p.locator('#zUit .huis').filter({hasText:'Duinhuis DS'}).waitFor();
 await p.route('**/api/thuis/zoek',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Aanbod tijdelijk niet beschikbaar.'})}));await p.locator('#zGo').click();await p.locator('#zUit').filter({hasText:'Aanbod tijdelijk niet beschikbaar.'}).waitFor();assert.equal(await p.locator('#zUit .huis').count(),0);await p.unroute('**/api/thuis/zoek');await p.locator('#zGo').click();await p.locator('#zUit .huis').filter({hasText:'Duinhuis DS'}).waitFor();
 await weergaven(p,'thuis-zoeken');await p.setViewportSize({width:390,height:900});
 const card=p.locator('#zUit .huis').filter({hasText:'Duinhuis DS'});await card.click();await p.locator('#blad[open]').waitFor();
 assert.equal(await p.locator('#bladTerug').evaluate(e=>e===document.activeElement),true);
 await p.locator('#bBoek').click();await p.locator('#bMelding').filter({hasText:'Kies eerst aankomst- en vertrekdatum'}).waitFor();assert.equal(writes.length,0);
 await geenOverloop(p);await beeld(p,'thuis-detail-390');await p.keyboard.press('Escape');assert.equal(await p.locator('#blad').isVisible(),false);assert.equal(await card.evaluate(e=>e===document.activeElement),true);
 await card.click();await p.locator('#bWens').click();await p.locator('#bMelding').filter({hasText:'Wenslijst bijgewerkt'}).waitFor();await p.locator('#bladTerug').click();
 await openActie(p,'Bekijk mijn reizen en wensen');await p.locator('#wUit .huis').filter({hasText:'Duinhuis DS'}).waitFor();await geenOverloop(p);
 await openActie(p,'Open mijn hostbeheer');await openActie(p,'Bereid een woning voor');assert.equal(await p.locator('#nTitel').evaluate(e=>e===document.activeElement),true);assert.deepEqual(writes,['/api/thuis/wens']);
 await p.locator('#nTitel').fill('Mijn proefhuis DS');await p.locator('#nPlaats').fill('Testduin');await p.locator('#nZet').click();await p.locator('#hHuizen').filter({hasText:'Mijn proefhuis DS'}).waitFor();
 assert.deepEqual(writes,['/api/thuis/wens','/api/thuis/huis']);
 await weergaven(p,'thuis-host');await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
 await p.reload();await openActie(p,'Open mijn hostbeheer');await p.locator('#hHuizen').filter({hasText:'Mijn proefhuis DS'}).waitFor();
 await p.route('**/api/thuis/huizen',r=>r.fulfill({status:403,contentType:'application/json',body:JSON.stringify({error:'Geen toegang tot deze woningen.'})}));await p.locator('#tabHost').click();await p.locator('#hHuizen').filter({hasText:'Geen toegang tot deze woningen.'}).waitFor();assert.equal(await p.locator('#hHuizen [data-advies]').count(),0);
 assert.deepEqual(errors,[]);await ctx.close();
 }finally{await browser.close();await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
