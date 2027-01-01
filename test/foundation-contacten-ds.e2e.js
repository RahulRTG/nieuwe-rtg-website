/* Clubdossier en gezinsgesprek: echte opslag, wederzijds lezen en eerlijke fouten. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {inrichting}=require('./lib/foundation-route-browser');
const {context,post}=require('./lib/foundation-kind-browser');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {alleenDs,geenOverloop,beeld}=require('./lib/ds-toets');
const {kantoorAlsPersoon,letOpFouten}=require('./helper');
const f=inrichting(test);
const schermen={club:'/apps/foundation/club.html',clubswerk:'/apps/foundation/clubswerk.html',contact:'/apps/foundation/contact.html'};
async function open(p,n){await p.goto(f.srv.base+schermen[n]);await p.locator('.ds-edge__balk').waitFor({state:'attached'});await alleenDs(p);}
async function mobiel(p,s,n){await p.setViewportSize({width:390,height:900});await p.locator(s).scrollIntoViewIfNeeded();await beeld(p,n);await p.evaluate(()=>document.documentElement.style.fontSize='32px');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');}

test('Clubs DS: kantoor bereidt voor, club leest en antwoordt, fout behoudt concept',{skip:f.skip,timeout:90000},async()=>{
 const office=await kantoorAlsPersoon(f.srv.base),ctx=await context(f.browser,f.ouder),lid=await context(f.browser,f.ouder);const fouten=[];
 try{
 await ctx.addInitScript(t=>localStorage.setItem('rtg_office_token',t),office);await lid.addInitScript(t=>localStorage.setItem('rtg_member_token',t),f.lidToken);
 const p=await ctx.newPage(),q=await lid.newPage();letOpFouten(p,fouten);letOpFouten(q,fouten);
 await open(p,'clubswerk');await openActie(p,'Een club voorbereiden');assert.equal(await p.locator('#cNaam').evaluate(e=>e===document.activeElement),true);
 await p.locator('#cNaam').fill('Club Duinwijk');await p.locator('#cStad').fill('Duinwijk');await p.locator('#cSport').fill('Basketbal');
 const d=await f.antwoord(p,'/api/rtfkantoor/club/maak',()=>p.locator('#cMaak').click());const k=p.locator('[data-club="'+d.club.id+'"]');await k.waitFor();
 await f.antwoord(p,'/api/rtfkantoor/club/zet',()=>k.locator('[data-status]').selectOption('actief'));await p.waitForFunction(()=>document.querySelector('[data-club] .pil')?.textContent==='actief');
 await k.locator('[data-pnaam]').fill('Jeugdtraining');await f.antwoord(p,'/api/rtfkantoor/club/programma',()=>k.locator('[data-pmaak]').click());await k.locator('[data-prog]').waitFor();
 await k.locator('[data-anaam]').fill('Woensdag samen evalueren');await f.antwoord(p,'/api/rtfkantoor/club/afspraak',()=>k.locator('[data-amaak]').click());await k.locator('[data-afs]').waitFor();
 await k.locator('[data-team]').fill('Team Noord');await f.antwoord(p,'/api/rtfkantoor/club/team',()=>k.locator('[data-team]').press('Tab'));await p.waitForFunction(()=>document.querySelector('[data-team]')?.value==='Team Noord');
 await p.route('**/api/rtfkantoor/club/programma-zet',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Opslaan tijdelijk niet beschikbaar'})}));await k.locator('[data-prog]').check();await p.waitForFunction(()=>document.querySelector('#clubStatus')?.textContent.includes('niet bevestigd'));assert.equal(await k.locator('[data-prog]').isChecked(),false);await p.unroute('**/api/rtfkantoor/club/programma-zet');
 await f.antwoord(p,'/api/rtfkantoor/club/programma-zet',()=>k.locator('[data-prog]').check());await k.locator('.item.af').waitFor();
 await weergaven(p,'foundation-clubs-kantoor');await mobiel(p,'[data-club]','foundation-clubs-inhoud');
 await open(q,'club');await q.locator('#code').fill(d.club.code);await f.antwoord(q,'/api/rtf/club/portaal',()=>q.locator('#open').click());await q.locator('#portaal').waitFor();assert.equal(await q.locator('#pNaam').textContent(),'Club Duinwijk');assert.match(await q.locator('#pTeam').textContent(),/Team Noord/);assert.match(await q.locator('#pAfs').textContent(),/Woensdag/);assert.equal(await q.locator('#pProg .af').count(),1);
 await openActie(q,'Bericht aan het RTF-team voorbereiden');await q.locator('#bNaam').fill('Trainer');await q.locator('#bTekst').fill('De training staat klaar.');await f.antwoord(q,'/api/rtf/club/bericht',()=>q.locator('#bStuur').click());await q.waitForFunction(()=>document.querySelector('#berichtStatus')?.textContent.includes('staat in'));
 await p.reload();await k.locator('.log.club').waitFor();assert.match(await k.textContent(),/De training staat klaar/);
 await k.locator('[data-bericht]').fill('Wij zijn er woensdag.');await f.antwoord(p,'/api/rtfkantoor/club/bericht',()=>k.locator('[data-stuur]').click());await p.waitForFunction(()=>document.querySelector('#clubStatus')?.textContent.includes('Bijgewerkt'));
 await q.reload();await q.locator('#portaal').waitFor();assert.match(await q.locator('#pLog').textContent(),/Wij zijn er woensdag/);await weergaven(q,'foundation-club-portaal');await mobiel(q,'#pLog','foundation-club-log');
 await q.route('**/api/rtf/club/bericht',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Opslaan tijdelijk niet beschikbaar'})}));await q.locator('#bTekst').fill('Mijn concept blijft');await q.locator('#bStuur').click();await q.waitForFunction(()=>document.querySelector('#berichtStatus')?.textContent.includes('Controleer'));assert.equal(await q.locator('#bTekst').inputValue(),'Mijn concept blijft');assert.doesNotMatch(await q.locator('#pLog').textContent(),/Mijn concept blijft/);assert.deepEqual(fouten,[]);
 }finally{await ctx.close();await lid.close();}
});

