'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {inrichting}=require('./lib/foundation-route-browser');
const {weergaven,openActie}=require('./lib/persoonlijk-ds');
const {geenOverloop}=require('./lib/ds-toets');
const f=inrichting(test);
const route='/apps/foundation/liedjes.html';
test('Liedjes: categorie, lezen en Edge terugkeer behouden keuze en toetsenbordfocus',{skip:f.skip,timeout:180000},()=>f.bezoek('liedjes',async p=>{
 await p.locator('.titelknop').first().waitFor();const alles=await p.locator('.titelknop').count();assert.ok(alles>3);
 await weergaven(p,'liedjes-collectie');await p.setViewportSize({width:390,height:900});
 await openActie(p,'Handjes bekijken');assert.equal(await p.locator('[data-s=hand]').getAttribute('aria-pressed'),'true');assert.ok(await p.locator('.titelknop').count()<alles);
 const keuze=p.locator('.titelknop').first(),id=await keuze.getAttribute('data-lied');await keuze.click();await p.locator('#leesblok').waitFor();assert.equal(await p.locator('#liedtitel').evaluate(e=>e===document.activeElement),true);
 assert.equal(await p.locator('#kiesblok [data-ds-actie]').first().isVisible(),false);await weergaven(p,'liedjes-lezen');await p.setViewportSize({width:390,height:900});
 await p.evaluate(()=>document.documentElement.style.fontSize='32px');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
 await openActie(p,'Ander liedje kiezen');await p.locator('#kiesblok').waitFor();assert.equal(await p.locator('[data-lied="'+id+'"]').evaluate(e=>e===document.activeElement),true);assert.equal(await p.locator('[data-s=hand]').getAttribute('aria-pressed'),'true');
 await p.locator('[data-s=alles]').click();assert.equal(await p.locator('.titelknop').count(),alles);assert.equal(await p.locator('audio,video').count(),0);
}));

test('Liedjes: onbereikbare toegangsbron houdt het leesboek gesloten',{skip:f.skip,timeout:60000},async()=>{
 const {context}=require('./lib/foundation-kind-browser');const c=await context(f.browser,f.sessie);
 try{const p=await c.newPage();await p.route('**/api/rtf/toegang',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({reden:'Toegang kan nu niet worden gecontroleerd.'})}));await p.goto(f.srv.base+route);await p.locator('#rtf-toegang-slot [data-rtf-wissel]').waitFor();assert.equal(await p.locator('html').evaluate(e=>e.classList.contains('rtf-toegang-dicht')),true);assert.equal(await p.locator('#hoofd').isVisible(),false);assert.equal(await p.locator('#hoofd').evaluate(e=>!!e.closest('[inert]')),true);}finally{await c.close();}
});
