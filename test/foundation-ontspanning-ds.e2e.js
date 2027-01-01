/* Echte Foundation-toegang; rust en verhalen schrijven geen oefenresultaten weg. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {inrichting}=require('./lib/foundation-route-browser');
const {context}=require('./lib/foundation-kind-browser');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {alleenDs,bladen,geenOverloop,beeld}=require('./lib/ds-toets');
const {letOpFouten}=require('./helper');
const f=inrichting(test);
const routes={rust:'/apps/foundation/rust.html',verhaaltje:'/apps/foundation/verhaaltje.html'};
async function bezoek(naam,werk){const ctx=await context(f.browser,f.sessie),fouten=[];try{const p=await ctx.newPage();letOpFouten(p,fouten);await f.land(p,naam,f.srv.base);await werk(p);assert.deepEqual(fouten,[]);}finally{await ctx.close();}}
async function maten(p,naam){await weergaven(p,'foundation-'+naam);await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='32px');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');}
test('Even rust DS: Edge, stoppen, paneelwissel, minuut, tekenen en lokaal heropenen',{skip:f.skip,timeout:90000},()=>bezoek('rust',async p=>{
 await beeld(p,'foundation-rust-licht');await p.clock.install();await openActie(p,'Ademhaling beginnen');assert.equal(await p.locator('#fase').textContent(),'Adem in');assert.equal(await p.locator('#ademStart').getAttribute('aria-pressed'),'true');
 await p.clock.runFor(4100);assert.equal(await p.locator('#fase').textContent(),'Houd vast');await openActie(p,'Ademhaling stoppen');assert.equal(await p.locator('#fase').textContent(),'Klaar?');
 // Start/stop in dezelfde browserbeurt: geen achtergebleven starttimer.
 await p.evaluate(()=>{document.querySelector('#ademStart').click();document.querySelector('#ademStart').click();});await p.clock.runFor(100);assert.equal(await p.locator('#fase').textContent(),'Klaar?');
 await p.locator('#ademStart').click();await p.locator('[data-t="stil"]').click();await p.clock.runFor(4100);assert.equal(await p.locator('#fase').textContent(),'Klaar?');assert.equal(await p.locator('#tab-adem').isVisible(),false);
 await openActie(p,'Een stiltemoment beginnen');await p.clock.runFor(61000);assert.match(await p.locator('#stilTekst').textContent(),/minuut helemaal voor jou/);assert.equal(await p.locator('#stilStart').getAttribute('aria-pressed'),'false');
 await p.locator('[data-t="teken"]').click();await p.locator('[data-kl="blauw"]').focus();await p.keyboard.press('Enter');assert.equal(await p.locator('[data-kl="blauw"]').getAttribute('aria-pressed'),'true');
 const c=p.locator('#doodle');await c.scrollIntoViewIfNeeded();const box=await c.boundingBox(),leeg=await c.evaluate(e=>e.toDataURL());await p.mouse.move(box.x+20,box.y+20);await p.mouse.down();await p.mouse.move(box.x+120,box.y+70,{steps:10});await p.mouse.up();assert.notEqual(await c.evaluate(e=>e.toDataURL()),leeg);
 await p.locator('[data-t="kaart"]').click();const kaart=await p.locator('#bemtekst').textContent();await openActie(p,'Een andere bemoediging lezen');assert.notEqual(await p.locator('#bemtekst').textContent(),kaart);
 await p.locator('[data-t="teken"]').click();assert.notEqual(await c.evaluate(e=>e.toDataURL()),leeg);await beeld(p,'foundation-rust-tekenen');await p.locator('#tekenWis').click();assert.equal(await c.evaluate(e=>e.toDataURL()),leeg);
 await p.clock.resume();await p.locator('[data-t="adem"]').click();await maten(p,'rust');await p.reload();await p.locator('#ademStart').waitFor();assert.equal(await p.locator('#ademStart').getAttribute('aria-pressed'),'false');assert.equal(await p.locator('#fase').textContent(),'Klaar?');
}));
test('Voorlezen DS: alle verhalen, eigen leestempo, napraten, focus en Edge',{skip:f.skip,timeout:90000},()=>bezoek('verhaaltje',async p=>{
 const knoppen=p.locator('#keuzelijst .titelknop');await knoppen.first().waitFor();assert.equal(await knoppen.count(),6);await maten(p,'verhaaltje');
 await openActie(p,'Lees De muis die niet kon slapen');assert.equal(await p.locator('#verhaaltitel').evaluate(e=>e===document.activeElement),true);assert.equal(await p.locator('#terug').isDisabled(),true);
 await openActie(p,'Volgende bladzijde lezen');assert.equal(await p.locator('#paginaatje').textContent(),'bladzijde 2 van 7');await p.locator('#terug').click();assert.equal(await p.locator('#paginaatje').textContent(),'bladzijde 1 van 7');await beeld(p,'foundation-verhaaltje-lezen');await openActie(p,'Een ander verhaal kiezen');assert.equal(await knoppen.first().evaluate(e=>e===document.activeElement),true);
 for(let i=0;i<6;i++){
  await knoppen.nth(i).focus();await p.keyboard.press('Enter');const totaal=Number((await p.locator('#paginaatje').textContent()).match(/van (\d+)/)[1]);
  for(let b=1;b<totaal;b++)await p.locator('#verder').click();assert.equal(await p.locator('#napraat').isVisible(),true);assert.match(await p.locator('#napraat').textContent(),/Om samen na te praten/);await p.locator('#verder').click();assert.equal(await knoppen.nth(i).evaluate(e=>e===document.activeElement),true);
 }
 await knoppen.first().click();await p.clock.install();await p.clock.runFor(30000);assert.equal(await p.locator('#paginaatje').textContent(),'bladzijde 1 van 7');await p.clock.resume();await p.reload();await knoppen.first().waitFor();assert.equal(await p.locator('#leesblok').isVisible(),false);
}));
test('Rust en voorlezen DS: ontbrekende pas blijft achter de centrale toegangsdeur',{skip:f.skip,timeout:60000},async()=>{
 const ctx=await f.browser.newContext({serviceWorkers:'block'});try{const p=await ctx.newPage();for(const naam of ['rust','verhaaltje']){await p.goto(f.srv.base+routes[naam]);await p.locator('#rtf-toegang-slot').waitFor();assert.equal(await p.locator('#main').isVisible(),false);assert.equal(await p.locator('#ademStart,#keuzelijst').count(),0);const css=await bladen(p);assert.ok(css.includes('/ds/rtg-ds.css'));assert.ok(css.every(b=>/^\/(ds|fonts)\//.test(b)));assert.equal(await p.locator('#rtf-toegang-slot [data-rtf-wissel]').isVisible(),true);}}finally{await ctx.close();}
});
