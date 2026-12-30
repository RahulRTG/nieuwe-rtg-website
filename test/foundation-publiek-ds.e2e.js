/* Buurtingang: serverstad, contextuele Edge en openbare gegevens blijven dezelfde keten. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {inrichting}=require('./lib/foundation-route-browser');
const {context}=require('./lib/foundation-kind-browser');
const {letOpFouten}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop,beeld}=require('./lib/ds-toets');
const f=inrichting(test),route='/apps/foundation/os-publiek.html';
test('Buurt DS: Edge volgt gekozen stad; echte activiteiten, drie modi, heropenen en onbekende stad',{skip:f.skip,timeout:90000},async()=>{
 const ctx=await context(f.browser,f.ouder);await ctx.addInitScript(t=>localStorage.setItem('rtg_member_token',t),f.lidToken);
 try{
  const p=await ctx.newPage(),fouten=[];letOpFouten(p,fouten);const requests=[];p.on('request',r=>requests.push(r.url()));
  await p.goto(f.srv.base+route);await p.locator('[data-stad]').first().waitFor();
  await openActie(p,'Activiteiten bekijken');assert.match(await p.locator('#doenReden').innerText(),/Kies eerst/);
  assert.equal(await p.locator('[data-stad]').first().evaluate(e=>e===document.activeElement),true);
  await f.antwoord(p,'/api/rtfos/publiek/stad',()=>p.locator('[data-stad="'+f.stad.id+'"]').click());
  await p.locator('#blok-activiteiten').waitFor();assert.match(await p.locator('#blok-activiteiten').innerText(),/Buurtatelier/);
  await openActie(p,'Buurtprojecten bekijken');assert.equal(await p.locator('#blok-projecten').evaluate(e=>e===document.activeElement),true);
  await openActie(p,'Activiteiten bekijken');assert.equal(await p.locator('#blok-activiteiten').evaluate(e=>e===document.activeElement),true);
  await weergaven(p,'foundation-buurt-ingang');
  await openActie(p,'Activiteiten bekijken');assert.equal(await p.locator('#blok-activiteiten').evaluate(e=>e===document.activeElement),true);
  await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='32px');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
  await p.locator('#onthaalkop').scrollIntoViewIfNeeded();await beeld(p,'foundation-buurt-ingang-boven');
  const vanaf=requests.length;await p.goto(f.srv.base+route+'?stad=duinwijk');await p.locator('#blok-activiteiten').waitFor();assert.match(await p.locator('#uit').innerText(),/Buurtatelier/);
  assert.equal(requests.slice(vanaf).some(u=>u.includes('/api/experience/')),false);
  assert.doesNotMatch(await p.locator('#uit').innerText(),/Niet openbaar|HV-[A-Z0-9]/);
  await p.goto(f.srv.base+route+'?stad=niet-openbaar');await p.locator('#stadmelding').waitFor();assert.match(await p.locator('#stadmelding').innerText(),/niet openbaar/);
  assert.equal(await p.locator('#blok-activiteiten').count(),0);
  assert.deepEqual(fouten,[]);
 }finally{await ctx.close();}
});
