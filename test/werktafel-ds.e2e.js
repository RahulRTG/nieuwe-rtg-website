'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fixture=require('./lib/ondernemen');
const {laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {weergaven,openActie}=require('./lib/persoonlijk-ds');
const {beeld,geenOverloop}=require('./lib/ds-toets');
const pw=laadPlaywright(),skip=geenBrowser(pw);let f,browser;
test.before(async()=>{if(skip)return;f=await fixture();browser=await pw.chromium.launch(browserOpties(pw));});
test.after(async()=>{if(browser)await browser.close();if(f)await f.sluit();});
async function bezoek(sessie,werk){const c=await browser.newContext({viewport:{width:390,height:900},serviceWorkers:'block',reducedMotion:'reduce'});try{await c.addInitScript(s=>{if(s)localStorage.setItem('rtg_werk_sessie',JSON.stringify(s));localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},sessie);const p=await c.newPage(),fouten=[];p.setDefaultTimeout(15000);letOpFouten(p,fouten);await p.goto(f.base+'/apps/werk.html');await p.waitForFunction(()=>window.RTGDs?.weergave);await werk(p);assert.deepEqual(fouten,[]);}finally{await c.close();}}
test('WorkOS: toegang, overzicht en alle moduleweergaven delen de DS',{skip,timeout:240000},async()=>{
 await bezoek(null,async p=>{await p.locator('#inlog').waitFor();await weergaven(p,'werktafel-toegang');assert.equal(await p.locator('#inhoud').isVisible(),false);});
 await bezoek(f.eigenaar.context,async p=>{await p.locator('#inhoud').waitFor();await p.locator('#wWie').filter({hasText:'Ondernemer'}).waitFor();await weergaven(p,'werktafel-overzicht');await p.locator('[data-wk=projecten]').click();await p.locator('#mKeuze').waitFor();await p.locator('#wkDagTab').click();await p.locator('#vStart').waitFor();await p.locator('#wkContextTab').click();await p.locator('#vModules').waitFor();
  for(const module of ['projecten','kennis','klanten','service','bouw','it','recht','besluit','uitgaven','financien','continuiteit','ondernemen']){await p.locator('#mKeuze').selectOption(module);await p.waitForFunction(id=>{const m=RTGWerkModules.MODULES[id],l=document.getElementById('mLijst');return m&&document.getElementById('mTitel').textContent===m.titel&&l.textContent.trim()&&!/laden(?:…|\.{3})\s*$/i.test(l.textContent.trim());},module);await weergaven(p,'werktafel-'+module);}
  await p.setViewportSize({width:390,height:900});await p.locator('#mKeuze').selectOption('projecten');await p.locator('#a_h0_naam').waitFor();let writes=0;p.on('request',r=>{if(r.url().includes('/handeling/doe')||r.url().includes('/project/maak'))writes++;});await openActie(p,'Nieuw project voorbereiden');assert.equal(await p.locator('#a_h0_naam').evaluate(e=>e===document.activeElement),true);assert.equal(writes,0);await p.locator('#a_h0_naam').fill('Ontwerpwerkruimte');const opgeslagen=p.waitForResponse(r=>r.url().endsWith('/api/bedrijf/project/maak'));await p.locator('#mActie [data-doe="0"]').click();assert.equal((await opgeslagen).status(),200);assert.equal(writes,1);await p.reload();await p.locator('#wWie').filter({hasText:'Ondernemer'}).waitFor();await p.locator('[data-wk=projecten]').click();await p.locator('#mLijst').getByText('Ontwerpwerkruimte',{exact:true}).waitFor();await openActie(p,'Opdracht voorbereiden');await p.locator('#wkRahulInput').waitFor();await p.waitForFunction(()=>document.activeElement?.id==='wkRahulInput');assert.equal(writes,1);await beeld(p,'werktafel-opdracht-390');await p.keyboard.press('Escape');assert.equal(await p.locator('.wk-rahul').isVisible(),false);
 });
});
test('WorkOS: personeel, instellingen en Edge-inzage blijven bij de bron',{skip,timeout:180000},()=>bezoek(f.eigenaar.context,async p=>{
 await p.locator('#wWie').filter({hasText:'Ondernemer'}).waitFor();await p.locator('[data-wk=people]').click();await p.locator('#wkOnboarding').getByRole('heading',{name:'Ondernemer',exact:true}).waitFor();
 for(const paneel of ['journey','worlds','authority','growth']){await p.locator('[data-human='+paneel+']').click();await weergaven(p,'werktafel-personeel-'+paneel);}
 await p.locator('[data-wk=settings]').click();await p.locator('#vStatus').waitFor();await weergaven(p,'werktafel-instellingen');await p.setViewportSize({width:390,height:900});await openActie(p,'Bedrijfsactiviteiten bekijken');await p.locator('[data-bedrijfsprofiel-uit]').filter({hasText:/./}).waitFor();await beeld(p,'werktafel-activiteiten-390');await p.evaluate(()=>document.documentElement.style.fontSize='32px');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');await p.locator('#inlogUit').click();await p.locator('#inlog').waitFor();assert.equal(await p.locator('#inhoud').isVisible(),false);
}));
test('WorkOS: schermkeuze blijft gelijk via bank, keuzelijst, bovenbalk en dossier', {skip,timeout:120000},()=>bezoek(f.eigenaar.context,async p=>{
 await p.locator('#wWie').filter({hasText:'Ondernemer'}).waitFor();
 async function stand(id,naam,paneel){
  await p.locator('#'+paneel).waitFor();
  assert.equal(await p.locator('#wkContextTab').textContent(),naam);
  assert.equal(await p.locator('#wkDagTab').getAttribute('aria-pressed'),'false');
  assert.equal(await p.locator('#wkContextTab').getAttribute('aria-pressed'),'true');
  const bank=p.locator('[data-wk="'+id+'"]');
  assert.equal(await p.locator('[data-wk][aria-current=page]').count(),await bank.count());
  if(await bank.count())assert.equal(await bank.getAttribute('aria-current'),'page');
  assert.equal(await p.locator('#vStart:visible,#vModules:visible,#vPeople:visible,#vStatus:visible').count(),1);
 }
 await p.locator('[data-wk=projecten]').click();
 for(const id of ['kennis','klanten','service','bouw','it','recht','besluit','uitgaven','financien','continuiteit','ondernemen']){
  await p.locator('#mKeuze').selectOption(id);
  const naam=await p.locator('#mKeuze option:checked').textContent();
  await stand(id,naam,'vModules');
  await p.locator('#wkDagTab').click();await p.locator('#vStart').waitFor();
  assert.equal(await p.locator('[data-wk=start]').getAttribute('aria-current'),'page');
  assert.equal(await p.locator('#wkDagTab').getAttribute('aria-pressed'),'true');
  await p.locator('#wkContextTab').click();await stand(id,naam,'vModules');
 }
 for(const [id,naam,paneel] of [['people','Personeel','vPeople'],['settings','Instellingen','vStatus']]){
  await p.locator('[data-wk='+id+']').click();await stand(id,naam,paneel);
  assert.equal(await p.locator('#tabModules').getAttribute('aria-selected'),'false');
  await p.locator('#wkContextTab').click();await stand(id,naam,paneel);
  await p.locator('#wkDagTab').click();await p.locator('#vStart').waitFor();
  await p.locator('#wkContextTab').click();await stand(id,naam,paneel);
 }
 await p.evaluate(()=>{location.hash='dossier=project:ONTBREEKT';});
 await p.locator('#mTitel').filter({hasText:'Dossier niet beschikbaar'}).waitFor();
 await stand('dossier','Dossier','vModules');
 await p.locator('#wkDagTab').click();await p.locator('#vStart').waitFor();
 await p.locator('#wkContextTab').click();await stand('dossier','Dossier','vModules');
 await p.locator('#mTitel').filter({hasText:'Dossier niet beschikbaar'}).waitFor();
 await p.locator('#mKeuze').selectOption('projecten');await stand('projecten','Projecten en taken','vModules');
 await openActie(p,'Nieuw project voorbereiden');
 assert.equal(await p.locator('#a_h0_naam').evaluate(e=>e===document.activeElement),true);
 await p.locator('#inlogUit').click();await p.locator('#inlog').waitFor();
 assert.equal(await p.locator('#wkContextTab').textContent(),'Projecten en taken');
}));
