/* Gezinswensen, klusjes en zakgeld met echte server en profielrollen. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {inrichting}=require('./lib/foundation-route-browser');
const {context,post}=require('./lib/foundation-kind-browser');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop,beeld}=require('./lib/ds-toets');
const f=inrichting(test);
const schermen={dromen:'/apps/foundation/dromen.html',klusjes:'/apps/foundation/klusjes.html',zakgeld:'/apps/foundation/zakgeld.html'};
const id=s=>({code:s.code,token:s.token});
async function mobiel(p,selector,naam){await p.setViewportSize({width:390,height:900});await p.locator(selector).scrollIntoViewIfNeeded();await beeld(p,naam);await p.evaluate(()=>document.documentElement.style.fontSize='32px');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');}

test('Dromen DS: gezin deelt, moedigt aan en viert; heropenen en laadfout',{skip:f.skip,timeout:90000},async()=>{
 await f.bezoek('dromen',async p=>{
 await openActie(p,'Een droom opschrijven');assert.equal(await p.locator('#nTekst').evaluate(e=>e===document.activeElement),true);
 await p.locator('#nTekst').fill('Samen een <b>moestuin</b> maken');await f.antwoord(p,'/api/foundation/gezin/droom/maak',()=>p.locator('#nMaak').click());
 await p.locator('#open .droom').waitFor();assert.equal(await p.locator('#open .tk b').count(),0);
 await f.antwoord(p,'/api/foundation/gezin/droom/moedig',()=>p.locator('[data-moedig]').click());await p.locator('[data-moedig][aria-pressed="true"]').waitFor();
 await p.reload();await p.locator('#open .droom').waitFor();assert.match(await p.locator('#open .tk').textContent(),/moestuin/);
 await weergaven(p,'foundation-dromen');await mobiel(p,'#open','foundation-dromen-inhoud');
 await f.antwoord(p,'/api/foundation/gezin/droom/behaald',()=>p.locator('[data-behaald]').click());await p.locator('#behaaldSec').waitFor();
 await f.antwoord(p,'/api/foundation/gezin/droom/behaald',()=>p.locator('[data-terug]').click());await p.locator('#open .droom').waitFor();
 await openActie(p,'Een gesprekskaart trekken');assert.ok((await p.locator('#praat').textContent()).length>5);
 await p.locator('#vraag').fill('Waar begin ik met mijn plan?');await f.antwoord(p,'/api/foundation/hulp/ai',()=>p.locator('#stuur').click());await p.locator('[data-ai-modus="handmatig"]').waitFor();
 p.once('dialog',d=>d.accept());await f.antwoord(p,'/api/foundation/gezin/droom/verwijder',()=>p.locator('[data-del]').click());await p.locator('#open .leeg').waitFor();
 await p.route('**/api/foundation/gezin/*/dromen',r=>r.fulfill({status:503,contentType:'application/json',body:'{}'}));await p.goto(f.srv.base+schermen.dromen);await p.waitForFunction(()=>document.querySelector('#open')?.textContent.includes('Kon de dromen niet laden'));
 });
});

test('Klusjes DS: ouder maakt, kind meldt klaar, ouder keurt en schrijft sterren bij',{skip:f.skip,timeout:90000},async()=>{
 const ctx=await context(f.browser,f.ouder),kind=await context(f.browser,f.sessie);
 try{
 const p=await ctx.newPage(),q=await kind.newPage();await f.land(p,'klusjes',f.srv.base);await p.locator('#maakBlok').waitFor();
 await openActie(p,'Een klusje voorbereiden');assert.equal(await p.locator('#kTitel').evaluate(e=>e===document.activeElement),true);
 await p.locator('#kTitel').fill('Tafel dekken');await p.locator('#kVoor').selectOption(f.sessie.profiel.id);await p.locator('#kSterren').selectOption('3');
 await f.antwoord(p,'/api/foundation/gezin/klus',()=>p.locator('#kDoe').click());await p.locator('.klus').waitFor();
 await f.land(q,'klusjes',f.srv.base);await q.locator('[data-gedaan]').waitFor();assert.equal(await q.locator('#maakBlok').isVisible(),false);assert.equal(await q.locator('[data-wgzet]').count(),0);
 await openActie(q,'Openstaande klusjes bekijken');await f.antwoord(q,'/api/foundation/gezin/klus/gedaan',()=>q.locator('[data-gedaan]').click());await q.locator('.klus.gedaan').waitFor();assert.match(await q.locator('.wachtlabel').textContent(),/wacht op goedkeuring/);
 await p.reload();await p.locator('[data-keur]').waitFor();await f.antwoord(p,'/api/foundation/gezin/klus/keur',()=>p.locator('[data-keur]').click());await p.locator('.klus.goedgekeurd').waitFor();
 const rij=p.locator('#geldKinderen .ster').filter({hasText:'Leerling'});await rij.locator('[data-verz]').waitFor();await rij.locator('[data-vs]').fill('2');await rij.locator('[data-vb]').fill('1,50');
 await f.antwoord(p,'/api/foundation/gezin/geldschool/verzilver',()=>rij.locator('[data-verz]').click());await p.waitForFunction(()=>document.querySelector('#geldKinderen')?.textContent.includes('1 van 3'));
 await weergaven(p,'foundation-klusjes-ouder');await mobiel(p,'#geldKinderen','foundation-klusjes-geldschool');
 await q.reload();await q.locator('.klus.goedgekeurd').waitFor();await weergaven(q,'foundation-klusjes-kind');
 await q.goto(f.srv.base+schermen.zakgeld);await q.waitForFunction(()=>document.querySelector('#saldo')?.textContent.includes('1,50'));assert.match(await q.locator('#txs').textContent(),/sterren/i);
 await p.route('**/api/foundation/gezin/*/klussen',r=>r.fulfill({status:503,contentType:'application/json',body:'{}'}));await p.goto(f.srv.base+schermen.klusjes);await p.waitForFunction(()=>document.querySelector('#klussen')?.textContent.includes('Kon de klusjes niet laden'));
 }finally{await ctx.close();await kind.close();}
});

test('Zakgeld DS: saldo, doel, geweigerde verwijdering, heropenen en verloren antwoord',{skip:f.skip,timeout:90000},async()=>{
 await f.bezoek('zakgeld',async p=>{
 await p.waitForFunction(()=>document.querySelector('#potjeStatus')?.textContent.includes('Bijgewerkt'));
 const begin=await post(f.srv.base,'/api/rtf/tiener/potje',id(f.sessie));
 await openActie(p,'Een bedrag bijhouden');await p.locator('#bBedrag').fill('10');await p.locator('#bWat').fill('Bijdrage');await f.antwoord(p,'/api/rtf/tiener/boek',()=>p.locator('#bPlus').click());await p.waitForFunction(()=>document.querySelector('#txs')?.textContent.includes('Bijdrage'));
 await openActie(p,'Een spaardoel voorbereiden');await p.locator('#dNaam').fill('Tekenspullen');await p.locator('#dBedrag').fill('20');await f.antwoord(p,'/api/rtf/tiener/doel-maak',()=>p.locator('#dDoe').click());await p.locator('[data-in]').waitFor();await p.locator('[data-in]').fill('5');await f.antwoord(p,'/api/rtf/tiener/doel-inleg',()=>p.locator('[data-leg]').click());await p.locator('meter[value="25"]').waitFor();
 await weergaven(p,'foundation-zakgeld');await mobiel(p,'#doelen','foundation-zakgeld-doel');await p.reload();await p.locator('meter[value="25"]').waitFor();
 await p.route('**/api/rtf/tiener/doel-weg',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Verwijderen tijdelijk niet beschikbaar'})}));p.once('dialog',d=>d.accept());await p.locator('[data-weg]').click();await p.waitForFunction(()=>document.querySelector('#dFout')?.textContent.includes('Verwijderen tijdelijk'));assert.equal(await p.locator('.doel').count(),1);
 await p.unroute('**/api/rtf/tiener/doel-weg');p.once('dialog',d=>d.accept());await f.antwoord(p,'/api/rtf/tiener/doel-weg',()=>p.locator('[data-weg]').click());await p.locator('#doelen .leeg').waitFor();
 // Commit succeeds at the real server, but the client never receives its reply.
 let calls=0;await p.route('**/api/rtf/tiener/boek',async r=>{calls++;await r.fetch();await r.abort('failed');});await p.locator('#bBedrag').fill('2');await p.locator('#bPlus').click();await p.waitForFunction(()=>document.querySelector('#bFout')?.textContent.includes('Controleer het overzicht'));assert.equal(calls,1);await p.unroute('**/api/rtf/tiener/boek');await p.reload();await p.waitForFunction(()=>document.querySelector('#potjeStatus')?.textContent.includes('Bijgewerkt'));
 const na=await post(f.srv.base,'/api/rtf/tiener/potje',id(f.sessie));assert.equal(na.saldoCenten,begin.saldoCenten+1200);
 await p.route('**/api/rtf/tiener/potje',r=>r.fulfill({status:503,contentType:'application/json',body:'{}'}));await p.reload();await p.waitForFunction(()=>document.querySelector('#saldo')?.textContent==='Niet beschikbaar');assert.match(await p.locator('#potjeStatus').textContent(),/kon niet worden geladen/);
 });
});
