/* Echte handels- en werkketens. Edge bereidt voor; de bronknoppen verzenden. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {inrichting}=require('./lib/foundation-route-browser');
const {letOpFouten}=require('./helper');
const {context,post,klikAntwoord}=require('./lib/foundation-kind-browser');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop,beeld,nativeModalTab}=require('./lib/ds-toets');
const f=inrichting(test);
const schermen={markt:'/apps/foundation/markt.html',werk:'/apps/foundation/werk.html'};
let verkoper,ad,manager;
const eigen=s=>({code:s.code,token:s.token});
async function bezoek(naam,run,s=f.ouder){const ctx=await context(f.browser,s);try{const p=await ctx.newPage();const fouten=[];letOpFouten(p,fouten);await p.goto(f.srv.base+schermen[naam]);await p.locator('.ds-edge__balk').waitFor({state:'attached'});await run(p);assert.deepEqual(fouten,[]);}finally{await ctx.close();}}
async function zoom(p){await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');}
async function modal(p,id,naam){const d=p.locator(id);await nativeModalTab(p,d);for(const width of [390,820,1440]){await p.setViewportSize({width,height:900});for(const m of ['licht','donker','bordeaux']){await p.evaluate(m=>RTGDs.weergave.zet(m),m);await geenOverloop(p);}await beeld(p,naam+'-'+width);}await zoom(p);await p.keyboard.press('Escape');assert.equal(await d.isVisible(),false);}
async function klaar(){
 verkoper=await post(f.srv.base,'/api/foundation/gezin/maak',{gezinsnaam:'Kansen verkoper',naam:'Ouder',pin:'1234',bevoegdGezin:true,privacyAkkoord:true});
 ad=(await post(f.srv.base,'/api/foundation/markt/plaats',{...eigen(verkoper),titel:'Massief houten tafel',beschrijving:'Gebruikte tafel, afhalen in de buurt.',prijs:45,categorie:'overig',staat:'gebruikt',akkoord:true})).ad;
 const roster=await post(f.srv.base,'/api/supplier/roster',{code:'KIKUNOI'});
 manager=(await post(f.srv.base,'/api/supplier/login',{code:'KIKUNOI',staffId:roster.staff.find(x=>x.role==='manager').id,pin:'1234'})).token;
 for(const func of ['DS Gastheer','DS Keukenhulp'])await post(f.srv.base,'/api/supplier/vacature',{func,omschrijving:'Een gerichte proefvacature met een duidelijk takenpakket.',soort:'bijbaan',minLeeftijd:16,open:true,plaats:'Kyoto',uren:'16 uur',vaardigheden:['Plannen']},manager);
}
test('Koopje: Edge opent het concept, expliciet akkoord en plaatsen, duurzame eigen lijst',{skip:f.skip,timeout:90000},async()=>{await klaar();return bezoek('markt',async p=>{
 await p.reload();await p.locator('#rooster .ad').first().waitFor();await weergaven(p,'foundation-koopje-aanbod');await p.setViewportSize({width:390,height:900});await p.locator('#rooster').scrollIntoViewIfNeeded();await beeld(p,'foundation-koopje-aanbod-inhoud-390');
 let plaatsen=0;p.on('request',r=>{if(r.url().endsWith('/api/foundation/markt/plaats'))plaatsen++});
 await openActie(p,'Advertentie voorbereiden');assert.equal(plaatsen,0);
 await p.locator('#pTitel').fill('Eigen bureaustoel');await p.locator('#pOms').fill('Nette gebruikte stoel, ophalen na afspraak.');await p.locator('#pPrijs').fill('25');await p.locator('#pPlaats').fill('Utrecht');
 await klikAntwoord(p,'#pPlaatsBtn','/api/foundation/markt/plaats',400);await p.locator('#plaatsMelding.fout').waitFor();
 await weergaven(p,'foundation-koopje-plaatsen');await zoom(p);await p.locator('#pAkkoord').check();
 await klikAntwoord(p,'#pPlaatsBtn','/api/foundation/markt/plaats');await p.locator('#vMijn').waitFor({state:'visible'});await p.waitForFunction(()=>document.querySelector('#mijnLijst').textContent.includes('Eigen bureaustoel'));
 await p.reload();await openActie(p,'Mijn spullen');await p.waitForFunction(()=>document.querySelector('#mijnLijst').textContent.includes('Eigen bureaustoel'));
 assert.ok((await post(f.srv.base,'/api/foundation/markt/mijn',eigen(f.ouder))).ads.some(x=>x.titel==='Eigen bureaustoel'));await weergaven(p,'foundation-koopje-eigen');
});});
test('Koopje: detail en gesprek, voorbereiden verstuurt niets, heropenen leest echte berichten',{skip:f.skip,timeout:90000},async()=>bezoek('markt',async p=>{
 await p.locator('#rooster [data-id="'+ad.id+'"]').click();await p.locator('#dReageer').waitFor();await weergaven(p,'foundation-koopje-detail');
 let verzonden=0;p.on('request',r=>{if(/\/markt\/(reageer|antwoord)$/.test(r.url()))verzonden++});
 await openActie(p,'Bericht voorbereiden');assert.equal(verzonden,0);await p.locator('#dBericht').fill('Kan ik de tafel bekijken?');
 const r=await klikAntwoord(p,'#dVerstuur','/api/foundation/markt/reageer');const chatId=r.body.chat.id;await p.locator('#cInput').waitFor();
 await openActie(p,'Antwoord voorbereiden');assert.equal(verzonden,1);await p.locator('#cInput').fill('Morgenmiddag past mij.');await klikAntwoord(p,'#cSend','/api/foundation/markt/antwoord');
 await p.waitForFunction(()=>document.querySelector('#vChat').textContent.includes('Morgenmiddag past mij.'));await weergaven(p,'foundation-koopje-gesprek');await zoom(p);
 assert.ok((await post(f.srv.base,'/api/foundation/markt/chat',{...eigen(verkoper),chatId})).chat.berichten.some(x=>x.tekst==='Morgenmiddag past mij.'));
 await p.reload();await openActie(p,'Berichten bekijken');await p.locator('#postvak [data-chat]').first().click();await p.waitForFunction(()=>document.querySelector('#vChat').textContent.includes('Morgenmiddag past mij.'));
}));
test('Kinderprofiel: Koopje alleen bekijken en Werk onder de leeftijdsgrens gesloten',{skip:f.skip,timeout:90000},async()=>{
 await bezoek('markt',async p=>{await p.locator('#rooster .ad').first().waitFor();for(const t of ['plaats','mijn','berichten'])assert.equal(await p.locator('[data-tab="'+t+'"]').isVisible(),false);await p.locator('#rooster [data-id="'+ad.id+'"]').click();assert.equal(await p.locator('#dReageer').count(),0);await weergaven(p,'foundation-koopje-kind');},f.sessie);
 await bezoek('werk',async p=>{await p.locator('#teJong').waitFor();assert.equal(await p.locator('#werkkant').isVisible(),false);await weergaven(p,'foundation-werk-leeftijd');},f.sessie);
});
test('Werk: zoeken, bewaren, native vergelijking en Deck zonder externe interesse of sollicitatie',{skip:f.skip,timeout:90000},async()=>bezoek('werk',async p=>{
 await p.locator('#lijst .werk-card').first().waitFor();let mutaties=0;p.on('request',r=>{if(/\/rtf\/(solliciteer|talent\/interesse)$/.test(r.url()))mutaties++});
 await openActie(p,'Vacatures zoeken');await p.locator('#werkZoek').fill('DS ');await p.waitForFunction(()=>document.querySelectorAll('#lijst .werk-card').length===2);await weergaven(p,'foundation-werk-desk');await p.setViewportSize({width:390,height:900});await p.locator('#lijst').scrollIntoViewIfNeeded();await beeld(p,'foundation-werk-kansen-390');
 await p.locator('#lijst [data-bewaar]').first().focus();await p.keyboard.press('Enter');assert.equal(await p.locator('#railBewaard').textContent(),'1');
 await openActie(p,'Bewaarde kansen');assert.equal(await p.locator('#lijst .werk-card').count(),1);
 await p.locator('[data-weergave="kansen"]').click();await p.locator('#lijst [data-vergelijk]').nth(0).click();await p.locator('#lijst [data-vergelijk]').nth(1).click();
 await openActie(p,'Geselecteerde kansen vergelijken');await modal(p,'#vergelijkPanel','foundation-werk-vergelijking');
 await openActie(p,'Kansen ontdekken');await p.locator('#deckPane').waitFor();await openActie(p,'Geselecteerde kansen vergelijken');await p.keyboard.press('ArrowRight');await p.keyboard.press('Enter');assert.equal(mutaties,0);await p.keyboard.press('Escape');await weergaven(p,'foundation-werk-deck');await zoom(p);assert.equal(mutaties,0);
 await p.locator('#deckQuestion').click();await p.locator('#werkDetail.open').waitFor();assert.match(await p.locator('#werkDetail').textContent(),/Solliciteer met mijn cv/);await weergaven(p,'foundation-werk-detail');
 await p.reload();await p.locator('#lijst .werk-card').first().waitFor();await openActie(p,'Bewaarde kansen');assert.equal(await p.locator('#lijst .werk-card').count(),1);
}));
test('Werk: expliciete cv-sollicitatie, serverreadback en native werkgeversgesprek',{skip:f.skip,timeout:90000},async()=>bezoek('werk',async p=>{
 await p.locator('#lijst .werk-card').first().waitFor();await p.evaluate(({code,profiel})=>localStorage.setItem('rtf_cv_'+code+'_'+profiel.id,JSON.stringify({velden:{naam:'Kansen Proef',email:'kansen@example.test',skills:'Plannen',functie:'Gastheer'},werk:[],opleiding:[]})),f.ouder);await p.reload();
 await p.locator('#werkZoek').fill('DS Gastheer');await p.waitForFunction(()=>document.querySelectorAll('#lijst .werk-card').length===1);await p.locator('#lijst .werk-card').click();
 await klikAntwoord(p,'#werkDetail [data-sol]','/api/rtf/solliciteer');
 const staat=(await post(f.srv.base,'/api/supplier/state',{},manager)).state;
 const a=staat.applications.find(x=>x.func==='DS Gastheer');assert.ok(a);await post(f.srv.base,'/api/supplier/apply/decide',{id:a.id,action:'uitnodigen'},manager);await p.reload();await p.locator('#mijn [data-chat]').first().waitFor();
 const rows=(await post(f.srv.base,'/api/foundation/gezin/sollicitaties',eigen(f.ouder))).sollicitaties;assert.ok(rows.some(x=>x.func==='DS Gastheer'));
 await p.locator('#mijn [data-chat]').first().click();await p.locator('#rcIn').fill('Kan ik donderdag langskomen?');await klikAntwoord(p,'#rcSend','/api/rtf/apply/chat/send');await p.waitForFunction(()=>document.querySelector('#rcMsgs').textContent.includes('donderdag'));
 await modal(p,'#rtfchat','foundation-werk-gesprek');await p.reload();await p.locator('#mijn [data-chat]').first().click();await p.waitForFunction(()=>document.querySelector('#rcMsgs').textContent.includes('donderdag'));
}));

test('Koopje: onbereikbaar profiel opent geen handelsformulier uit een oude sessie',{skip:f.skip,timeout:60000},async()=>{
 const ctx=await context(f.browser,f.ouder);try{const p=await ctx.newPage();await p.route('**/api/foundation/gezin/*/mij',r=>r.fulfill({status:503,contentType:'application/json',body:'{}'}));await p.goto(f.srv.base+schermen.markt);await p.waitForFunction(()=>document.querySelector('#main').textContent.includes('niet worden gecontroleerd'));assert.equal(await p.locator('#pPlaatsBtn,#dReageer,#cSend').count(),0);await weergaven(p,'foundation-koopje-profiel-onbereikbaar');}finally{await ctx.close();}
});
