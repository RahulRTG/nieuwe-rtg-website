/* Catalogi blijven van hun domein; zoeken, bewaren en lezen door de echte browser. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {inrichting}=require('./lib/foundation-route-browser');
const {context}=require('./lib/foundation-kind-browser');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {alleenDs,geenOverloop,beeld}=require('./lib/ds-toets');
const {letOpFouten}=require('./helper');
const f=inrichting(test);
const routes={bieb:'/apps/foundation/bieb.html',geloofbieb:'/apps/foundation/geloofbieb.html',magazine:'/apps/foundation/magazine.html'};
async function maten(p,naam){await weergaven(p,naam);await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='32px');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');}
for(const naam of ['bieb','geloofbieb'])test(naam+' DS: zoeken, bewaren, heropenen, verwijderen en eerlijke uitval',{skip:f.skip,timeout:90000},async()=>{
 const ctx=await context(f.browser,f.sessie),fouten=[];
 try{const p=await ctx.newPage();letOpFouten(p,fouten);await p.goto(f.srv.base+routes[naam]);await p.locator('#bGrid .app').first().waitFor();await alleenDs(p);
 const api=naam==='bieb'?'/api/rtf/bieb':'/api/rtf/geloof';
 await openActie(p,'Zoeken in de bibliotheek');assert.equal(await p.locator('#bZoek').evaluate(e=>e===document.activeElement),true);
 const titel=await p.locator('#bGrid .app > b').first().textContent();await p.locator('#bZoek').fill(titel);await p.waitForResponse(r=>r.url().endsWith(api+'/catalogus'));await p.waitForFunction(t=>document.querySelector('#bGrid .app > b')?.textContent===t,titel);
 const knop=p.locator('#bGrid .bin').first(),id=await knop.getAttribute('data-id');await f.antwoord(p,api+'/installeer',()=>knop.click());await p.locator('.bweg[data-id="'+id+'"]').waitFor();
 await openActie(p,naam==='bieb'?'Mijn apps bekijken':'Mijn boekenkast bekijken');await p.locator('#bMijn[aria-pressed="true"]').waitFor();await p.locator('.bweg[data-id="'+id+'"]').waitFor();
 if(naam==='geloofbieb'){
 await p.locator('.blees[data-id="'+id+'"]').click();await p.locator('dialog[open]').waitFor();assert.equal(await p.locator('.lees-overlay h2').textContent(),titel);await p.keyboard.press('Tab');assert.equal(await p.locator('.lees-overlay').evaluate(e=>e.contains(document.activeElement)),true);await beeld(p,'foundation-lezen-tekst');await p.keyboard.press('Escape');await p.locator('.lees-overlay').waitFor({state:'detached'});assert.equal(await p.locator('.lees-overlay').count(),0);assert.equal(await p.locator('.blees[data-id="'+id+'"]').evaluate(e=>e===document.activeElement),true);
 }
 await maten(p,'foundation-'+naam);await p.reload();await p.locator('#bGrid .app').first().waitFor();await p.locator('#bMijn').click();await p.locator('.bweg[data-id="'+id+'"]').waitFor();
 await p.route('**'+api+'/weg',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Opslaan tijdelijk niet beschikbaar'})}));await p.locator('.bweg[data-id="'+id+'"]').click();await p.waitForFunction(()=>document.querySelector('#bStatus')?.textContent.includes('niet bevestigd'));assert.equal(await p.locator('.bweg[data-id="'+id+'"]').count(),1);await p.unroute('**'+api+'/weg');
 await f.antwoord(p,api+'/weg',()=>p.locator('.bweg[data-id="'+id+'"]').click());await p.locator('.bweg[data-id="'+id+'"]').waitFor({state:'detached'});
 await p.locator('#bibVraag').fill(naam==='bieb'?'rekenen':'stilte en aandacht');await f.antwoord(p,api+'/ai',()=>p.locator('#bibGo').click());await p.waitForFunction(()=>document.querySelector('#bibUit')?.textContent.includes('geen modelantwoord'));assert.ok((await p.locator('#bibUit').textContent()).length>60);
 await p.route('**'+api+'/mijn',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Catalogus tijdelijk niet beschikbaar'})}));await p.locator('#bMijn').click();await p.waitForFunction(()=>document.querySelector('#bGrid')?.textContent.includes('tijdelijk niet beschikbaar'));assert.match(await p.locator('#bGrid').textContent(),/tijdelijk niet beschikbaar/);assert.equal(await p.locator('#bGrid .app').count(),0);assert.deepEqual(fouten,[]);
 }finally{await ctx.close();}
});
test('Magazine DS: inhoud en Edge-ingangen op drie formaten',{skip:f.skip,timeout:60000},async()=>{
 const ctx=await context(f.browser,f.sessie),fouten=[];
 try{const p=await ctx.newPage();letOpFouten(p,fouten);await p.goto(f.srv.base+routes.magazine);await p.locator('.ds-edge__balk').waitFor({state:'attached'});await alleenDs(p);await openActie(p,'Lees over de bijdrage');await p.waitForURL('**#bijdrage');await openActie(p,'Ontdek waar je kunt meedoen');await p.waitForURL('**#verder');assert.equal(await p.locator('.ingangen a').count(),3);assert.match(await p.locator('.wist').first().textContent(),/geen financieel verslag/);await maten(p,'foundation-magazine');assert.deepEqual(fouten,[]);
 }finally{await ctx.close();}
});
test('Bibliotheek DS: een vertraagd zoekantwoord vervangt de nieuwste zoekvraag niet',{skip:f.skip,timeout:60000},async()=>{
 const ctx=await context(f.browser,f.sessie),fouten=[];let vrij;
 const wachten=new Promise(r=>{vrij=r;});
 try{const p=await ctx.newPage();letOpFouten(p,fouten);await p.goto(f.srv.base+routes.bieb);await p.locator('#bGrid .app').first().waitFor();
 let gezien;const onderweg=new Promise(r=>{gezien=r;});
 await p.route('**/api/rtf/bieb/catalogus',async route=>{if(route.request().postDataJSON().zoek==='rekenen'){const antwoord=await route.fetch();gezien();await wachten;await route.fulfill({response:antwoord});}else await route.continue();});
 await p.locator('#bZoek').fill('rekenen');await onderweg;await p.locator('#bZoek').fill('zzznietbestaand');await p.waitForFunction(()=>document.querySelector('#bGrid')?.textContent==='Niets gevonden.');
 const gereed=p.waitForResponse(r=>r.url().endsWith('/catalogus')&&r.request().postDataJSON().zoek==='rekenen');vrij();await gereed;await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));assert.equal(await p.locator('#bGrid').textContent(),'Niets gevonden.');assert.equal(await p.locator('#bZoek').inputValue(),'zzznietbestaand');assert.deepEqual(fouten,[]);
 }finally{vrij();await ctx.close();}
});
