/* Centrale thuisbediening: echte tijdelijke bronnen, Edge bereidt alleen voor. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {inrichting}=require('./lib/foundation-route-browser');
const {context}=require('./lib/foundation-kind-browser');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop,beeld}=require('./lib/ds-toets');
const {letOpFouten}=require('./helper');
const f=inrichting(test);
async function groot(p){await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');}
test('Home Kit DS: drie modi, apparaten, Edge zonder mutatie en heropend voorstel',{skip:f.skip,timeout:120000},async()=>{
 const ctx=await context(f.browser,f.ouder),errors=[];
 try{
 await ctx.addInitScript(t=>localStorage.setItem('rtg_member_token',t),f.lidToken);
 const p=await ctx.newPage();letOpFouten(p,errors);
 await p.goto(f.srv.base+'/apps/home.html');await p.locator('.ap').first().waitFor();await weergaven(p,'homekit');
 let wijzigingen=0;p.on('request',r=>{if(/\/api\/home\/(zet|alles-uit|scene\/(bewaar|start|weg)|merk\/(verbind|ontkoppel))$/.test(r.url()))wijzigingen++;});
 await openActie(p,'Apparaten bekijken');assert.equal(await p.locator('#kamers').evaluate(e=>e===document.activeElement),true);
 await openActie(p,'Merken bekijken');assert.equal(await p.locator('#merkenKop').evaluate(e=>e===document.activeElement),true);
 await openActie(p,'Scène voorbereiden');assert.equal(await p.locator('#wens').evaluate(e=>e===document.activeElement),true);assert.equal(wijzigingen,0);
 await p.locator('#maak').click();await p.locator('#vBewaar').waitFor();assert.equal(wijzigingen,0);await weergaven(p,'homekit-voorstel');await groot(p);
 await p.locator('#voorstel').scrollIntoViewIfNeeded();await beeld(p,'homekit-voorstel-mobiel');
 await p.locator('#vBewaar').click();await p.waitForFunction(()=>document.querySelector('#melding').textContent.includes('nog niet gestart'));
 assert.equal(wijzigingen,1);await p.reload();await p.locator('.scstart').first().waitFor();assert.match(await p.locator('#scenes').textContent(),/Filmavond/);
 await p.locator('#kamers').scrollIntoViewIfNeeded();await beeld(p,'homekit-apparaten');await groot(p);assert.deepEqual(errors,[]);
 const guest=await f.browser.newPage({viewport:{width:390,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
 await guest.goto(f.srv.base+'/apps/home.html',{waitUntil:'networkidle'});await guest.locator('.ds-edge__balk').waitFor({state:'attached'});await guest.getByRole('heading',{name:'Log eerst in'}).waitFor();await weergaven(guest,'homekit-toegang');await guest.close();
 }finally{await ctx.close();}
});
test('Veilig thuis DS: voorbereiding, bronstatus, geweigerde locatie, uitval en heropenen',{skip:f.skip,timeout:120000},async()=>{
 const ctx=await context(f.browser,f.ouder),errors=[];
 try{
 const p=await ctx.newPage();letOpFouten(p,errors);
 const denied=await fetch(f.srv.base+'/api/rtf/toegang',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({appId:'rtf-veilig',scherm:'app'})});assert.ok([401,403].includes(denied.status));
 await p.goto(f.srv.base+'/apps/foundation/veilig.html');await p.locator('#statuskn button').first().waitFor();await p.waitForFunction(()=>document.querySelector('#deelstatus').textContent.includes('deelt nu niets'));
 await weergaven(p,'veiligthuis');
 let mutaties=0;
 p.on('request',r=>{if(r.method()==='POST'&&/\/api\/foundation\/gezin\/(locatie|bericht)/.test(r.url()))mutaties++;});
 await p.evaluate(()=>{window.geoVragen=0;navigator.geolocation.getCurrentPosition=(_ok,nee)=>{window.geoVragen++;nee({code:1});};});
 await openActie(p,'Gezinsberichten bekijken');assert.equal(await p.locator('#famKop').evaluate(e=>e===document.activeElement),true);
 await openActie(p,'Hulpvraag voorbereiden');assert.equal(await p.locator('#hulpKop').evaluate(e=>e===document.activeElement),true);
 assert.equal(mutaties,0);assert.equal(await p.evaluate(()=>window.geoVragen),0);
 await weergaven(p,'veiligthuis-hulp');await groot(p);
 await openActie(p,'Gezinsstatus kiezen');assert.equal(await p.locator('#statuskn').evaluate(e=>e===document.activeElement),true);
 await f.antwoord(p,'/api/foundation/gezin/locatie',()=>p.locator('#statuskn').getByRole('button',{name:'veilig thuis',exact:true}).click());
 await p.waitForFunction(()=>document.querySelector('#ok').textContent.includes('Je berichtje is gedeeld'));
 await p.reload();await p.waitForFunction(()=>document.querySelector('#deelstatus').textContent.includes('op dit moment'));assert.match(await p.locator('#fam').textContent(),/veilig thuis/);
 await openActie(p,'Gezinsberichten bekijken');await weergaven(p,'veiligthuis-gezin');await groot(p);
 await openActie(p,'Gezinsstatus kiezen');
 await p.evaluate(()=>{navigator.geolocation.getCurrentPosition=(_ok,nee)=>nee({code:1});});
 await p.route('**/api/foundation/gezin/locatie',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Niet beschikbaar'})}));
 await p.locator('#deelLoc').click();await p.waitForFunction(()=>document.querySelector('#fout').textContent.includes('niet bevestigd'));assert.equal(await p.locator('#ok').textContent(),'');assert.doesNotMatch(await p.locator('#fout').textContent(),/wel verstuurd/);
 await p.unroute('**/api/foundation/gezin/locatie');
 await p.route('**/api/foundation/gezin/locatie',r=>r.fulfill({status:200,contentType:'application/json',body:'{}'}));await p.locator('#statuskn button').first().click();await p.waitForFunction(()=>document.querySelector('#fout').textContent.includes('niet bevestigd'));assert.equal(await p.locator('#ok').textContent(),'');await p.unroute('**/api/foundation/gezin/locatie');
 await f.antwoord(p,'/api/foundation/gezin/locatie/stop',()=>p.locator('#stopLoc').click());await p.waitForFunction(()=>document.querySelector('#deelstatus').textContent.includes('deelt nu niets'));
 await p.route('**/api/foundation/gezin/*/locaties',r=>r.fulfill({status:503,contentType:'application/json',body:'{}'}));await p.reload();await p.waitForFunction(()=>document.querySelector('#deelstatus').textContent.includes('niet worden gecontroleerd'));assert.doesNotMatch(await p.locator('#fam').textContent(),/Nog niemand/);
 await p.unroute('**/api/foundation/gezin/*/locaties');await p.reload();await p.waitForFunction(()=>document.querySelector('#deelstatus').textContent.includes('deelt nu niets'));
 await openActie(p,'Hulpvraag voorbereiden');await p.evaluate(()=>{window.geoVragen=0;navigator.geolocation.getCurrentPosition=(_ok,nee)=>{window.geoVragen++;nee({code:1});};});await f.antwoord(p,'/api/foundation/gezin/bericht',()=>p.locator('#sos').click());await p.waitForFunction(()=>document.querySelector('#sosOk').textContent.includes('opgeslagen voor'));
 assert.match(await p.locator('#sosOk').textContent(),/gelezen.*niet bevestigd/);assert.equal(await p.evaluate(()=>window.geoVragen),0,'hulpvraag deelt niet stilzwijgend een locatie');
 const berichten=await fetch(f.srv.base+'/api/foundation/gezin/'+f.sessie.code+'/berichten',{headers:{Authorization:'Bearer '+f.sessie.token}}).then(r=>r.json());assert.ok(berichten.berichten.some(b=>b.soort==='hulp'),'een ander gezinsprofiel leest de werkelijk opgeslagen hulpvraag');
 await p.getByRole('button',{name:'Noodbericht voorbereiden',exact:true}).click();await p.locator('#nsMaak').click();await p.locator('#nsTekst').waitFor();assert.doesNotMatch(await p.locator('#nsTekst').textContent(),/satelliet/);assert.match(await p.locator('#nsSms').getAttribute('href'),/^sms:/);await groot(p);await beeld(p,'veiligthuis-noodbericht');
 assert.deepEqual(errors,[]);
 }finally{await ctx.close();}
});
