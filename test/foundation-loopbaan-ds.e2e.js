/* Loopbaan: echte profielgebonden selectie, lokale cv en vluchtige begroting. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {inrichting}=require('./lib/foundation-route-browser');
const {context,post}=require('./lib/foundation-kind-browser');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop,beeld}=require('./lib/ds-toets');
const f=inrichting(test);
const schermen={cv:'/apps/foundation/cv.html',budget:'/apps/foundation/budget.html',beroepen:'/apps/foundation/beroepen.html'};

test('CV DS: profielopslag, voorbeeld, print, quotaweigering en veilig leegmaken',{skip:f.skip,timeout:90000},async()=>{
 const ctx=await context(f.browser,f.sessie);
 try{
 const p=await ctx.newPage();await f.land(p,schermen.cv.split('/').at(-1).replace('.html',''),f.srv.base);
 await p.locator('[data-f="naam"]').fill('Eigen voorbeeld');await p.locator('[data-f="functie"]').fill('Gastheer');await p.locator('[data-f="email"]').fill('voorbeeld@example.test');
 await p.locator('[data-f="profiel"]').fill('<b>Niet als HTML</b>');await p.locator('[data-add="werk"]').click();
 await p.locator('[data-b="werk"][data-k="functie"]').fill('Vrijwilliger');await p.locator('[data-b="werk"][data-k="bedrijf"]').fill('Buurthuis');
 await p.locator('[data-add="opleiding"]').click();await p.locator('[data-b="opleiding"][data-k="opleiding"]').fill('Gastvrijheid');
 await p.locator('[data-f="skills"]').fill('Samenwerken, plannen');
 assert.match(await p.locator('#cvBewaarStatus').textContent(),/Bewaard/);
 await openActie(p,'CV bekijken');assert.match(await p.locator('#cvpaper').textContent(),/Vrijwilliger/);
 assert.equal(await p.locator('#cvpaper .profiel b').count(),0);assert.match(await p.locator('#cvpaper .profiel').textContent(),/<b>/);
 await weergaven(p,'foundation-cv-voorbeeld');await p.setViewportSize({width:390,height:900});await p.locator('#cvpaper').scrollIntoViewIfNeeded();await beeld(p,'foundation-cv-inhoud-390');
 for(const width of [390,1440]){await p.setViewportSize({width,height:900});await p.emulateMedia({media:'print'});assert.equal(await p.locator('#cvpaper').isVisible(),true);assert.equal(await p.locator('.form-col').isVisible(),false);assert.equal(await p.locator('.ds-edge__balk').isVisible(),false);assert.equal(await p.locator('#cvpaper').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(255, 255, 255)');await p.emulateMedia({media:'screen'});}await p.setViewportSize({width:390,height:900});
 await p.evaluate(()=>{window.print=()=>{window.printAangeroepen=true;};});await openActie(p,'CV printen of als PDF bewaren');assert.equal(await p.evaluate(()=>window.printAangeroepen),true);
 await p.reload();assert.equal(await p.locator('[data-f="naam"]').inputValue(),'Eigen voorbeeld');
 await weergaven(p,'foundation-cv-bewerken');
 await p.evaluate(()=>{Storage.prototype.setItem=function(k){if(k.startsWith('rtf_cv_'))throw new DOMException('Full','QuotaExceededError');};});
 await p.locator('[data-f="naam"]').fill('Nog niet bewaard');assert.match(await p.locator('#cvBewaarStatus').textContent(),/Niet bewaard/);
 p.once('dialog',d=>d.accept());await p.locator('#btnWis').click();assert.equal(await p.locator('[data-f="naam"]').inputValue(),'Nog niet bewaard');
 await p.reload();assert.equal(await p.locator('[data-f="naam"]').inputValue(),'Eigen voorbeeld');
 const key='rtf_cv_'+f.sessie.code+'_'+f.sessie.profiel.id;
 const bewaard=await p.evaluate(k=>localStorage.getItem(k),key);
 await f.land(p,'geld-later',f.srv.base);await openActie(p,'Mijn geldzaken voorbereiden');await p.locator('[data-gl-soort="cv"]').click();assert.match(await p.locator('#glRegelPaneel').textContent(),/bruikbare basis/);
 await p.goto(f.srv.base+'/apps/foundation/werk.html');await p.locator('#teJong').waitFor({state:'visible'});assert.match(await p.locator('#teJong').textContent(),/vanaf 16/);assert.equal(await p.locator('#werkkant').isVisible(),false);
 // A second profile on the same origin sees only its own draft.
 const ouderCtx=await context(f.browser,f.ouder);try{
 await ouderCtx.addInitScript(({key,bewaard})=>{if(!localStorage.getItem(key))localStorage.setItem(key,bewaard);localStorage.setItem('rtf_cv',JSON.stringify({velden:{naam:'Onbekende oude eigenaar'},werk:[],opleiding:[]}));},{key,bewaard});
 const q=await ouderCtx.newPage();await f.land(q,'cv',f.srv.base);
 assert.notEqual(await q.locator('[data-f="naam"]').inputValue(),'Eigen voorbeeld');assert.notEqual(await q.locator('[data-f="naam"]').inputValue(),'Onbekende oude eigenaar');
 await q.locator('[data-f="naam"]').fill('Eigen ouder-cv');await q.locator('[data-f="email"]').fill('ouder@example.test');await q.locator('[data-f="skills"]').fill('Plannen');await q.goto(f.srv.base+'/apps/foundation/werk.html');await q.waitForFunction(()=>document.querySelector('#cvStatus')?.textContent.includes('Eigen ouder-cv'));await f.land(q,'cv',f.srv.base);q.once('dialog',d=>d.accept());await q.locator('#btnWis').click();await q.waitForLoadState('load');
 assert.equal(await q.evaluate(k=>localStorage.getItem(k),key),bewaard);
 }finally{await ouderCtx.close();}
 }finally{await ctx.close();}
});

test('Begroting DS: rekenen, posten wijzigen, spaartijd en heropenen zonder bewaarclaim',{skip:f.skip,timeout:90000},async()=>{
 await f.bezoek('budget',async p=>{
 await openActie(p,'Inkomsten aanpassen');assert.equal(await p.locator('#in input').first().evaluate(e=>e===document.activeElement),true);
 await p.locator('#in input[type="number"]').fill('300');await p.locator('#uit input[type="number"]').nth(0).fill('40');await p.locator('#uit input[type="number"]').nth(1).fill('50');
 assert.match(await p.locator('#over').textContent(),/210,00/);assert.match(await p.locator('#totUit').textContent(),/90,00/);
 await openActie(p,'Spaartijd berekenen');await p.locator('#doelnaam').fill('Fiets');await p.locator('#doelbedrag').fill('520');assert.match(await p.locator('#doeluit').textContent(),/2 maanden/);
 await p.locator('#uitknoppen button').filter({hasText:'+ kleding'}).click();await p.locator('#uit input[type="number"]').nth(2).fill('400');assert.match(await p.locator('#over').textContent(),/- 190,00/);
 await p.locator('#uit .weg').last().click();assert.match(await p.locator('#over').textContent(),/210,00/);
 await weergaven(p,'foundation-maandbegroting');await p.setViewportSize({width:390,height:900});await p.locator('#verdeling').scrollIntoViewIfNeeded();await beeld(p,'foundation-begroting-uitkomst-390');
 await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='32px');const uit=await p.evaluate(()=>[...document.querySelectorAll('body *')].filter(e=>e.checkVisibility()).map(e=>({tag:e.tagName,id:e.id,c:e.className,w:e.getBoundingClientRect().width,x:e.getBoundingClientRect().x,r:e.getBoundingClientRect().right})).filter(e=>e.r>391||e.x<0));assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=391),true,JSON.stringify(uit));await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
 await p.reload();assert.equal(await p.locator('#in input[type="number"]').inputValue(),'');assert.match(await p.locator('.intro').textContent(),/niet bewaard/);
 });
});

test('Beroepen DS: echte selectie bewaren, heropenen, verwijderen en foutmelding',{skip:f.skip,timeout:90000},async()=>{
 await f.bezoek('beroepen',async p=>{
 await p.locator('#bbGrid .app').first().waitFor();
 await f.antwoord(p,'/api/rtf/beroepen/catalogus',()=>p.getByRole('textbox',{name:'Zoeken',exact:true}).fill('Lasser'));
 await p.waitForFunction(()=>{const namen=[...document.querySelectorAll('#bbGrid .app > b')];return namen.length&&namen.every(e=>/lasser/i.test(e.textContent));});
 const bewaren=()=>p.getByRole('button',{name:'Bewaren',exact:true}),weg=()=>p.getByRole('button',{name:'Niet meer bewaren',exact:true});
 const id=await bewaren().first().getAttribute('data-id');
 await f.antwoord(p,'/api/rtf/beroepen/installeer',()=>bewaren().first().click());
 await weg().first().waitFor();assert.equal(await p.locator('#bbStatus').textContent(),'Beroep bewaard.');
 await openActie(p,'Mijn bewaarde beroepen');await p.waitForFunction(()=>document.querySelectorAll('#bbGrid .app').length===1);
 assert.equal(await weg().getAttribute('data-id'),id);await weergaven(p,'foundation-beroepen-selectie');await p.setViewportSize({width:390,height:900});await p.locator('#bbGrid').scrollIntoViewIfNeeded();await beeld(p,'foundation-beroepen-inhoud-390');
 await p.reload();await p.locator('#bbGrid .app').first().waitFor();await openActie(p,'Mijn bewaarde beroepen');await weg().waitFor();
 await p.route('**/api/rtf/beroepen/weg',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Verwijderen tijdelijk niet bereikbaar'})}));
 await weg().click();await p.waitForFunction(()=>document.querySelector('#bbStatus').textContent.includes('tijdelijk'));
 assert.equal(await weg().isEnabled(),true);await p.unroute('**/api/rtf/beroepen/weg');
 const eigen={code:f.sessie.code,token:f.sessie.token};assert.equal((await post(f.srv.base,'/api/rtf/beroepen/mijn',eigen)).apps.length,1);
 await f.antwoord(p,'/api/rtf/beroepen/weg',()=>weg().click());await p.waitForFunction(()=>document.querySelectorAll('#bbGrid .app').length===0);
 await openActie(p,'Alle beroepen');await f.antwoord(p,'/api/rtf/beroepen/catalogus',()=>p.getByRole('combobox',{name:'Wereld',exact:true}).selectOption('zaken'));assert.equal(await p.locator('#bbWereld').inputValue(),'zaken');
 await p.locator('#bbZoek').fill('qqqxyz');await p.waitForFunction(()=>document.querySelector('#bbGrid .leeg'));await weergaven(p,'foundation-beroepen-leeg');
 await p.locator('#bbZoek').fill('');await p.locator('#bbGrid .app').first().waitFor();await weergaven(p,'foundation-beroepen');
 });
});
