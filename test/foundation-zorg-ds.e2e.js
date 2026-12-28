/* Zorginformatie: echte toestemming, afgeschermde bewerking en modelvrije hulp. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,keurLidGoed}=require('./helper');
const {registreerGratis}=require('../scripts/lib/gratisaccount');
const {post,context}=require('./lib/foundation-kind-browser');
const {paneel}=require('./lib/foundation-kind-browser');
const {land}=require('./lib/foundation-coach-browser');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const pw=laadPlaywright(),skip=geenBrowser(pw);
const schermen={oppasinfo:'/apps/foundation/oppasinfo.html',zorg:'/apps/foundation/zorg.html',privacy:'/apps/foundation/privacy.html'};
let srv,tmp,browser,sessie,ouder;
test.before(async()=>{
 if(skip)return;
 tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-gezinsschermen-ds-'));
 srv=await startServer({env:{RTG_DATA_DIR:tmp,RTG_DEMO:'1',RTG_KLOK:'2026-10-31T12:00:00Z',SMTP_URL:'',RTG_EXTERNE_AI_UIT:'1',RTG_AI_UIT:'1',LOCAL_AI_URL:''}});
 const a=await registreerGratis(srv.base);await keurLidGoed(srv.base,a.token,a.codenaam,'1985-05-05');
 await post(srv.base,'/api/rtf/eigen-gezin/maak',{gezinsnaam:'Leerproef',naam:'Ouder',bevoegdGezin:true,privacyAkkoord:true},a.token);
 ouder=await post(srv.base,'/api/rtf/eigen-gezin/sessie',{},a.token);
 const k=await post(srv.base,'/api/rtf/eigen-gezin/kind',{naam:'Leerling',geboortedatum:'2011-01-01'},a.token);
 sessie=await post(srv.base,'/api/rtf/eigen-gezin/sessie',{profielId:k.profiel.id},a.token);
 browser=await pw.chromium.launch(browserOpties(pw));
});
test.after(async()=>{if(browser)await browser.close();if(srv)await stop(srv.child);if(tmp)fs.rmSync(tmp,{recursive:true,force:true});});
async function bezoek(naam,werk){const ctx=await context(browser,sessie);try{const p=await ctx.newPage();await land(p,schermen[naam].split('/').at(-1).replace('.html',''),srv.base);await werk(p);}finally{await ctx.close();}}
async function antwoord(p,pad,werk){const r=p.waitForResponse(r=>r.url().endsWith(pad)&&r.request().method()==='POST');await werk();const res=await r;assert.equal(res.status(),200);return res.json();}


const info=async()=> (await fetch(srv.base+'/api/foundation/gezin/'+ouder.code+'/oppasinfo',{headers:{Authorization:'Bearer '+ouder.token}})).json();
test('Oppasinfo DS: expliciet toestemming weigeren en geven, bewaren en rechten',{skip,timeout:90000},async()=>{
 const ctx=await context(browser,ouder);try{
 const p=await ctx.newPage();await land(p,'oppasinfo',srv.base);
 await p.locator('#naarBewerk').waitFor({state:'visible'});await openActie(p,'Belangrijke info aanpassen');
 await p.getByRole('textbox',{name:'Naam noodcontact',exact:true}).fill('Buur');
 await p.getByRole('textbox',{name:'Telefoon noodcontact',exact:true}).fill('020 123 4567');
 await p.locator('#eAllergie').fill('Voorbeeldallergie');await p.locator('#eEten').fill('Avondeten om zes uur.');
 await weergaven(p,'foundation-oppasinfo-bewerken');
 await p.setViewportSize({width:390,height:900});
 assert.ok(await p.locator('[data-k=telefoon]').evaluate(e=>e.getBoundingClientRect().width>=220),'telefoonveld blijft leesbaar op mobiel');
 await openActie(p,'Belangrijke info opslaan');await p.getByRole('dialog',{name:'Gezondheidsgegevens bewaren',exact:true}).waitFor();
 await p.getByRole('button',{name:'Niet nu',exact:true}).click();
 await p.waitForFunction(()=>document.querySelector('#fout').textContent.includes('Niet bewaard'));
 assert.equal((await info()).oppasinfo.allergie,'');
 await openActie(p,'Belangrijke info opslaan');await p.getByRole('dialog',{name:'Gezondheidsgegevens bewaren',exact:true}).waitFor();
 const opgeslagen=p.waitForResponse(r=>r.url().endsWith('/api/foundation/gezin/oppasinfo')&&r.status()===200);
 await p.getByRole('button',{name:'Ja, ik geef toestemming',exact:true}).click();await opgeslagen;
 await p.locator('#lezen').waitFor({state:'visible'});
 assert.equal((await info()).oppasinfo.allergie,'Voorbeeldallergie');
 await land(p,'oppasinfo',srv.base);await paneel(p,'#vAllergie','Allergieën en medisch');
 assert.equal(await p.locator('#vAllergie').textContent(),'Voorbeeldallergie');
 await weergaven(p,'foundation-oppasinfo');
 await openActie(p,'Belangrijke info aanpassen');await p.locator('#eEten').fill('Niet bewaren');
 await openActie(p,'Wijzigingen annuleren');assert.equal((await info()).oppasinfo.eten,'Avondeten om zes uur.');
 }finally{await ctx.close();}
 await bezoek('oppasinfo',async p=>{await p.locator('#vEten').waitFor({state:'attached'});assert.equal(await p.locator('#naarBewerk').isVisible(),false);assert.equal(await p.locator('#bewerk').isVisible(),false);});
});
test('Hulp en Zorg DS: echte modelvrije hulp, eigen navigatie en geen verzonnen begeleider',{skip,timeout:90000},async()=>{
 const ctx=await context(browser,sessie);try{
 const p=await ctx.newPage();await p.goto(srv.base+schermen.zorg);
 await p.waitForFunction(()=>!document.querySelector('#fhAfspraken').textContent.includes('opgehaald'));
 await openActie(p,'Hulpvraag voorbereiden');await p.locator('#fhHulpTekst').fill('Ik wil thuis mijn dag rustiger indelen.');
 const r=await antwoord(p,'/api/foundation/hulp/ai',()=>openActie(p,'Passende eerste stap zoeken'));
 assert.equal(r.handmatig,true);assert.equal(r.bewaarAlsCoachbeurt,false);
 await p.locator('#fhHulpAntwoord[data-ai-modus="handmatig"]').waitFor();
 await weergaven(p,'foundation-zorg');
 await p.locator('[data-fh-tab="begeleider"]').click();
 assert.match(await p.locator('#fhBegeleider').textContent(),/nog geen begeleider/);
 assert.match(await p.locator('#fhDelen').textContent(),/Log in bij RTG Care/);
 await p.reload();await p.locator('[data-fh-tab="hulp"]').click();assert.equal(await p.locator('#fhHulpTekst').inputValue(),'');
 }finally{await ctx.close();}
});
test('Privacy DS: alle informatiedelen, noodinformatie blijft zichtbaar en centrale Edge',{skip,timeout:90000},async()=>{
 const ctx=await context(browser,sessie);try{
 const p=await ctx.newPage();await p.goto(srv.base+schermen.privacy);
 await p.locator('.rtgdeel-balk').waitFor();
 for(const naam of ['Beschermen','Locatie','Wie ziet wat','Schoolpersoneel','Wissen','Bewaren','Eerlijk']){
 await p.locator('.rtgdeel-balk').getByRole('button',{name:naam,exact:true}).click();
 assert.equal(await p.getByRole('heading',{name:'Meteen hulp nodig?',exact:true}).isVisible(),true);
 }
 assert.equal(await p.locator('.foot a').getAttribute('href'),'/apps/juridisch/privacy.html');
 await weergaven(p,'foundation-privacy');
 }finally{await ctx.close();}
});
