/* Het servicebord gebruikt dezelfde Edge zonder een tweede communicatie-owner. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten,kantoorAlsPersoon}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop}=require('./lib/ds-toets');
const pw=laadPlaywright();
test('Service DS: zes werkbladen en zaakdossier, voorbereiding zonder bericht of bevoegdheidswijziging',{skip:geenBrowser(pw),timeout:180000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-service-ds-'));
 const srv=await startServer({env:{RTG_DATA_DIR:dir,SMTP_URL:'',RTG_AI_UIT:'1'}});let browser;
 const post=async(p,b,t)=>{const r=await fetch(srv.base+p,{method:'POST',headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:JSON.stringify(b||{})});assert.equal(r.status,200,p);return r.json();};
 try{
 const lid=await post('/api/auth/register',{name:'Service melder',email:'service-ds@example.test',phone:'0612345678',password:'geheim123',geboortedatum:'1990-01-01',tier:'rtg',pasApp:'rtg'});
 await post('/api/service/open',{onderwerp:'betaling',titel:'Mijn uitbetaling ontbreekt',impact:'zwaar',geld:'flink'},lid.token);
 const token=await kantoorAlsPersoon(srv.base);
 browser=await pw.chromium.launch(browserOpties(pw));const p=await browser.newPage({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'}),errors=[];
 letOpFouten(p,errors);await p.addInitScript(t=>{localStorage.setItem('rtg_office_token',t);localStorage.setItem('rtg_cookieinfo_v1','1');localStorage.setItem('rtg_lang','nl');},token);
 const calls=[];p.on('request',r=>{if(r.url().includes('/api/office/service/'))calls.push(new URL(r.url()).pathname);});
 const zoom=async()=>{await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');};
 await p.goto(srv.base+'/apps/service.html');await p.locator('tbody tr[data-id]').waitFor();await weergaven(p,'service-wachtrij');await zoom();
 for(const label of ['Patronen','Foutsignalen','Kwaliteit','Ingangen','Bellen']){
  await openActie(p,label);await p.locator('#main .tabs [aria-current="true"]').getByText(label,{exact:true}).waitFor();await weergaven(p,'service-'+label.toLowerCase());await zoom();await openActie(p,'Wachtrij');await p.locator('tbody tr[data-id]').waitFor();
 }
 await p.locator('tbody .service-zaak').first().focus();await p.keyboard.press('Enter');await p.locator('#aTekst').waitFor();await weergaven(p,'service-zaak');await zoom();
 await openActie(p,'Antwoord voorbereiden');assert.equal(await p.locator('#aTekst').evaluate(e=>e===document.activeElement),true);assert.equal(await p.locator('#aTekst').inputValue(),'');
 const read=new Set(['wachtrij','patronen','foutsignalen','kwaliteit','kanalen','gesprekken','zaak']);assert.deepEqual(calls.filter(u=>!read.has(u.split('/').pop())),[],'Edge heeft uitsluitend brongegevens gelezen');
 await openActie(p,'Terug naar de wachtrij');await p.locator('tbody tr[data-id]').waitFor();assert.equal(await p.locator('[data-burgerrecht-doel="aTekst"]').count(),0,'Geen oude dossieractie op de wachtrij');
 const guest=await browser.newPage({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});letOpFouten(guest,errors);await guest.goto(srv.base+'/apps/service.html');await guest.getByRole('heading',{name:'Kantoor-inlog',exact:true}).waitFor();await weergaven(guest,'service-toegang');assert.equal(await guest.locator('tbody tr[data-id]').count(),0);assert.equal(await guest.locator('#aTekst').count(),0);await guest.close();assert.deepEqual(errors,[]);
 }finally{if(browser)await browser.close();await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
