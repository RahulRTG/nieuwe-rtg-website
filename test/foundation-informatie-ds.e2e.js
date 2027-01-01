'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {inrichting}=require('./lib/foundation-route-browser');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop,beeld}=require('./lib/ds-toets');
const f=inrichting(test);
// Routecontract: /apps/foundation/rechten.html.
async function maten(p,n){await weergaven(p,'foundation-'+n);await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='32px');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');}
test('Leeftijdsoverzicht DS: lokale selectie, toetsenbordfocus, Edge en weergaven',{skip:f.skip,timeout:90000},()=>f.bezoek('rechten',async p=>{
 let writes=0;p.on('request',r=>{if(r.method()==='POST'&&r.url().includes('/api/foundation/'))writes++;});
 await openActie(p,'Leeftijd kiezen');assert.equal(await p.locator('#leeftijden [aria-pressed="true"]').evaluate(e=>e===document.activeElement),true);
 await p.getByRole('button',{name:'18 jaar',exact:true}).click();assert.match(await p.locator('#samenvatting').textContent(),/Je bent 18/);
 assert.equal(await p.getByRole('button',{name:'18 jaar',exact:true}).evaluate(e=>e===document.activeElement),true);
 await p.locator('#onderwerpen').getByRole('button',{name:'School',exact:true}).click();assert.equal(await p.locator('#onderwerpen [aria-pressed="true"]').textContent(),'School');
 assert.ok(await p.locator('#regels .regel').count()>0);await maten(p,'rechten');await openActie(p,'Werkuren bekijken');assert.equal(await p.locator('#urenKop').evaluate(e=>e===document.activeElement),true);assert.equal(writes,0);
 await p.reload();await p.waitForFunction(()=>document.querySelector('#samenvatting').textContent.includes('Je bent 15'));assert.equal(await p.locator('#onderwerpen [aria-pressed="true"]').textContent(),'Alles');
}));
// Tweede route: /apps/foundation/winkel.html. Voorraad en prijs komen van de echte server.
const {context,post}=require('./lib/foundation-kind-browser');
const {kantoorAlsPersoon}=require('./helper');
test('Foundationwinkel DS: aanbod, Edge zonder koop, accountdeur en drie thema’s',{skip:f.skip,timeout:90000},async()=>{
 const kantoor=await kantoorAlsPersoon(f.srv.base);
 await post(f.srv.base,'/api/rtfos/winkel/artikel/zet',{naam:'Tas voor de buurt',euro:12.5,voorraad:3,doel:'Buurtatelier'},kantoor);
 const ctx=await context(f.browser,f.ouder);
 await ctx.addInitScript(t=>localStorage.setItem('rtg_member_token',t),f.lidToken);
 try{const p=await ctx.newPage();let koop=0;p.on('request',r=>{if(r.url().endsWith('/winkel/koop'))koop++;});
 await p.goto(f.srv.base+'/apps/foundation/winkel.html');await p.locator('[data-aantal]').first().waitFor();await maten(p,'winkel');
 assert.match(await p.locator('#winkelIn').textContent(),/12,50/);assert.match(await p.locator('#wuitleg').textContent(),/geen giftbewijs/);
 await openActie(p,'Aankoop voorbereiden');assert.equal(await p.locator('[data-aantal]').first().evaluate(e=>e===document.activeElement),true);
 await openActie(p,'Bestellingen bekijken');assert.equal(await p.locator('#bestellingenKop').evaluate(e=>e===document.activeElement),true);assert.equal(koop,0);
 }finally{await ctx.close();}
 const gast=await context(f.browser,f.ouder);try{const p=await gast.newPage();let calls=0;p.on('request',r=>{if(r.url().includes('/api/rtfos/winkel'))calls++;});await p.goto(f.srv.base+'/apps/foundation/winkel.html');await p.locator('#poort').waitFor();assert.equal(await p.locator('#mijnKaart').isVisible(),false);assert.equal(await p.locator('[data-koop]').count(),0);assert.equal(calls,0);await geenOverloop(p);}finally{await gast.close();}
});
