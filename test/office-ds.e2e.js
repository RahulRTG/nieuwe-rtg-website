/* Eén huisstijl voor het werkmoment, dossiers, beoordeling en zes echte editors. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stopHard,maakBetaaldRtgTestaccount,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {weergaven,openActie}=require('./lib/persoonlijk-ds');
const {geenOverloop,beeld}=require('./lib/ds-toets');
const pw=laadPlaywright();
test('Office DS: zes editors, dossier, menselijke beoordeling, fout en herstel',{skip:geenBrowser(pw),timeout:300000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'office-ds-'));
 const srv=await startServer({env:{SMTP_URL:'',RTG_DATA_DIR:dir,RTG_AI_UIT:'1'}});
 const browser=await pw.chromium.launch(browserOpties(pw));
 try {
  const post=async(p,b,t)=>(await fetch(srv.base+'/api/'+p,{method:'POST',headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:JSON.stringify(b||{})})).json();
  const user=await post('auth/register',{name:'Office DS',email:'office-ds@example.test',password:'geheim123',geboortedatum:'1980-03-03'});
  assert.ok(user.token);maakBetaaldRtgTestaccount(dir,'office-ds@example.test');
  const api=(p,b)=>post('kantoorpakket/'+p,b,user.token);
  const ctx=await browser.newContext({viewport:{width:390,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
  await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_cookieinfo_v1','1');localStorage.setItem('rtg_lang','nl');},user.token);
  const p=await ctx.newPage(),errors=[];p.setDefaultTimeout(15000);letOpFouten(p,errors);
  await p.goto(srv.base+'/apps/office.html');await p.getByText('Nog geen document nodig.',{exact:true}).waitFor();
  await weergaven(p,'office-werkmoment');
  await p.locator('[data-rtd-diep="lijst"]').first().click();
  await weergaven(p,'office-documenten');
  for(const [knop,vlak,soort] of [['nieuwTekst','tekst','tekst'],['nieuwBlad','bladWrap','blad'],['nieuwPres','presWrap','presentatie'],['nieuwFormulier','formWrap','formulier'],['nieuwSchets','schetsWrap','schets'],['nieuwBord','bordWrap','bord']]){
   await p.locator('#'+knop).click();await p.locator('#editor.aan').waitFor();await p.locator('#'+vlak).waitFor();
   await p.locator('#titel').fill('DS '+soort);
   if(soort==='tekst')await p.locator('#tekst').fill('Een echt bewaard werkdocument met ruimte voor menselijke beoordeling.');
   for(const ander of ['tekst','bladWrap','presWrap','formWrap','schetsWrap','bordWrap'].filter(x=>x!==vlak)) assert.equal(await p.locator('#'+ander).isVisible(),false,ander+' verborgen bij '+soort);
   assert.equal(await p.locator('#formBalk').isVisible(),soort==='blad');
   assert.equal(await p.locator('#presBtn').isVisible(),soort==='presentatie');
   await weergaven(p,'office-'+soort);
   if(soort==='tekst'){
    await p.emulateMedia({media:'print'});
    await p.evaluate(()=>{window.print=()=>{};document.getElementById('printBtn').click();});
    const papier=await p.locator('#tekst').evaluate(e=>{const s=getComputedStyle(e);return [s.backgroundColor,s.color]});
    assert.deepEqual(papier,['rgb(255, 255, 255)','rgb(12, 12, 11)'],'afdruk blijft zwart op wit in bordeaux');
    await p.evaluate(()=>dispatchEvent(new Event('afterprint')));await p.emulateMedia({media:'screen'});
   }
   if(soort==='schets')assert.equal(await p.locator('#schetsWrap svg').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(255, 255, 255)','auteurslijnen blijven zichtbaar op wit tekenpapier');
   // Edge opens source-owned workflow, never approves on navigation.
   await openActie(p,'Bekijk documentstatus');await p.locator('#faseScrim[open]').waitFor();
   assert.equal(await p.evaluate(()=>document.activeElement.closest('dialog')?.id),'faseScrim');
   await geenOverloop(p);await p.keyboard.press('Escape');await p.locator('#faseScrim[open]').waitFor({state:'hidden'});
   if(soort==='tekst'){
    await openActie(p,'Meer documentacties');await openActie(p,'Delen voorbereiden');await p.locator('#deelScrim[open]').waitFor();
    assert.equal(await p.evaluate(()=>document.activeElement.closest('dialog')?.id),'deelScrim');
    await p.keyboard.press('Escape');await p.locator('#deelScrim[open]').waitFor({state:'hidden'});
   }
   await p.locator('#editTerug').click();await p.locator('#lijst').waitFor();
   const doc=(await api('mijn')).docs.find(x=>x.titel==='DS '+soort);assert.ok(doc,soort+' werkelijk bewaard');assert.equal(doc.fase,'concept');
  }
  await p.reload();await p.locator('#rtdFocus [data-rtd-dossier]').waitFor();
  const docs=(await api('mijn')).docs;assert.equal(docs.length,6);
  const tekst=docs.find(x=>x.soort==='tekst');
  // An older successful read cannot replace the selected newer dossier.
  let vrijOud, gehouden=false;
  const wachtOud=new Promise(r=>{vrijOud=r});
  await p.route('**/api/kantoorpakket/open',async route=>{
   if(gehouden||route.request().postDataJSON().id!==tekst.id)return route.continue();
   gehouden=true;const response=await route.fetch();await p.evaluate(()=>window.dossierWacht=true);
   await wachtOud;await route.fulfill({response});
  });
  try {
   await p.evaluate(id=>{window.oudDossier=RTGDocs.dossier(id)},tekst.id);
   await p.waitForFunction(()=>window.dossierWacht);
   const ander=docs.find(x=>x.id!==tekst.id);
   await p.evaluate(id=>RTGDocs.dossier(id),ander.id);
   vrijOud();await p.evaluate(()=>window.oudDossier);
   assert.equal(await p.evaluate(()=>RTGDocsDossier.actueel().doc.id),ander.id);
   assert.equal(await p.locator('.rtd-papier h2').textContent(),ander.titel);
  } finally {vrijOud();await p.unroute('**/api/kantoorpakket/open');}
  await p.evaluate(id=>RTGDocs.dossier(id),tekst.id);await p.locator('.rtd-papier h2').waitFor();
  assert.equal(await p.locator('.rtd-papier h2').textContent(),'DS tekst');
  assert.match(await p.locator('.rtd-papier').textContent(),/echt bewaard werkdocument/);
  await weergaven(p,'office-dossier');
  await p.locator('.rtd-dossieracties [data-rtd-open="besluit"]').click();
  await weergaven(p,'office-besluit');
  assert.equal((await api('open',{id:tekst.id})).werkstroom.fase,'concept','beoordeling bekijken is geen besluit');
  // Failed history must not be presented as zero versions or leave stale approval context.
  await p.route('**/api/kantoorpakket/versies',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Versiehistorie tijdelijk onbereikbaar'})}));
  await p.evaluate(id=>RTGDocs.dossier(id),tekst.id);await p.getByText('Dossier niet beschikbaar.',{exact:true}).waitFor();
  assert.equal(await p.evaluate(()=>RTGDocsDossier.actueel()),null);
  await p.locator('.rtd-nav [data-rtd-open="besluit"]').click();await p.getByText('Nog geen dossier gekozen.',{exact:true}).waitFor();
  assert.equal(await p.locator('[data-rtd-vraag]').count(),0);
  await p.unroute('**/api/kantoorpakket/versies');
  await p.route('**/api/kantoorpakket/mijn',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'De documentdienst is tijdelijk onbereikbaar.'})}));
  await p.evaluate(()=>RTGDocs.voorzijde());await p.locator('.rtd-nav [data-rtd-open="nodig"]').click();await p.getByText('Documenten niet beschikbaar.',{exact:true}).waitFor();
  assert.equal(await p.getByText('Nog geen document nodig.',{exact:true}).count(),0);
  assert.equal(await p.locator('#rtdDaarna [data-rtd-dossier]').count(),0);
  await p.unroute('**/api/kantoorpakket/mijn');await openActie(p,'Probeer documenten opnieuw');await p.locator('#rtdFocus [data-rtd-dossier]').waitFor();
  await p.evaluate(id=>RTGDocs.dossier(id),tekst.id);await p.locator('.rtd-papier h2').waitFor();
  await p.locator('.rtd-dossieracties [data-rtd-open="besluit"]').click();
  await p.locator('[data-rtd-vraag]').click();await p.waitForFunction(()=>document.querySelector('.rtd-besluitkop p')?.textContent.includes('Ter beoordeling'));
  assert.equal((await api('open',{id:tekst.id})).werkstroom.fase,'beoordeling');
  await p.reload();await p.locator('#rtdFocus [data-rtd-dossier]').waitFor();assert.match(await p.locator('#rtdFocus').textContent(),/Ter beoordeling/);
  await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await beeld(p,'office-grote-tekst');
  assert.deepEqual(errors,[]);
 } finally {await browser.close();await stopHard(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
