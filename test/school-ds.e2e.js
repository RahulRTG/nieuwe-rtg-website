/* /apps/rtgschool.html en /apps/lesmaker.html: echte leerketen en contextuele Edge. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {inrichting}=require('./lib/foundation-route-browser');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop}=require('./lib/ds-toets');
const {letOpFouten}=require('./helper');
const {post}=require('./lib/foundation-kind-browser');
const f=inrichting(test);
async function open(route){
 const ctx=await f.browser.newContext({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
 await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_cookieinfo_v1','1');},f.lidToken);
 const p=await ctx.newPage(),fouten=[];letOpFouten(p,fouten);await p.goto(f.srv.base+route);return {ctx,p,fouten};
}
test('School DS: Edge bereidt voor, inschrijving blijft expliciet en het leerpaspoort blijft na heropenen',{skip:f.skip,timeout:120000},async()=>{
 const {ctx,p,fouten}=await open('/apps/rtgschool.html');let writes=0;p.on('request',r=>{if(r.url().endsWith('/onderwijs/inschrijf'))writes++;});
 try{
  await p.waitForFunction(()=>document.querySelector('#ladderKies').options.length>2);
  await openActie(p,'Leerfase kiezen');assert.equal(await p.locator('#ladderKies').evaluate(e=>e===document.activeElement),true);assert.equal(writes,0);
  await p.locator('#ladderKies').selectOption('po-g1');await f.antwoord(p,'/api/onderwijs/inschrijf',()=>p.locator('#inschrijfKnop').click());
  await p.waitForFunction(()=>document.querySelector('#paspoort').textContent.includes('Groep 1'));
  await weergaven(p,'school-paspoort');await p.reload();await p.waitForFunction(()=>document.querySelector('#paspoort').textContent.includes('Groep 1'));assert.equal(writes,1);
  await openActie(p,'Leren en oefenen');await openActie(p,'Leerlijn kiezen');assert.equal(await p.locator('#leerKies').evaluate(e=>e===document.activeElement),true);
  await p.locator('#leerKies').selectOption('po-g3');await p.locator('[data-les]').first().waitFor();await f.antwoord(p,'/api/leerstof/les',()=>p.locator('[data-les]').first().click());await p.locator('#lesTekst').waitFor();assert.ok((await p.locator('#lesTekst').innerText()).length>20);
  await openActie(p,'Bijles');await openActie(p,'Bijlesvraag voorbereiden');assert.equal(await p.locator('#bijlesIn').evaluate(e=>e===document.activeElement),true);
  await p.locator('#bijlesIn').fill('Leg breuken uit');await f.antwoord(p,'/api/bijles/vraag',()=>p.locator('#bijlesStuur').click());await p.locator('[data-ai-modus=handmatig]').waitFor();
  await weergaven(p,'school-bijles');await tekst(p);assert.deepEqual(fouten,[]);
 }finally{await ctx.close();}
});
test('Lesmaker DS: echte klas, vraag en afsluiting; Edge voert geen lesmutatie uit',{skip:f.skip,timeout:120000},async()=>{
 const {ctx,p,fouten}=await open('/apps/lesmaker.html');let writes=0;p.on('request',r=>{if(/\/les\/(maak|volgende|sluit)$/.test(r.url()))writes++;});
 try{
  await openActie(p,'Les voorbereiden');assert.equal(await p.locator('#mOnderwerp').evaluate(e=>e===document.activeElement),true);assert.equal(writes,0);
  await weergaven(p,'lesmaker-voorbereiden');await p.locator('#mOnderwerp').fill('De tafels van 7');
  const d=await f.antwoord(p,'/api/les/maak',()=>p.locator('#mGo').click());await p.locator('#lCode').waitFor();assert.equal(await p.locator('#lCode').innerText(),d.code);
  await openActie(p,'Klasvoortgang bekijken');assert.equal(await p.locator('#lStand').evaluate(e=>e===document.activeElement),true);assert.equal(writes,1);
  await post(f.srv.base,'/api/les/mee',{code:d.code,naam:'Leerling proef'});
  await p.waitForFunction(()=>document.querySelector('#lAantal').textContent==='1');
  await f.antwoord(p,'/api/les/volgende',()=>p.locator('#lVolgende').click());await p.locator('#lVraag').waitFor();
  await weergaven(p,'lesmaker-vraag');await tekst(p);
  await p.route('**/api/les/sluit',r=>r.abort('connectionfailed'));await p.locator('#lSluit').click();await p.waitForFunction(()=>document.querySelector('#lesStatus').textContent.includes('Afsluiten niet bevestigd'));
  assert.notEqual(await p.locator('#lVolgende').innerText(),'De les is klaar');await p.unroute('**/api/les/sluit');
  await f.antwoord(p,'/api/les/sluit',()=>p.locator('#lSluit').click());await p.waitForFunction(()=>document.querySelector('#lVolgende').disabled);assert.equal(await p.locator('#lVolgende').innerText(),'De les is klaar');assert.deepEqual(fouten,[]);
 }finally{await ctx.close();}
});

async function tekst(p){await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='32px');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');}
