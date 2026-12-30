/* Raadcode plus eigen account; kantoor op naam. Geen browsermock voor besluiten. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {inrichting}=require('./lib/foundation-route-browser');
const {context,post}=require('./lib/foundation-kind-browser');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {alleenDs,geenOverloop,beeld}=require('./lib/ds-toets');
const {kantoorAlsPersoon,letOpFouten}=require('./helper');
const f=inrichting(test),routes={partner:'/apps/foundation/partner.html',kwestiekantoor:'/apps/foundation/kwestiekantoor.html'};
let kantoor,code,project,kwestie;
async function voorbereiding(){
 if(kantoor)return;
 kantoor=await kantoorAlsPersoon(f.srv.base);
 const doe=(p,b)=>post(f.srv.base,p,b,kantoor);
 code=(await doe('/api/rtfkantoor/stadsraad/partner-maak',{stad:'Duinwijk',naam:'Stichting Buurtproef',soort:'foundation'})).partner.code;
 project=(await doe('/api/lab/project/maak',{titel:'Herbruikbaar buurtmateriaal',veld:'water',voorWie:'samen',doel:'Lokaal materiaal onderzoeken.'})).project.id;
 await doe('/api/lab/project/bevinding',{id:project,titel:'Eerste proef afgerond',tekst:'Dit is fictieve testinhoud.'});
 kwestie=(await post(f.srv.base,'/api/member/democratie/kwestie/inbreng',{onderwerp:'Een leesbank bij de bibliotheek',gebied:'Duinwijk'},f.lidToken)).kwestie.id;
}
async function bezoek(naam,werk,opslag={}){
 await voorbereiding();
 if(typeof opslag==='function')opslag=opslag();
 const ctx=await context(f.browser,f.ouder);
 await ctx.addInitScript(z=>{for(const [k,v]of Object.entries(z))localStorage.setItem(k,v);},opslag);
 try{const p=await ctx.newPage(),fouten=[];letOpFouten(p,fouten);await p.goto(f.srv.base+routes[naam]);await p.locator('.ds-edge__balk').waitFor({state:'attached'});await alleenDs(p);await werk(p);assert.deepEqual(fouten,[]);}finally{await ctx.close();}
}
async function maten(p,naam){await weergaven(p,'foundation-'+naam);await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='32px');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');}
test('Stadsraad DS: Edge voorbereiden, annuleren, voorstel, wederzijdse stem en teruglezen',{skip:f.skip,timeout:90000},()=>bezoek('partner',async p=>{
 await p.locator('#code').fill(code);await f.antwoord(p,'/api/rtf/partner/raad',()=>p.locator('#open').click());await p.locator('[data-voorstel]').waitFor();await maten(p,'stadsraad');
 let ingestuurd=0;p.on('request',r=>{if(r.url().endsWith('/api/rtf/partner/besluit-start'))ingestuurd++;});
 await openActie(p,'Voorstel voorbereiden: Herbruikbaar buurtmateriaal');assert.equal(await p.locator('#voorstelTekst').evaluate(e=>e===document.activeElement),true);await p.keyboard.press('Escape');assert.equal(ingestuurd,0);
 await openActie(p,'Voorstel voorbereiden: Herbruikbaar buurtmateriaal');await p.locator('#voorstelTekst').fill('De onderzoeksuitkomst delen met de buurt.');await beeld(p,'foundation-stadsraad-voorstel');
 const d=await f.antwoord(p,'/api/rtf/partner/besluit-start',()=>p.locator('#voorstelVerstuur').click());assert.ok(d.besluit.id);await p.locator('[data-stem]').first().waitFor();
 await f.antwoord(p,'/api/rtf/partner/stem',()=>p.locator('[data-stem][data-voor="1"]').click());await p.waitForFunction(()=>document.querySelector('#raad').textContent.includes('✓'));
 const geweigerd=p.waitForResponse(r=>r.url().endsWith('/api/rtf/partner/besluit-sluit'));await p.locator('[data-sluit]').click();assert.equal((await geweigerd).status(),409);await p.locator('#fout').waitFor();
 await post(f.srv.base,'/api/rtfkantoor/stadsraad/stem',{besluitId:d.besluit.id,voor:true},kantoor);
 await f.antwoord(p,'/api/rtf/partner/besluit-sluit',()=>p.locator('[data-sluit]').click());await p.waitForFunction(()=>document.querySelector('#raad').textContent.includes('aangenomen'));
 await p.reload();await p.locator('#raad').waitFor();assert.match(await p.locator('#raad').textContent(),/aangenomen/);assert.equal(await p.evaluate(()=>RTGUitvoer.beschikbaar()),true);await beeld(p,'foundation-stadsraad-besluit');
 await p.locator('#weg').click();await p.locator('#poort').waitFor();assert.equal(await p.evaluate(()=>localStorage.getItem('rtf_raadcode')),null);
},()=>({rtg_member_token:f.lidToken})));
test('Stadsraad DS: ophalen mislukt na toegang, geen oude besluiten of export',{skip:f.skip,timeout:60000},()=>bezoek('partner',async p=>{
 await p.locator('#raad').waitFor();assert.equal(await p.evaluate(()=>RTGUitvoer.beschikbaar()),true);
 await p.route('**/api/rtf/partner/raad',r=>r.fulfill({status:503,json:{error:'Tijdelijk niet bereikbaar'}}));await openActie(p,'Raadstafel bijwerken');await p.locator('#fout').waitFor();assert.match(await p.locator('#fout').textContent(),/niet opgehaald/);assert.equal(await p.locator('#poort').isVisible(),true);assert.equal(await p.locator('#raad').isVisible(),false);assert.equal(await p.evaluate(()=>RTGUitvoer.beschikbaar()),false);assert.equal(await p.locator('#raad [data-stem]').count(),0);
},()=>({rtg_member_token:f.lidToken,rtf_raadcode:code})));
test('Kwestiekantoor DS: Edge, voorbereiding en status uit de domeinserver',{skip:f.skip,timeout:90000},()=>bezoek('kwestiekantoor',async p=>{
 await p.locator('[data-behandel]').first().waitFor();await maten(p,'kwestiekantoor');await openActie(p,'Registratie voorbereiden');assert.equal(await p.locator('#pAanduiding').evaluate(e=>e===document.activeElement),true);
 await openActie(p,'Kwesties bijwerken');await p.locator('[data-behandel]').first().waitFor();
 await f.antwoord(p,'/api/office/democratie/kwestie/behandel',()=>p.locator('[data-behandel="'+kwestie+'"][data-naar="in-behandeling"]').click());await p.waitForFunction(()=>document.querySelector('#lijst .stand').textContent==='In behandeling');
 await p.reload();await p.locator('[data-behandel]').first().waitFor();assert.match(await p.locator('#lijst').textContent(),/In behandeling/);await beeld(p,'foundation-kwestiekantoor-behandeling');
},()=>({rtg_office_token:kantoor})));
test('Bestuur DS: ontbrekende bevoegdheid blijft gesloten',{skip:f.skip,timeout:60000},async()=>{
 await bezoek('partner',async p=>{
  let raadvragen=0;p.on('request',r=>{if(r.url().endsWith('/api/rtf/partner/raad'))raadvragen++;});
  await p.locator('#code').fill(code);await p.locator('#open').click();
  await p.locator('#accountDeur .ds-accountdeur').waitFor();
  assert.match(await p.locator('#accountDeur').textContent(),/RTG-account/);
  assert.equal(raadvragen,0,'de accountdeur verstuurt zonder account geen raadaanvraag');
  assert.equal(await p.locator('#raad').isVisible(),false);
  const r=await p.request.post(f.srv.base+'/api/rtf/partner/raad',{data:{code}});
  assert.equal(r.status(),401,'ook rechtstreeks weigert de server alleen een raadcode');
 });
 await bezoek('kwestiekantoor',async p=>{await p.locator('#poort').waitFor();assert.equal(await p.locator('#app').isVisible(),false);assert.equal(await p.locator('#registratieVoorbereiden').isVisible(),false);});
});
test('Stadsraad DS: verloren opslagantwoord na sluiten venster, geen automatische herhaling',{skip:f.skip,timeout:60000},()=>bezoek('partner',async p=>{
 await p.locator('#raad').waitFor();await openActie(p,'Voorstel voorbereiden: Herbruikbaar buurtmateriaal');await p.locator('#voorstelTekst').fill('Voorstel met een verloren antwoord.');
 let los;const wacht=new Promise(r=>los=r);let aangekomen;const gestart=new Promise(r=>aangekomen=r);let aantal=0;
 await p.route('**/api/rtf/partner/besluit-start',async r=>{aantal++;aangekomen();await wacht;const antwoord=await r.fetch();assert.equal(antwoord.status(),200);await r.abort('failed');});
 await p.locator('#voorstelVerstuur').click();await gestart;assert.equal(await p.locator('#voorstelVerstuur').isDisabled(),true);await p.locator('#voorstelForm').evaluate(e=>e.dispatchEvent(new Event('submit',{cancelable:true})));await p.keyboard.press('Escape');los();
 await p.waitForFunction(()=>document.querySelector('#status').textContent.includes('Opslag niet bevestigd'));assert.equal(aantal,1);assert.equal(await p.locator('#voorstelDialoog').isVisible(),false);
 await p.reload();await p.locator('#raad').waitFor();assert.match(await p.locator('#raad').textContent(),/Voorstel met een verloren antwoord/);assert.equal(aantal,1);
},()=>({rtg_member_token:f.lidToken,rtf_raadcode:code})));
