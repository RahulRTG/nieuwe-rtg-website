/* Gezinsdag: echte mutaties, lokale opslag en status zonder GPS. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,keurLidGoed}=require('./helper');
const {registreerGratis}=require('../scripts/lib/gratisaccount');
const {post,context}=require('./lib/foundation-kind-browser');
const {paneel}=require('./lib/foundation-kind-browser');
const {alleenDs}=require('./lib/ds-toets');
async function land(p,n,base){await p.goto(base+'/apps/foundation/'+n+'.html');await p.waitForFunction(()=>window.Sessie?.actief()&&!document.documentElement.classList.contains('rtf-toegang-dicht'));await p.locator('.ds-edge__balk').waitFor({state:'attached'});await alleenDs(p);}
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const pw=laadPlaywright(),skip=geenBrowser(pw);
const schermen={thuis:'/apps/foundation/samen-thuis.html',ritme:'/apps/foundation/gezondheid-welzijn.html',veilig:'/apps/foundation/veilig-vertrouwd.html'};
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


async function gezinGet(pad){const r=await fetch(srv.base+'/api/foundation/gezin/'+ouder.code+'/'+pad,{headers:{Authorization:'Bearer '+ouder.token}});assert.equal(r.status,200);return r.json();}
async function thuis(p,s){await land(p,'samen-thuis',srv.base);await p.waitForFunction(()=>document.querySelectorAll('#stWie option').length>1);await openActie(p,'Gezinsafspraak voorbereiden');}
test('Samen Thuis DS: taak en agenda, hulpbericht, gedeeltelijke fout en kinderrechten',{skip,timeout:90000},async()=>{
 const ctx=await context(browser,ouder);try{const p=await ctx.newPage();await thuis(p);
 await p.locator('#stWat').fill('Samen de tafel dekken');
 await antwoord(p,'/api/foundation/gezin/agenda',()=>openActie(p,'Zet op onze dag'));
 await p.waitForFunction(()=>!document.querySelector('#stBewaar').disabled);
 assert.ok((await gezinGet('klussen')).klussen.some(x=>x.titel==='Samen de tafel dekken'));
 assert.match(await p.locator('#stBevestiging').textContent(),/Klusjes en op de gezamenlijke dag/);
 await weergaven(p,'foundation-samen-thuis-regelen');
 await p.locator('[data-st-soort="hulp"]').click();await p.locator('#stWat').fill('Wie kan mij helpen met de tuin?');
 await antwoord(p,'/api/foundation/gezin/bericht',()=>openActie(p,'Vraag hulp aan gezin'));
 await p.waitForFunction(()=>!document.querySelector('#stBewaar').disabled);
 assert.match(await p.locator('#stBevestiging').textContent(),/hulpvraag/);
 await p.locator('[data-st-soort="taak"]').click();await p.locator('#stWat').fill('Alleen bij Klusjes');
 await p.route('**/api/foundation/gezin/agenda',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Dagplanning tijdelijk niet bereikbaar'})}));
 await openActie(p,'Zet op onze dag');await p.waitForFunction(()=>document.querySelector('#stBevestiging').textContent.includes('kon niet worden bijgewerkt'));
 assert.equal((await gezinGet('klussen')).klussen.filter(x=>x.titel==='Alleen bij Klusjes').length,1);
 await p.unroute('**/api/foundation/gezin/agenda');await p.reload();
 await p.waitForFunction(()=>document.querySelector('#stVandaag').textContent.includes('Samen de tafel dekken'));
 await weergaven(p,'foundation-samen-thuis');await p.locator('[data-st-tab="gezin"]').click();await weergaven(p,'foundation-samen-thuis-gezin');
 }finally{await ctx.close();}
 await bezoek('thuis',async p=>{await p.waitForFunction(()=>document.querySelectorAll('#stWie option').length>1);await openActie(p,'Gezinsafspraak voorbereiden');await p.locator('#stWat').fill('Kind verdeelt niet');await openActie(p,'Zet op onze dag');await p.waitForFunction(()=>document.querySelector('#stFout').textContent.includes('ouder of beheerder'));assert.equal((await gezinGet('klussen')).klussen.some(x=>x.titel==='Kind verdeelt niet'),false);});
});
test('Welzijn DS: lokaal bewaren, heropenen, opslagfout en profielscheiding',{skip,timeout:90000},async()=>{
 let opgeslagen;const ctx=await context(browser,ouder);try{const p=await ctx.newPage();await land(p,'gezondheid-welzijn',srv.base);
 await openActie(p,'Mijn ritme aanpassen');await p.locator('#gwSlaap').fill('7,5');await p.locator('#gwRust').fill('<b>Even wandelen</b>');
 await openActie(p,'Ritme op dit toestel bewaren');assert.match(await p.locator('#gwRitmeFout').textContent(),/is op dit toestel bewaard/);
 assert.match(await p.locator('#gwRitmeKaarten').textContent(),/<b>Even wandelen<\/b>/);
 assert.equal(await p.locator('#gwRitmeKaarten b b').count(),0);
 await weergaven(p,'foundation-welzijn-ritme');await p.reload();await openActie(p,'Mijn ritme aanpassen');assert.equal(await p.locator('#gwSlaap').inputValue(),'7.5');
 await p.locator('#gwSlaap').fill('25');await openActie(p,'Ritme op dit toestel bewaren');assert.match(await p.locator('#gwRitmeFout').textContent(),/0 tot 24/);
 await p.evaluate(()=>{window.herstelOpslag=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k.startsWith('rtf_gezondheid_ritme_'))throw new DOMException('Full','QuotaExceededError');return window.herstelOpslag.call(this,k,v);};});
 await p.locator('#gwSlaap').fill('8');await openActie(p,'Ritme op dit toestel bewaren');assert.match(await p.locator('#gwRitmeFout').textContent(),/Niet bewaard/);
 await p.locator('[data-gw-tab="vandaag"]').click();await p.locator('[data-gw-gevoel="goed"]').click();assert.match(await p.locator('#gwGevoelStatus').textContent(),/Niet onthouden/);
 await p.evaluate(()=>Storage.prototype.setItem=window.herstelOpslag);await p.locator('[data-gw-gevoel="goed"]').click();assert.equal(await p.locator('[data-gw-gevoel="goed"]').getAttribute('aria-checked'),'true');
 await weergaven(p,'foundation-welzijn');await p.locator('[data-gw-tab="zorg"]').click();await weergaven(p,'foundation-welzijn-zorg');await p.locator('[data-gw-tab=regelen]').click();await weergaven(p,'foundation-welzijn-regelen');
 opgeslagen=await p.evaluate(()=>Object.fromEntries(Object.entries(localStorage).filter(([k])=>k.startsWith('rtf_gezondheid_ritme_'))));assert.equal(Object.keys(opgeslagen).length,1);
 }finally{await ctx.close();}
 const kind=await context(browser,sessie);try{await kind.addInitScript(data=>{for(const [k,v] of Object.entries(data))localStorage.setItem(k,v);},opgeslagen);const p=await kind.newPage();await land(p,'gezondheid-welzijn',srv.base);await openActie(p,'Mijn ritme aanpassen');assert.equal(await p.locator('#gwSlaap').inputValue(),'');}finally{await kind.close();}
});
test('Veilig DS: status alleen na keuze, zonder coordinaten, heropenen en weigering',{skip,timeout:90000},async()=>{
 const ctx=await context(browser,ouder);try{const p=await ctx.newPage();let writes=0,body;
 p.on('request',r=>{if(r.url().endsWith('/api/foundation/gezin/locatie')){writes++;body=r.postDataJSON();}});
 await land(p,'veilig-vertrouwd',srv.base);await openActie(p,'Passende hulp bekijken');assert.equal(writes,0);assert.equal(await p.locator('a[href="tel:112"]').isVisible(),true);await weergaven(p,'foundation-veilig-hulp');
 await p.locator('[data-vv-tab="vandaag"]').click();await antwoord(p,'/api/foundation/gezin/locatie',()=>openActie(p,'Onderweg delen met mijn gezin'));
 await p.waitForFunction(()=>document.querySelector('#vvStatusMelding').textContent.includes('Uw precieze locatie is niet gedeeld'));
 assert.equal(writes,1);assert.equal(body.status,'onderweg');assert.equal(body.lat,undefined);assert.equal(body.lon,undefined);
 await p.reload();await p.waitForFunction(()=>document.querySelector('#vvLocaties').textContent.includes('onderweg'));assert.equal(writes,1);await weergaven(p,'foundation-veilig');
 await openActie(p,'Mijn vertrouwde kring bekijken');await weergaven(p,'foundation-veilig-kring');await p.locator('[data-vv-tab=regelen]').click();await weergaven(p,'foundation-veilig-regelen');
 await p.locator('[data-vv-tab="vandaag"]').click();await p.route('**/api/foundation/gezin/locatie',r=>r.fulfill({status:403,contentType:'application/json',body:JSON.stringify({error:'Toestemming ingetrokken'})}));
 await openActie(p,'Veilig thuis delen met mijn gezin');await p.waitForFunction(()=>document.querySelector('#vvStatusMelding').textContent.includes('Toestemming ingetrokken'));
 assert.ok((await gezinGet('locaties')).locaties.some(x=>x.status==='onderweg'));assert.doesNotMatch(await p.locator('#vvStatusMelding').textContent(),/ziet nu/);
 }finally{await ctx.close();}
});