test('Contact DS: wederzijds bericht, geen SSE-dubbeling, fout bewaart tekst en mediaweigering',{skip:f.skip,timeout:90000},async()=>{
 const ctx=await context(f.browser,f.ouder),kind=await context(f.browser,f.sessie),fouten=[];
 try{
 const p=await ctx.newPage(),q=await kind.newPage();letOpFouten(p,fouten);letOpFouten(q,fouten);
 await f.land(p,'contact',f.srv.base);await f.land(q,'contact',f.srv.base);
 await p.locator('[data-id="'+f.sessie.profiel.id+'"]').click();await q.locator('[data-id="'+f.ouder.profiel.id+'"]').click();
 await openActie(p,'Een gezinsbericht voorbereiden');await p.locator('#tIn').fill('Tot straks bij de training');await f.antwoord(p,'/api/foundation/gezin/chat',()=>p.locator('#tStuur').click());await q.locator('#berichten .b').filter({hasText:'Tot straks'}).waitFor();assert.equal(await p.locator('#berichten .b').filter({hasText:'Tot straks'}).count(),1);
 await q.locator('#tIn').fill('Ik neem mijn tas mee');await f.antwoord(q,'/api/foundation/gezin/chat',()=>q.locator('#tStuur').click());await p.locator('#berichten .b').filter({hasText:'mijn tas'}).waitFor();
 await weergaven(p,'foundation-contact');await mobiel(p,'#berichten','foundation-contact-gesprek');
 await p.reload();await p.locator('[data-id="'+f.sessie.profiel.id+'"]').click();await p.locator('#berichten .b').filter({hasText:'mijn tas'}).waitFor();assert.equal(await p.locator('#berichten .b').count(),2);
 await p.route('**/api/foundation/gezin/chat',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Niet beschikbaar'})}));await p.locator('#tIn').fill('Bewaar dit concept');await p.locator('#tStuur').click();await p.waitForFunction(()=>document.querySelector('#chatStatus')?.textContent.includes('Niet bevestigd'));assert.equal(await p.locator('#tIn').inputValue(),'Bewaar dit concept');assert.equal(await p.locator('#berichten .b').count(),2);
 await p.evaluate(()=>{navigator.mediaDevices.getUserMedia=()=>Promise.reject(new DOMException('Denied','NotAllowedError'));});await p.locator('#tBel').click();await p.locator('.rtg-media-melding').waitFor();assert.equal(await p.locator('#grt-call').isVisible(),false);await alleenDs(p);
 await p.getByRole('button',{name:'Melding sluiten',exact:true}).click();await p.locator('#tTerug').click();await p.route('**/api/foundation/gezin/*/chats',r=>r.fulfill({status:503,contentType:'application/json',body:'{}'}));await openActie(p,'Gezinscontacten vernieuwen');await p.waitForFunction(()=>document.querySelector('#lijst')?.textContent.includes('Kon de gesprekken niet laden'));assert.deepEqual(fouten,[]);
 }finally{await ctx.close();await kind.close();}
});

test('Clubdeuren DS: zonder account of kantoorbevoegdheid blijft toegang dicht',{skip:f.skip,timeout:60000},async()=>{
 const ctx=await f.browser.newContext({viewport:{width:390,height:900},serviceWorkers:'block'});
 try{const p=await ctx.newPage();await open(p,'club');await p.locator('#code').fill('CLUB-ONBEKEND');await p.locator('#open').click();await p.locator('.ds-accountdeur').waitFor();assert.equal(await p.locator('#portaal').isVisible(),false);await alleenDs(p);await p.goto(f.srv.base+schermen.clubswerk);await p.waitForFunction(()=>!document.querySelector('#cMaak'));assert.equal(await p.locator('[data-club]').count(),0);await alleenDs(p);}finally{await ctx.close();}
});
