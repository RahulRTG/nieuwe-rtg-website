/* Acht loketten: dezelfde Edge, afzonderlijke bronregistraties en bevoegdheden. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten,maakBetaaldRtgTestaccount}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop}=require('./lib/ds-toets');
const pw=laadPlaywright();
test('Overheid DS: acht loketten, contextuele voorbereiding, bronopslag en onbekende status',{skip:geenBrowser(pw),timeout:180000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-overheid-ds-'));
 const srv=await startServer({env:{RTG_DATA_DIR:dir,SMTP_URL:'',RTG_AI_UIT:'1'}});let browser;
 const post=async(p,b,t)=>{const r=await fetch(srv.base+p,{method:'POST',headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:JSON.stringify(b||{})});assert.equal(r.status,200,p);return r.json();};
 try{
 const email='loket@example.test';const lid=await post('/api/auth/register',{name:'Inwoner',email,phone:'0612345678',password:'geheim123',geboortedatum:'1990-01-01',tier:'rtg',pasApp:'rtg'});maakBetaaldRtgTestaccount(dir,email);
 browser=await pw.chromium.launch(browserOpties(pw));const p=await browser.newPage({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'}),errors=[];
 letOpFouten(p,errors);await p.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_cookieinfo_v1','1');localStorage.setItem('rtg_lang','nl');},lid.token);
 let writes=0;p.on('request',r=>{if(/\/api\/overheid\/(aangifte|toeslag|rijbewijs\/verleng|voertuig\/(registreer|schors)|kvk\/inschrijven|uitkering|bezwaar|subsidie|waterschap\/betaal|aanslag\/betaal|water\/meld|stem|bericht\/gelezen)$/.test(r.url()))writes++;});
 const zoom=async()=>{await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');};
 await p.goto(srv.base+'/apps/overheid.html');await p.locator('#tabs .tab').first().waitFor();
 for(const [tab,label,prep,id] of [['box','Berichtenbox','Berichten bekijken','boxLijst'],['belasting','Belasting','Aangifte voorbereiden','ibInkomen'],['rdw','RDW','Kenteken controleren voorbereiden','chkKenteken'],['kvk','Onderneming','Inschrijving voorbereiden','kvNaam'],['sociaal','Sociaal','Aanvraag voorbereiden','szToe'],['prov','Provincie','Subsidie voorbereiden','sbProject'],['water','Waterschap','Watermelding voorbereiden','wmTekst'],['stem','Stemmen','Bekendmakingen bekijken','bekLijst']]){
  await openActie(p,label);assert.equal(await p.locator('#tabs [data-t="'+tab+'"]').getAttribute('aria-pressed'),'true');
  assert.equal(await p.locator('#tabs [data-t="'+tab+'"]').evaluate(e=>{const r=e.getBoundingClientRect(),p=e.parentElement.getBoundingClientRect();return r.left>=p.left-1&&r.right<=p.right+1;}),true,'Actieve tab blijft zichtbaar');
  await weergaven(p,'overheid-'+tab);await zoom();await openActie(p,prep);assert.equal(await p.locator('#'+id).evaluate(e=>e===document.activeElement),true);
 }
 assert.equal(writes,0,'Navigatie en voorbereiding voeren niet uit');
 await openActie(p,'Waterschap');await openActie(p,'Watermelding voorbereiden');await p.locator('#wmTekst').fill('Ondergelopen fietstunnel na de bui');await p.locator('#wmLoc').fill('Havenstraat');
 const reply=p.waitForResponse(r=>r.url().endsWith('/api/overheid/water/meld'));await p.locator('#wmGo').click();const saved=await (await reply).json();assert.ok(saved.melding.ref);
 await p.locator('#wmMijn').getByText('Ondergelopen fietstunnel na de bui · Havenstraat',{exact:true}).waitFor();assert.equal(writes,1);
 assert.ok((await post('/api/overheid/water/meldingen/mijn',{},lid.token)).meldingen.some(x=>x.ref===saved.melding.ref));
 await p.reload();await openActie(p,'Waterschap');await p.locator('#wmMijn').getByText('Ondergelopen fietstunnel na de bui · Havenstraat',{exact:true}).waitFor();assert.equal(writes,1,'Heropenen verstuurt niet opnieuw');
 await p.route('**/api/overheid/water/meld',r=>r.fulfill({status:200,contentType:'application/json',body:'{}'}));await p.locator('#wmTekst').fill('Deze ontvangst is onzeker');await p.locator('#wmGo').click();await p.waitForFunction(()=>document.querySelector('#melding').textContent.includes('nog niet bevestigd'));assert.equal(await p.locator('#wmTekst').inputValue(),'Deze ontvangst is onzeker');await p.unroute('**/api/overheid/water/meld');
 await p.route('**/api/overheid/water/meldingen/mijn',r=>r.fulfill({status:200,contentType:'application/json',body:'{}'}));await openActie(p,'Waterschap');await p.waitForFunction(()=>document.querySelector('#wmMijn').textContent.includes('niet worden gecontroleerd'));assert.doesNotMatch(await p.locator('#wmMijn').textContent(),/Nog geen/);
 await p.route('**/api/overheid/verkiezing',async r=>{const answer=await r.fetch(),d=await answer.json();assert.ok(d.verkiezing);delete d.verkiezing.stemrecht;await r.fulfill({response:answer,json:d});});await openActie(p,'Stemmen');await p.getByText('Uw stemrecht kan momenteel niet worden gecontroleerd.',{exact:true}).waitFor();assert.equal(await p.locator('#stemKaart [data-stem]').count(),0);assert.equal(writes,2);
 const guest=await browser.newPage({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});letOpFouten(guest,errors);await guest.goto(srv.base+'/apps/overheid.html');await guest.getByRole('heading',{name:'Inloggen met RTG iD',exact:true}).waitFor();await weergaven(guest,'overheid-toegang');assert.equal(await guest.locator('#rahulFab').isVisible(),false);assert.equal(await guest.locator('[data-burgerrecht-doel]').count(),0);
 const codeReply=guest.waitForResponse(r=>r.url().endsWith('/api/rtgid/start'));await guest.locator('#idStart').click();const koppeling=await (await codeReply).json();assert.ok(koppeling.code);assert.ok((await (await codeReply).request().postDataJSON()).idem.length>=16);await guest.locator('#idFlow').waitFor();assert.equal(await guest.locator('#idCode').textContent(),koppeling.code);await weergaven(guest,'overheid-koppelcode');
 await guest.route('**/api/rtgid/status',r=>r.fulfill({status:200,contentType:'application/json',body:'{}'}));await guest.waitForFunction(()=>document.querySelector('#idStand').textContent.includes('niet worden gecontroleerd'));assert.equal(await guest.locator('#idKlaar').isVisible(),false);
 await guest.close();assert.deepEqual(errors,[]);
 }finally{if(browser)await browser.close();await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
