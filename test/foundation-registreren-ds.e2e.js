/* Registratie: echte intake, status na heropenen, Edge zonder indiening en zichtbare storingen. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {inrichting}=require('./lib/foundation-route-browser');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop,beeld}=require('./lib/ds-toets');
const f=inrichting(test);
const route='/apps/foundation/registreren.html';
async function open(){
 const ctx=await f.browser.newContext({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
 const p=await ctx.newPage();await p.goto(f.srv.base+route);return {ctx,p};
}
test('Registreren DS: school, vrijwilliger en partner bewaren echte aanvragen; Edge bereidt alleen voor',{skip:f.skip,timeout:120000},async()=>{
 const {ctx,p}=await open();let writes=0;p.on('request',r=>{if(r.url().endsWith('/registratie/aanvragen'))writes++;});
 try{
  await openActie(p,'Registratiesoort kiezen');assert.equal(await p.locator('#gezinKeuze').evaluate(e=>e===document.activeElement),true);
  for(const [type,naam] of [['school','School Duin'],['vrijwilliger','Vrijwilliger Duin'],['partnerstichting','Stichting Duin']]){
   await p.locator('[data-type="'+type+'"]').click();
   assert.equal(await p.locator('#form [name=naam]').evaluate(e=>e===document.activeElement),true);
   assert.equal(await p.locator('#gezinPaneel').isVisible(),false);
   const form=p.locator('#form');
   await form.locator('[name=naam]').fill(naam);await form.locator('[name=plaats]').fill('Duinwijk');
   await form.locator('[name=contactNaam]').fill('Contact Duin');await form.locator('[name=email]').fill(type+'@registratie.example');
   if(type==='school')await form.locator('[name=brin]').fill('12AB');
   if(type==='partnerstichting'){await form.locator('[name=registratieNummer]').fill('12345678');await form.locator('[name=doel]').fill('Samen leren in de buurt.');}
   for(const name of ['bevoegd','waarheidsgetrouw','privacyAkkoord'])await form.locator('[name='+name+']').check();
   if(type==='school'){
    await weergaven(p,'foundation-registreren');
    await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='32px');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
    await p.locator('#formTitel').scrollIntoViewIfNeeded();await beeld(p,'foundation-registreren-formulier');
    assert.equal(writes,0);
   }
   await f.antwoord(p,'/api/foundation/registratie/aanvragen',()=>form.getByRole('button',{name:'Registratie indienen',exact:true}).click());
   await p.waitForFunction(()=>document.querySelector('#formulierPaneel').hidden&&document.activeElement.id==='voortgangKop');
   assert.match(await p.locator('#status').innerText(),new RegExp(naam));assert.equal(await p.locator('#fout').innerText(),'');
  }
  assert.equal(writes,3);await p.reload();await p.locator('#status .statusrij').nth(2).waitFor();
  assert.equal(await p.locator('#status .pill.wacht').count(),3);assert.equal(await p.locator('#status .geheim').count(),0);
  await openActie(p,'Registratie volgen');assert.equal(await p.locator('#voortgangKop').evaluate(e=>e===document.activeElement),true);assert.equal(writes,3);
  await p.locator('#main h1').scrollIntoViewIfNeeded();await beeld(p,'foundation-registreren-keuzes');
  await p.locator('#gezinKeuze').click();await p.locator('#gezinAnnuleer').click();assert.equal(await p.locator('#gezinKeuze').getAttribute('aria-expanded'),'false');
  await p.locator('[data-type=school]').click();await p.locator('#annuleer').click();assert.equal(await p.locator('[data-type=school]').evaluate(e=>e===document.activeElement),true);
 }finally{await ctx.close();}
});
test('Registreren: echte status blijft bewaard bij netwerkuitval; onbereikbare catalogus meldt zichtbaar',{skip:f.skip,timeout:60000},async()=>{
 const {ctx,p}=await open();
 try{
  const r=await fetch(f.srv.base+'/api/foundation/registratie/aanvragen',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:'school',naam:'Statusschool',plaats:'Duinwijk',contactNaam:'Contact',email:'status@registratie.example',brin:'34CD',bevoegd:true,waarheidsgetrouw:true,privacyAkkoord:true})});assert.equal(r.status,200);const d=await r.json();
  await p.evaluate(d=>localStorage.setItem('rtf_registraties',JSON.stringify([{id:d.id,token:d.statusToken,naam:'Statusschool'}])),d);
  await p.route('**/api/foundation/registratie/status',r=>r.abort('connectionfailed'));
  await p.route('**/api/foundation/registratie/catalogus',r=>r.abort('connectionfailed'));
  await p.reload();await p.locator('#balieFout:not(:empty)').waitFor();assert.equal(await p.locator('#balieFout').isVisible(),true);
  await p.waitForFunction(()=>document.querySelector('#status').textContent.includes('dien niet opnieuw in'));
  assert.doesNotMatch(await p.locator('#status').innerText(),/niet meer geldig/);
  await p.unroute('**/api/foundation/registratie/status');await p.unroute('**/api/foundation/registratie/catalogus');await p.reload();
  await p.locator('#status .pill.wacht').waitFor();assert.match(await p.locator('#status').innerText(),/Statusschool/);
 }finally{await ctx.close();}
});
