'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {inrichting}=require('./lib/foundation-route-browser');
const {context,paneel}=require('./lib/foundation-kind-browser');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop,beeld}=require('./lib/ds-toets');
const {letOpFouten}=require('./helper');
const f=inrichting(test);
// Routes: /apps/foundation/gezondheid.html en /apps/foundation/babyboek.html.
async function bezoek(n,werk){const ctx=await context(f.browser,f.ouder);try{const p=await ctx.newPage(),fouten=[];letOpFouten(p,fouten);await f.land(p,n,f.srv.base);await werk(p);assert.deepEqual(fouten,[]);}finally{await ctx.close();}}
async function maten(p,n){await weergaven(p,'foundation-'+n);await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='32px');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');}
async function gezondheid(){const r=await fetch(f.srv.base+'/api/foundation/gezin/'+f.ouder.code+'/gezondheid',{headers:{Authorization:'Bearer '+f.ouder.token}});assert.equal(r.status,200);return r.json();}
test('Gezondheidsmaatje DS: voorbereiding, aparte toestemming, echte opslag en intrekking',{skip:f.skip,timeout:90000},()=>bezoek('gezondheid',async p=>{
 await paneel(p,'#paneel','Per gezinslid');await p.locator('#mNaam').waitFor();let writes=0;p.on('request',r=>{if(r.method()==='POST'&&r.url().includes('/gezin/gezondheid/'))writes++;});
 await openActie(p,'Medicijn voorbereiden');assert.equal(await p.locator('#mNaam').evaluate(e=>e===document.activeElement),true);assert.equal(writes,0);
 await p.locator('#mNaam').fill('Voorbeeldmiddel');await p.locator('#mAdd').click();await p.locator('.ds-toestemming[open]').waitFor();
 await p.locator('.ds-toestemming').getByRole('button',{name:'Niet nu',exact:true}).click();await p.waitForFunction(()=>document.querySelector('#mFout').textContent.includes('toestemming'));assert.equal((await gezondheid()).toestemming,false);
 await p.locator('#mAdd').click();await p.locator('.ds-toestemming[open]').waitFor();await p.locator('.ds-toestemming').getByRole('button',{name:'Ja, ik geef toestemming',exact:true}).click();
 await p.waitForFunction(()=>document.querySelector('#paneel').textContent.includes('Voorbeeldmiddel'));assert.ok(JSON.stringify(await gezondheid()).includes('Voorbeeldmiddel'));await maten(p,'gezondheid');
 await openActie(p,'Afspraak voorbereiden');assert.equal(await p.locator('#aWat').evaluate(e=>e===document.activeElement),true);await p.locator('#aWat').fill('Voorbeeldafspraak');await p.locator('#aDatum').fill('2027-01-20');await f.antwoord(p,'/api/foundation/gezin/gezondheid/afspraak',()=>p.locator('#aAdd').click());
 await p.reload();await paneel(p,'#paneel','Per gezinslid');await p.waitForFunction(()=>document.querySelector('#paneel').textContent.includes('Voorbeeldafspraak'));await p.locator('[data-med] .vink').check();await p.waitForFunction(()=>!!document.querySelector('[data-med].gedaan'));
 await paneel(p,'#toestemBlok','Toestemming');p.once('dialog',d=>d.accept('WIS'));await p.locator('#toestemIntrek').click();await p.waitForFunction(()=>document.querySelector('#toestemStand').textContent.includes('nog geen toestemming'));assert.equal((await gezondheid()).toestemming,false);assert.doesNotMatch(JSON.stringify(await gezondheid()),/Voorbeeldmiddel|Voorbeeldafspraak/);await beeld(p,'foundation-gezondheid-ingetrokken');
}));
test('Gezondheidsmaatje DS: onbereikbaar overzicht verwijdert oude persoonsgegevens en acties',{skip:f.skip,timeout:60000},()=>bezoek('gezondheid',async p=>{
 await paneel(p,'#paneel','Per gezinslid');await p.locator('#mNaam').waitFor();assert.ok(await p.locator('#kies button').count()>0);
 await p.route('**/api/foundation/gezin/*/gezondheid',r=>r.fulfill({status:403,json:{error:'Geen toegang'}}));
 await openActie(p,'Gezondheidskaart bijwerken');await p.waitForFunction(()=>document.querySelector('#paneel').textContent.includes('Kon het gezondheidsmaatje niet laden'));
 assert.equal(await p.locator('#kies button').count(),0);assert.equal(await p.locator('#allergie').textContent(),'');assert.equal(await p.locator('#toestemBlok').isVisible(),false);assert.equal(await p.locator('#mNaam').count(),0);
}));
test('Fotoboekje DS: instellen, moment bewaren, foto met toetsenbord, filter en heropenen',{skip:f.skip,timeout:90000},()=>bezoek('babyboek',async p=>{
 await p.locator('#kInstel').waitFor();await openActie(p,'Boekje voorbereiden');assert.equal(await p.locator('#iNaam').evaluate(e=>e===document.activeElement),true);
 await p.locator('#iNaam').fill('Ons boekje');await f.antwoord(p,'/api/rtf/baby/instellen',()=>p.locator('#iDoe').click());await p.locator('#vBoek').waitFor();
 let writes=0;p.on('request',r=>{if(r.url().endsWith('/entry-maak'))writes++;});await openActie(p,'Moment voorbereiden');assert.equal(await p.locator('#cTekst').evaluate(e=>e===document.activeElement),true);assert.equal(writes,0);
 await p.locator('#cTekst').fill('Samen een boek gelezen');
 const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
 await p.locator('#cFoto').setInputFiles({name:'proef.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});await p.locator('#cPreview').waitFor();
 await f.antwoord(p,'/api/rtf/baby/entry-maak',()=>p.locator('#cBewaar').click());await p.locator('[data-kijk]').first().waitFor();assert.equal(writes,1);await maten(p,'babyboek');
 const foto=p.locator('[data-kijk]').first();await foto.focus();await p.keyboard.press('Enter');await p.locator('#kijker[open]').waitFor();assert.match(await p.locator('#kTekst').textContent(),/Samen een boek gelezen/);await geenOverloop(p);await beeld(p,'foundation-fotoboek-kijker');await p.keyboard.press('Escape');assert.equal(await p.locator('#kijker').isVisible(),false);assert.equal(await foto.evaluate(e=>e===document.activeElement),true);
 await f.antwoord(p,'/api/rtf/baby/favoriet',()=>p.locator('[data-fav]').first().click());await p.waitForFunction(()=>!!document.querySelector('[data-fav].aan'));
 await p.locator('#fFavs').click();assert.equal(await p.locator('#fFavs').getAttribute('aria-pressed'),'true');await p.reload();await p.waitForFunction(()=>document.querySelector('#boek').textContent.includes('Samen een boek gelezen'));assert.equal(await p.locator('#bNaam').textContent(),'Ons boekje');
 p.once('dialog',d=>d.accept());await f.antwoord(p,'/api/rtf/baby/entry-weg',()=>p.locator('[data-weg]').first().click());await p.waitForFunction(()=>!document.querySelector('[data-weg]'));assert.match(await p.locator('#boek').textContent(),/Nog geen momentjes/);
}));
test('Fotoboekje DS: ophaalfout is geen leeg boekje en toont geen oude inhoud',{skip:f.skip,timeout:60000},()=>bezoek('babyboek',async p=>{
 await p.locator('#vBoek').waitFor();await p.route('**/api/rtf/baby/boek',r=>r.fulfill({status:503,json:{error:'Onbereikbaar'}}));await p.locator('#fFavs').click();await p.waitForFunction(()=>document.querySelector('#boekMelding').textContent.includes('niet worden opgehaald'));assert.equal(await p.locator('#vBoek').isVisible(),false);assert.equal(await p.locator('#kInstel').isVisible(),false);
}));
