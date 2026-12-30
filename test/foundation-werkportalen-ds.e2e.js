/* Organisatieprojecties en toegewezen veldwerk, met echte accounts en domeinopslag. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {inrichting}=require('./lib/foundation-route-browser');
const {context,post}=require('./lib/foundation-kind-browser');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {alleenDs,geenOverloop,beeld}=require('./lib/ds-toets');
const {kantoorAlsPersoon,kantoorKoppelBody,letOpFouten}=require('./helper');
const f=inrichting(test),routes={portaal:'/apps/foundation/os-portaal.html',veld:'/apps/foundation/os-veld.html'};
let data;
async function decor(){
 if(data)return;
 const base=f.srv.base,kantoor=await kantoorAlsPersoon(base),doe=(p,b)=>post(base,'/api/rtfos/'+p,b,kantoor),stad=f.stad.id;
 for(const vlag of ['individual_cases','municipal_reporting','business_sponsorships'])await doe('stad/module',{id:stad,vlag,aan:true});
 const g=(await doe('gemeente/maak',{stad,naam:'Gemeente Duinwijk'})).gemeente;
 const o=(await doe('ondernemer/maak',{stad,naam:'Buurtkeuken',branche:'horeca'})).ondernemer;
 await doe('ondernemer/aanbod',{id:o.id,soort:'maaltijden',wat:'Maaltijden voor het buurtatelier',aantal:12,ritme:'wekelijks',waarde:60});
 const p=(await doe('partner/maak',{stad,naam:'Stichting Samen',kvk:'87654321',rsin:'123456789',doel:'Samen in de buurt',werkgebied:'Duinwijk'})).partner;
 await doe('partner/zet',{id:p.id,van:'2026-01-01',tot:'2028-12-31',afspraken:{geld:'rtf',vrijwilligers:'partner',persoonsgegevens:'partner',aansprakelijk:'partner',rapportage:'samen'}});
 for(const status of ['in_toetsing','goedgekeurd'])await doe('partner/status',{id:p.id,status});
 await doe('partner/document',{id:p.id,soort:'overeenkomst',naam:'Samenwerking 2026-2028'});await doe('partner/status',{id:p.id,status:'actief'});
 await post(base,'/api/account/koppel',await kantoorKoppelBody(base,f.lidToken),f.lidToken);
 const worker=(await post(base,'/api/account/start',{rol:'kantoor'},f.lidToken)).token;
 const key=(await post(base,'/api/rtfos/ik',{},worker)).key;
 await doe('zetel',{stad,key,naam:'Medewerker proef',rol:'medewerker'});
 const c=(await doe('casus/maak',{stad,soort:'voedsel',urgentie:'hoog',wijk:'Duin',vraag:'Boodschappen bespreken',contact:'PRIVE-ADRES 12'})).casus;
 await doe('casus/maak',{stad,soort:'voedsel',urgentie:'hoog',vraag:'ANDER-DOSSIER',contact:'ANDER-ADRES'});
 await doe('casus/toewijzen',{id:c.id,key});
 data={codes:{partner:p.code,gemeente:g.code,ondernemer:o.code},worker,c,kantoor,key};
}
async function bezoek(n,werk,opslag={}){
 await decor();const ctx=await context(f.browser,f.ouder);if(typeof opslag==='function')opslag=opslag();
 await ctx.addInitScript(z=>{for(const[k,v]of Object.entries(z))localStorage.setItem(k,v);},opslag);
 try{const p=await ctx.newPage(),fouten=[];letOpFouten(p,fouten);await p.goto(f.srv.base+routes[n]);await p.locator('.ds-edge__balk').waitFor({state:'attached'});await alleenDs(p);await werk(p);assert.deepEqual(fouten,[]);}finally{await ctx.close();}
}
async function maten(p,n){await weergaven(p,'foundation-'+n);await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='32px');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');}
test('Organisatieportaal DS: drie projecties, eigen Edge, code niet bewaard en fout wist dossier',{skip:f.skip,timeout:90000},()=>bezoek('portaal',async p=>{
 for(const [soort,label] of [['partner','Samenwerking bekijken'],['gemeente','Gemeentecijfers bekijken'],['ondernemer','Bijdrage bekijken']]){
  await p.locator('#code').fill(data.codes[soort]);const r=await f.antwoord(p,'/api/rtfos/portaal/'+soort,()=>p.locator('#open').click());await p.locator('#dossierBekijk').waitFor();assert.doesNotMatch(JSON.stringify(r),/PRIVE-ADRES|ANDER-DOSSIER|ANDER-ADRES|Boodschappen bespreken/);
  await maten(p,soort);await openActie(p,label);assert.equal(await p.locator('#dossierKop').evaluate(e=>e===document.activeElement),true);await beeld(p,'foundation-'+soort+'-inhoud');
 }
 assert.match(await p.locator('#uit').textContent(),/Maaltijden voor het buurtatelier/);
 assert.equal(await p.evaluate(codes=>Object.values(localStorage).some(x=>codes.some(c=>x.includes(c))),Object.values(data.codes)),false);
 await p.route('**/api/rtfos/portaal/ondernemer',r=>r.fulfill({status:503,json:{error:'Tijdelijk onbereikbaar'}}));await p.locator('#open').click();await p.locator('#melding .melder').waitFor();assert.equal(await p.locator('#uit').textContent(),'');
 await p.reload();assert.equal(await p.locator('#code').inputValue(),'');assert.equal(await p.locator('#uit').textContent(),'');
},()=>({rtg_member_token:f.lidToken})));
test('Werklijst DS: alleen toewijzingen, adres apart, rapport voorbereiden en teruglezen',{skip:f.skip,timeout:90000},()=>bezoek('veld',async p=>{
 await p.locator('[data-rap]').waitFor();await maten(p,'veld');assert.doesNotMatch(await p.locator('#uit').textContent(),/PRIVE-ADRES|ANDER-DOSSIER/);
 const label=await p.locator('[data-voorbereiden]').getAttribute('data-ds-actie');let rapporten=0;p.on('request',r=>{if(r.url().endsWith('/veld/rapport'))rapporten++;});await openActie(p,label);assert.equal(await p.locator('.rTekst').evaluate(e=>e===document.activeElement),true);assert.equal(rapporten,0);
 const a=await f.antwoord(p,'/api/rtfos/veld/adres',()=>p.locator('[data-adres]').click());assert.match(a.contact,/PRIVE-ADRES/);await p.waitForFunction(()=>document.querySelector('#meldingTop').textContent.includes('PRIVE-ADRES'));
 await p.locator('.rTekst').fill('Een bezoek besproken');await p.locator('.rOp').fill('2027-01-04');await p.locator('.rWat').fill('Volgende week bellen');await f.antwoord(p,'/api/rtfos/veld/rapport',()=>p.locator('[data-rap]').click());await p.waitForFunction(()=>document.querySelector('#uit').textContent.includes('Een bezoek besproken'));
 assert.equal(rapporten,1);await p.reload();await p.locator('[data-rap]').waitFor();assert.match(await p.locator('#uit').textContent(),/Volgende week bellen/);assert.doesNotMatch(await p.locator('#meldingTop').textContent(),/PRIVE-ADRES/);await beeld(p,'foundation-veld-rapport');
 const nee=p.waitForResponse(r=>r.url().endsWith('/veld/afronden'));await p.locator('[data-af]').click();assert.equal((await nee).status(),403);await p.locator('.melder.fout').waitFor();
 await p.route('**/api/rtfos/veld/lijst',r=>r.fulfill({status:503,json:{error:'Lijst tijdelijk onbereikbaar'}}));await openActie(p,'Toegewezen lijst bijwerken');await p.waitForFunction(()=>document.querySelector('#meldingTop').textContent.includes('Lijst tijdelijk'));assert.equal(await p.locator('[data-rap]').count(),0);
},()=>({rtg_office_token:data.worker})));
test('Werkportalen DS: zonder account geen dossier of veldhandelingen',{skip:f.skip,timeout:60000},async()=>{
 await bezoek('portaal',async p=>{await p.locator('#code').fill(data.codes.gemeente);await p.locator('#open').click();await p.locator('.ds-accountdeur').waitFor();assert.equal(await p.locator('#open').isDisabled(),true);assert.equal(await p.locator('#uit').textContent(),'');});
 await bezoek('veld',async p=>{assert.match(await p.locator('#uit').textContent(),/Niet ingelogd/);assert.equal(await p.locator('[data-rap],[data-adres]').count(),0);});
});
test('Werklijst DS: verloren opslagantwoord geeft onzekerheid, geen automatische herhaling',{skip:f.skip,timeout:60000},()=>bezoek('veld',async p=>{
 await p.locator('[data-rap]').waitFor();await p.locator('.rTekst').fill('Rapport met verloren antwoord');await p.locator('.rGeen').check();await p.locator('.rWat').fill('Geen vervolgvraag');
 let aantal=0;await p.route('**/api/rtfos/veld/rapport',async r=>{aantal++;const a=await r.fetch();assert.equal(a.status(),200);await r.abort('failed');});
 await p.locator('[data-rap]').click();await p.waitForFunction(()=>document.querySelector('#meldingTop').textContent.includes('Uitkomst niet bevestigd'));assert.equal(aantal,1);
 await p.reload();await p.locator('[data-rap]').waitFor();assert.match(await p.locator('#uit').textContent(),/Rapport met verloren antwoord/);assert.equal(aantal,1);
},()=>({rtg_office_token:data.worker})));

test('Werklijst DS: laat adresantwoord verschijnt niet na vernieuwen',{skip:f.skip,timeout:60000},()=>bezoek('veld',async p=>{
 await p.locator('[data-adres]').waitFor();let los,bereikt;const wacht=new Promise(r=>los=r),klaar=new Promise(r=>bereikt=r);
 await p.route('**/api/rtfos/veld/adres',async r=>{const a=await r.fetch();assert.equal(a.status(),200);bereikt();await wacht;await r.fulfill({response:a});});
 await p.locator('[data-adres]').click();await klaar;await f.antwoord(p,'/api/rtfos/veld/lijst',()=>p.locator('#bijwerken').click());await p.locator('[data-adres]').waitFor();
 const antwoord=p.waitForResponse(r=>r.url().endsWith('/veld/adres'));los();await antwoord;await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));assert.doesNotMatch(await p.locator('#meldingTop').textContent(),/PRIVE-ADRES/);
},()=>({rtg_office_token:data.worker})));
