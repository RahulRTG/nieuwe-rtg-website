/* Dezelfde DS/Edge, maar afzonderlijke partner- en kantoorbevoegdheden. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten,kantoorAlsPersoon}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop,beeld}=require('./lib/ds-toets');
const pw=laadPlaywright();
const zoom=async p=>{await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');};
async function post(base,path,data={},token){const r=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(data)});assert.equal(r.status,200,path);return r.json();}
async function partner(base){const roster=await post(base,'/api/supplier/roster',{code:'KIKUNOI'});const manager=roster.staff.find(x=>x.role==='manager');return (await post(base,'/api/supplier/login',{code:'KIKUNOI',staffId:manager.id,pin:'1234'})).token;}
test('Partnerstudio DS: vier schermen, contextuele voorbereiding en veilige import',{skip:geenBrowser(pw),timeout:240000},async()=>{
 const srv=await startServer();let browser;
 try{
 const token=await partner(srv.base);browser=await pw.chromium.launch(browserOpties(pw));const p=await browser.newPage({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'}),errors=[];
 p.setDefaultTimeout(15000);letOpFouten(p,errors);await p.addInitScript(t=>{localStorage.setItem('rtg_sup_token',t);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},token);
 const writes=[];p.on('request',r=>{if(/\/api\/supplier\/magnaat\/studio\//.test(r.url()))writes.push(r.url());});
 await p.goto(srv.base+'/apps/magnaat-partnerstudio.html');await p.locator('#kpis .kpi').nth(4).waitFor();await weergaven(p,'magnaat-overzicht');await zoom(p);
 for(const [label,id,action,target] of [['Bedrijfsmodel','model','Profiel voorbereiden','profileSector'],['Partnernetwerk','network','Verbinding voorbereiden','relationCode'],['Beoordeling','launch','Review voorbereiden','reviewNote']]){
  await openActie(p,label);await p.locator('#'+id+'.aan').waitFor();assert.equal(await p.locator('[data-screen="'+id+'"]').getAttribute('aria-current'),'page');await weergaven(p,'magnaat-'+id);await zoom(p);await openActie(p,action);assert.equal(await p.locator('#'+target).evaluate(e=>e===document.activeElement),true);
 }
 assert.deepEqual(writes,[],'Edge bereidt voor, zonder profiel, uitnodiging of review te versturen');
 await openActie(p,'Overzicht');const imported=p.waitForResponse(r=>r.url().endsWith('/api/supplier/magnaat/studio/importeer'));await p.locator('#importProfile').click();const result=await (await imported).json();assert.equal(result.overgenomen.aanbod,5);assert.ok(result.tweeling.aanbod.every(x=>x.bevatPrijs===false&&!Object.hasOwn(x,'prijs')));await p.locator('#model.aan').waitFor();await p.getByText('Gazpacho de sandia',{exact:true}).waitFor();await weergaven(p,'magnaat-model-gevuld');await zoom(p);assert.equal(writes.length,1);
 const denied=await fetch(srv.base+'/api/office/magnaat/status',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:'{}'});assert.ok([401,403].includes(denied.status),'Een partner krijgt geen kantoorbevoegdheid');
 assert.deepEqual(errors,[]);
 }finally{if(browser)await browser.close();await stop(srv.child);}
});
test('Controleregister DS: filtering en Edge behouden onafhankelijke bronacties',{skip:geenBrowser(pw),timeout:240000},async()=>{
 const srv=await startServer();let browser,release;
 try{
 const partnerToken=await partner(srv.base);await post(srv.base,'/api/supplier/magnaat/studio',{},partnerToken);
 const token=await kantoorAlsPersoon(srv.base);browser=await pw.chromium.launch(browserOpties(pw));const p=await browser.newPage({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'}),errors=[];
 p.setDefaultTimeout(30000);letOpFouten(p,errors);await p.addInitScript(t=>{localStorage.setItem('rtg_office_token',t);localStorage.setItem('rtg_cookieinfo_v1','1');localStorage.setItem('rtg_lang','nl');},token);
 const writes=[];p.on('request',r=>{if(/\/api\/office\/magnaat\/(scan|beslis|partner\/beslis|controle\/(zet|zelftest|taak|gaten))/.test(r.url()))writes.push(r.url());});
 await p.goto(srv.base+'/apps/magnaat-kantoor.html');await p.locator('.control-point').first().waitFor();await weergaven(p,'magnaat-controleregister');await zoom(p);
 await p.locator('.partnerreview').first().waitFor();assert.equal(await p.locator('[data-partner-action=goedkeuren]').count(),0,'Een concept wordt niet publiceerbaar door de nieuwe vormgeving');
 await openActie(p,'Codepunten zoeken');assert.equal(await p.locator('#controlSearch').evaluate(e=>e===document.activeElement),true);
 await p.locator('#controlSearch').fill('magnaat');const answer=p.waitForResponse(r=>r.url().endsWith('/api/office/magnaat/controle/overzicht')&&r.request().postDataJSON().zoek==='magnaat');await p.locator('#controlFind').click();const data=await (await answer).json();assert.ok(data.punten.length);await p.waitForFunction(names=>JSON.stringify(Array.from(document.querySelectorAll('.control-point h3'),e=>e.textContent))===JSON.stringify(names),data.punten.map(x=>x.naam));
 let captured;const ready=new Promise(r=>captured=r),gate=new Promise(r=>release=r);
 await p.route('**/api/office/magnaat/controle/overzicht',async route=>{if(route.request().postDataJSON().zoek!=='boardroom')return route.continue();const response=await route.fetch();captured();await gate;await route.fulfill({response});});
 await p.locator('#controlSearch').fill('boardroom');await p.locator('#controlFind').click();await ready;
 await p.locator('#controlSearch').fill('magnaat');const current=p.waitForResponse(r=>r.url().endsWith('/api/office/magnaat/controle/overzicht')&&r.request().postDataJSON().zoek==='magnaat');await p.locator('#controlFind').click();await (await current).finished();
 const late=p.waitForResponse(r=>r.url().endsWith('/api/office/magnaat/controle/overzicht')&&r.request().postDataJSON().zoek==='boardroom');release();await (await late).finished();await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 assert.deepEqual(await p.locator('.control-point h3').allTextContents(),data.punten.map(x=>x.naam),'Een vertraagde oude zoekopdracht overschrijft de actuele resultaten niet');
 await p.locator('#register').scrollIntoViewIfNeeded();await beeld(p,'magnaat-register-gevuld');
 for(const label of ['Partnerbeoordelingen','Speelronde','Productkansen']){await openActie(p,label);await geenOverloop(p);}
 await p.locator('#partnerTwins').scrollIntoViewIfNeeded();await beeld(p,'magnaat-partnerbeoordeling');
 assert.deepEqual(writes,[],'Navigeren en zoeken starten geen scan, taak of publicatie');assert.deepEqual(errors,[]);
 }finally{if(release)release();if(browser)await browser.close();await stop(srv.child);}
});
