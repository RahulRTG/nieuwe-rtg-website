/* Eigen account plus persoonscode; echte domeinopslag, geen fictieve successen. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {inrichting}=require('./lib/foundation-route-browser');
const {context,post}=require('./lib/foundation-kind-browser');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {alleenDs,geenOverloop,beeld}=require('./lib/ds-toets');
const {kantoorAlsPersoon,letOpFouten}=require('./helper');
const {registreerGratis}=require('../scripts/lib/gratisaccount');
const f=inrichting(test),routes={donateur:'/apps/foundation/os-donateur.html',deelnemer:'/apps/foundation/os-deelnemer.html',vrijwilliger:'/apps/foundation/os-vrijwilliger.html'};
let data;
async function decor(){
 if(data)return;
 const kantoor=await kantoorAlsPersoon(f.srv.base),doe=(p,b)=>post(f.srv.base,'/api/rtfos/'+p,b,kantoor),stad=f.stad.id;
 for(const vlag of ['individual_cases','donations'])await doe('stad/module',{id:stad,vlag,aan:true});
 const v=(await doe('vrijwilliger/maak',{stad,naam:'Vrijwilliger proef',contact:'PRIVE-CONTACT'})).vrijwilliger;
 await doe('vrijwilliger/zet',{id:v.id,status:'actief',gedragscode:true,vogGeldigTot:'2028-01-01'});
 await doe('vrijwilliger/evaluatie',{id:v.id,tekst:'INTERNE-EVALUATIE'});
 const c=(await doe('casus/maak',{stad,soort:'voedsel',urgentie:'hoog',vraag:'Hulp bij boodschappen',contact:'PRIVE-HULPVRAGER'})).casus;
 await doe('casus/stap',{id:c.id,soort:'contact',tekst:'Een eerste gesprek gevoerd'});
 await doe('casus/stap',{id:c.id,soort:'notitie',tekst:'INTERNE-NOTITIE'});
 await doe('casus/status',{id:c.id,status:'intake'});
 await doe('casus/status',{id:c.id,status:'toestemming',toestemming:'Contact met de voedselbank'});
 const gift=(await doe('bron/maak',{stad,soort:'donatie',gever:'Gever proef',bedrag:125})).bron;
 await doe('bron/maak',{stad,soort:'donatie',gever:'ANDERE-GEVER',bedrag:730});
 data={vrijwilliger:(await doe('vrijwilliger/code',{id:v.id})).code,deelnemer:(await doe('casus/code',{id:c.id})).code,donateur:(await doe('donateur/code',{bronId:gift.id})).code};
}
async function bezoek(n,werk,token=true){
 await decor();const ctx=await context(f.browser,f.ouder);
 if(token)await ctx.addInitScript(t=>localStorage.setItem('rtg_member_token',t),typeof token==='string'?token:f.lidToken);
 try{const p=await ctx.newPage(),fouten=[];letOpFouten(p,fouten);await p.goto(f.srv.base+routes[n]);await p.locator('.ds-edge__balk').waitFor({state:'attached'});await alleenDs(p);await werk(p);assert.deepEqual(fouten,[]);}finally{await ctx.close();}
}
async function open(p,n){await p.locator('#code').fill(data[n]);const r=await f.antwoord(p,'/api/rtfos/portaal/'+n,()=>p.locator('#open').click());await p.locator('#uit .kaart').first().waitFor();assert.doesNotMatch(JSON.stringify(r),/PRIVE-|INTERNE-|ANDERE-GEVER/);return r;}
async function maten(p,n){await weergaven(p,'foundation-'+n);await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='32px');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');}
async function heropen(p,n){
 assert.equal(await p.evaluate(code=>[...Object.values(localStorage),...Object.values(sessionStorage)].some(x=>x.includes(code)),data[n]),false,'persoonscode niet opgeslagen');
 await p.reload();assert.equal(await p.locator('#code').inputValue(),'');assert.equal(await p.locator('#uit').textContent(),'');await open(p,n);
}
test('Mijn giften DS: eigen giften, Edge, bewijs en drie weergaven',{skip:f.skip,timeout:90000},()=>bezoek('donateur',async p=>{
 await open(p,'donateur');await maten(p,'donateur');await openActie(p,'Giften bekijken');assert.equal(await p.locator('#giften').evaluate(e=>e===document.activeElement),true);
 const b=await f.antwoord(p,'/api/rtfos/portaal/donateur/bewijs',()=>p.locator('[data-bewijs]').click());await p.waitForFunction(()=>document.activeElement?.classList.contains('kaart'));
 assert.match(await p.locator('#uit .kaart').last().textContent(),/EUR 125/);assert.ok((await p.locator('#uit .kaart').last().textContent()).includes(b.bewijs.toelichting));await beeld(p,'foundation-donateur-bewijs');await heropen(p,'donateur');
}));
test('Mijn hulpvraag DS: Edge bekijkt toestemming zonder intrekking, feiten blijven na intrekken',{skip:f.skip,timeout:90000},()=>bezoek('deelnemer',async p=>{
 await open(p,'deelnemer');await maten(p,'deelnemer');let intrekkingen=0;p.on('request',r=>{if(r.url().endsWith('/deelnemer/intrekken'))intrekkingen++;});
 await openActie(p,'Toestemming bekijken');assert.equal(await p.locator('#toestemming').evaluate(e=>e===document.activeElement),true);assert.equal(intrekkingen,0);
 await p.locator('#reden').fill('Mijn situatie is veranderd');await f.antwoord(p,'/api/rtfos/portaal/deelnemer/intrekken',()=>p.locator('#intrek').click());await p.waitForFunction(()=>!document.querySelector('#intrek'));
 assert.match(await p.locator('#uit').textContent(),/toestemming ingetrokken/);assert.match(await p.locator('#uit').textContent(),/Een eerste gesprek gevoerd/);assert.equal(intrekkingen,1);await beeld(p,'foundation-deelnemer-ingetrokken');await heropen(p,'deelnemer');assert.match(await p.locator('#uit').textContent(),/toestemming ingetrokken/);
}));
test('Mijn vrijwilligerswerk DS: voorbereiding, beschikbaarheid en urenmelding zijn geen bevestigde uren',{skip:f.skip,timeout:90000},()=>bezoek('vrijwilliger',async p=>{
 await open(p,'vrijwilliger');await maten(p,'vrijwilliger');await openActie(p,'Beschikbaarheid bekijken');assert.equal(await p.locator('#dagen button').first().evaluate(e=>e===document.activeElement),true);
 await p.locator('[data-dag="di-a"]').click();assert.equal(await p.locator('[data-dag="di-a"]').getAttribute('aria-pressed'),'true');await f.antwoord(p,'/api/rtfos/portaal/vrijwilliger/zet',()=>p.locator('#vBewaar').click());await p.locator('.melder.goed').waitFor();
 await openActie(p,'Uren voorbereiden');assert.equal(await p.locator('#uUren').evaluate(e=>e===document.activeElement),true);await p.locator('#uUren').fill('2');await p.locator('#uDatum').fill('2026-10-30');await p.locator('#uKm').fill('3');await f.antwoord(p,'/api/rtfos/portaal/vrijwilliger/uren',()=>p.locator('#uMeld').click());
 await p.waitForFunction(()=>document.querySelector('#meldingIn').textContent.includes('coördinator'));assert.equal(await p.locator('.stat b').first().textContent(),'0');await heropen(p,'vrijwilliger');assert.equal(await p.locator('[data-dag="di-a"]').getAttribute('aria-pressed'),'true');assert.equal(await p.locator('.stat b').first().textContent(),'0');
}));
test('Persoonsportalen DS: accountdeur en noodroute blijven bereikbaar zonder dossier',{skip:f.skip,timeout:60000},async()=>{
 for(const n of Object.keys(routes))await bezoek(n,async p=>{await p.locator('#code').fill(data[n]);await p.locator('#open').click();await p.locator('.ds-accountdeur').waitFor();assert.equal(await p.locator('#uit').textContent(),'');assert.equal(await p.locator('#open').isDisabled(),true);if(n==='deelnemer')assert.equal(await p.locator('a[href="onveilig.html"]').isVisible(),true);await geenOverloop(p);},false);
});
test('Persoonsportalen DS: ander account en onbereikbare server openen geen oude gegevens',{skip:f.skip,timeout:60000},async()=>{
 const ander=await registreerGratis(f.srv.base);
 for(const n of Object.keys(routes))await bezoek(n,async p=>{await p.locator('#code').fill(data[n]);const wacht=p.waitForResponse(r=>r.url().endsWith('/portaal/'+n));await p.locator('#open').click();assert.equal((await wacht).status(),404);await p.locator('.melder.fout').waitFor();assert.equal(await p.locator('#uit').textContent(),'');},ander.token);
 await bezoek('donateur',async p=>{await p.route('**/api/rtfos/portaal/donateur',r=>r.fulfill({status:503,json:{error:'Tijdelijk onbereikbaar'}}));await p.locator('#code').fill(data.donateur);await p.locator('#open').click();await p.locator('.melder.fout').waitFor();assert.equal(await p.locator('#uit').textContent(),'');assert.equal(await p.locator('#open').isEnabled(),true);});
});
