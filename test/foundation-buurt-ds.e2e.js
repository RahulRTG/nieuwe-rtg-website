/* Echte ledenroutes en opslag; Edge bereidt voor, de gebruiker plaatst zelf. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {inrichting}=require('./lib/foundation-route-browser');
const {context}=require('./lib/foundation-kind-browser');
const {letOpFouten}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {alleenDs,geenOverloop,beeld}=require('./lib/ds-toets');
const f=inrichting(test);
const routes={buurtruil:'/apps/foundation/buurtruil.html',kwesties:'/apps/foundation/kwesties.html'};
async function bezoek(naam,werk,ingelogd=true){
 const ctx=await context(f.browser,f.ouder);
 if(ingelogd)await ctx.addInitScript(t=>localStorage.setItem('rtg_member_token',t),f.lidToken);
 try{const p=await ctx.newPage(),fouten=[];letOpFouten(p,fouten);await p.goto(f.srv.base+routes[naam]);await p.locator('.ds-edge__balk').waitFor({state:'attached'});await alleenDs(p);await werk(p);assert.deepEqual(fouten,[]);}finally{await ctx.close();}
}
async function maten(p,naam){await weergaven(p,'foundation-'+naam);await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='32px');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');}
test('Buurtruil DS: Edge, echte opslag, filters, heropenen en intrekken',{skip:f.skip,timeout:90000},()=>bezoek('buurtruil',async p=>{
 await p.locator('[data-stad]').filter({hasText:'Duinwijk'}).click();await p.locator('#lijst .leeg').waitFor();await maten(p,'buurtruil');
 await openActie(p,'Een aanbod voorbereiden');assert.equal(await p.locator('#nTitel').evaluate(e=>e===document.activeElement),true);
 await p.locator('#nTitel').fill('Leeslamp voor de buurt');await p.locator('#nWat').fill('Werkende bureaulamp');
 const d=await f.antwoord(p,'/api/rtfos/ruil/plaats',()=>p.locator('#plaats').click());assert.ok(d);
 await p.locator('#lijst .aanbod').filter({hasText:'Leeslamp voor de buurt'}).waitFor();assert.match(await p.locator('#melding').textContent(),/Staat erbij/);
 await openActie(p,'Mijn aanbiedingen bekijken');await p.locator('[data-intrek]').waitFor();await beeld(p,'foundation-buurtruil-aanbod');
 await p.reload();await p.locator('[data-stad]').filter({hasText:'Duinwijk'}).click();await p.locator('[data-intrek]').waitFor();
 await f.antwoord(p,'/api/rtfos/ruil/sluit',()=>p.locator('[data-intrek]').click());await p.locator('#lijst .leeg').waitFor();assert.match(await p.locator('#melding').textContent(),/Ingetrokken/);
}));
test('Buurtruil DS: late filterresultaten overschrijven huidige keuze niet',{skip:f.skip,timeout:60000},()=>bezoek('buurtruil',async p=>{
 await p.locator('[data-stad]').filter({hasText:'Duinwijk'}).click();await p.locator('#lijst .leeg').waitFor();
 let los;const wacht=new Promise(r=>los=r);let aangekomen;const gestart=new Promise(r=>aangekomen=r);
 await p.route('**/api/rtfos/ruil/lijst',async route=>{if(route.request().postDataJSON().soort==='geef'){aangekomen();await wacht;await route.fulfill({json:{ruil:[{id:'oud',titel:'Verouderd resultaat',soort:'geef',van:'proef',interesse:0}]}});}else await route.continue();});
 await p.locator('[data-tab="geef"]').click();await gestart;await p.locator('[data-tab="zoek"]').click();await p.locator('#lijst .leeg').waitFor();los();await p.waitForResponse(r=>r.url().endsWith('/api/rtfos/ruil/lijst')&&r.request().postDataJSON().soort==='geef');await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));assert.doesNotMatch(await p.locator('#lijst').textContent(),/Verouderd/);
}));
test('Wat speelt er DS: voorbereiding, eigen kwestie, samen-doen-toestemming en teruglezen',{skip:f.skip,timeout:90000},()=>bezoek('kwesties',async p=>{
 await p.locator('#lijst .leeg').waitFor();await maten(p,'kwesties');await openActie(p,'Een kwestie voorbereiden');assert.equal(await p.locator('#kOnderwerp').evaluate(e=>e===document.activeElement),true);
 await p.locator('#kOnderwerp').fill('Een leesbank bij de bibliotheek in onze wijk');await p.locator('#kGebied').fill('Duinwijk');
 const d=await f.antwoord(p,'/api/member/democratie/kwestie/inbreng',()=>p.locator('#inbreng').click());assert.ok(d.kwestie.id);
 const k=p.locator('details[data-id="'+d.kwestie.id+'"]');await k.locator('summary').click();await k.locator('[data-samen]').click();await p.locator('#samenStart').waitFor();assert.equal(await p.locator('#samenZichtbaar').isChecked(),false);
 await p.locator('#samenWat').fill('Samen een leesbank voorbereiden');await p.locator('#samenBegin').click();await p.waitForFunction(()=>document.querySelector('#samenMelding').textContent.length>0);assert.match(await p.locator('#samenMelding').textContent(),/toestemming|aanvinken|vink|zichtbaar/i);
 await p.locator('#samenZichtbaar').check();await f.antwoord(p,'/api/member/democratie/actie/start',()=>p.locator('#samenBegin').click());await p.locator('[data-actie]').filter({hasText:'Samen een leesbank voorbereiden'}).waitFor();assert.equal(await p.locator('#samenStart').isVisible(),false);
 await p.reload();await p.locator('details[data-id="'+d.kwestie.id+'"] summary').click();await beeld(p,'foundation-kwestie-ontvangen');
 await f.antwoord(p,'/api/member/democratie/kwestie/intrek',()=>p.locator('[data-intrek="'+d.kwestie.id+'"]').click());await p.waitForFunction(()=>document.querySelector('#melding').textContent.includes('Ingetrokken'));await openActie(p,'Mijn kwesties bijwerken');
}));
test('Buurtschermen DS: geen ledenaccount toont inlog; opslagfout bewaart invoer zonder succes',{skip:f.skip,timeout:90000},async()=>{
 for(const naam of Object.keys(routes))await bezoek(naam,async p=>{await p.locator('#poort').waitFor();assert.equal(await p.locator('#app').isVisible(),false);},false);
 for(const naam of Object.keys(routes))await bezoek(naam,async p=>{
  const ruil=naam==='buurtruil';if(ruil){await p.locator('[data-stad]').filter({hasText:'Duinwijk'}).click();await p.locator('#lijst').waitFor();}
  const veld=ruil?'#nTitel':'#kOnderwerp',knop=ruil?'#plaats':'#inbreng',pad=ruil?'**/api/rtfos/ruil/plaats':'**/api/member/democratie/kwestie/inbreng';
  await p.locator(veld).fill('Invoer blijft bij een mislukte opslag');await p.route(pad,r=>r.fulfill({status:503,json:{error:'Tijdelijk niet beschikbaar'}}));await p.locator(knop).click();await p.waitForFunction(()=>document.querySelector('#melding').textContent.includes('Opslag niet bevestigd'));assert.equal(await p.locator(veld).inputValue(),'Invoer blijft bij een mislukte opslag');assert.equal(await p.locator(knop).isDisabled(),false);
 });
});
test('Buurtschermen DS: verloren antwoord herlezen zonder automatische tweede uitvoering',{skip:f.skip,timeout:90000},async()=>{
 for(const naam of Object.keys(routes))await bezoek(naam,async p=>{
  const ruil=naam==='buurtruil';if(ruil)await p.locator('[data-stad]').filter({hasText:'Duinwijk'}).click();
  const veld=ruil?'#nTitel':'#kOnderwerp',knop=ruil?'#plaats':'#inbreng',pad=ruil?'**/api/rtfos/ruil/plaats':'**/api/member/democratie/kwestie/inbreng';
  let aantal=0,los;const wacht=new Promise(r=>los=r);let aangekomen;const gestart=new Promise(r=>aangekomen=r);
  await p.route(pad,async route=>{aantal++;aangekomen();await wacht;const r=await route.fetch();assert.equal(r.status(),200);await route.abort('failed');});
  await p.locator(veld).fill('Een opgeslagen bijdrage met verloren antwoord');await p.locator(knop).click();await gestart;assert.equal(await p.locator(knop).isDisabled(),true);
  await p.locator(knop).evaluate(e=>e.dispatchEvent(new Event('click')));assert.equal(aantal,1);
  await p.locator(veld).fill('Nieuwe tekst tijdens het bewaren');los();await p.waitForFunction(()=>document.querySelector('#melding').textContent.includes('Opslag niet bevestigd'));assert.equal(await p.locator(veld).inputValue(),'Nieuwe tekst tijdens het bewaren');assert.equal(aantal,1);
  await p.reload();if(ruil)await p.locator('[data-stad]').filter({hasText:'Duinwijk'}).click();await p.locator('#lijst').getByText('Een opgeslagen bijdrage met verloren antwoord',{exact:true}).waitFor();assert.equal(aantal,1);
 });
});
