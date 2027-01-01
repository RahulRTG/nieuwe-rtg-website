/* Echte gemeente- en stadsbronnen; lokale proef, geen fysieke installatie. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten,maakBetaaldRtgTestaccount}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop}=require('./lib/ds-toets');
const pw=laadPlaywright();
test('Buitendienst: bronlijsten, ploegstatus, Edge, afmelden en annuleren',{skip:geenBrowser(pw),timeout:120000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-buitendienst-'));
 const srv=await startServer({env:{SMTP_URL:'',RTG_DATA_DIR:dir,RTG_EXTERNE_AI_UIT:'1'}}),browser=await pw.chromium.launch(browserOpties(pw));
 const post=async(p,b,t)=>{const r=await fetch(srv.base+p,{method:'POST',headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:JSON.stringify(b||{})});assert.equal(r.status,200,p);return r.json();};
 try{
 const lid=await post('/api/auth/register',{name:'Veldproef',email:'veld-ds@x.nl',password:'geheim123',geboortedatum:'1990-01-01',tier:'rtg',pasApp:'rtg'});maakBetaaldRtgTestaccount(dir,'veld-ds@x.nl');
 const melding=await post('/api/gemeente/meld',{categorie:'verlichting',tekst:'Lantaarn veldproef',locatie:'Haven'},lid.token);
 const roster=await post('/api/supplier/roster',{code:'GEMEENTE'}),mgr=roster.staff.find(x=>x.role==='manager');
 const ctx=await browser.newContext({viewport:{width:390,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
 await ctx.addInitScript(()=>localStorage.setItem('rtg_cookieinfo_v1','1'));
 const p=await ctx.newPage(),errors=[];p.setDefaultTimeout(10000);letOpFouten(p,errors);
 await p.goto(srv.base+'/apps/gemeentepda.html');await p.locator('#wie option[value="'+mgr.id+'"]').waitFor({state:'attached'});await p.locator('#wie').selectOption(String(mgr.id));await p.locator('#pin').fill('1234');await p.locator('#loginGo').click();
 const item=p.locator('[data-ref="'+melding.melding.ref+'"]');await item.waitFor();await item.locator('.upd').fill('Ploeg komt langs');await item.getByRole('button',{name:'in behandeling',exact:true}).click();await p.waitForFunction(()=>document.querySelector('.status')?.textContent==='in behandeling');
 const terug=await post('/api/gemeente/meldingen/mijn',{},lid.token);assert.equal(terug.meldingen.find(x=>x.ref===melding.melding.ref).status,'in behandeling');
 await p.getByRole('button',{name:'reiniging',exact:true}).click();await p.getByText('Geen open meldingen voor deze ploeg.',{exact:true}).waitFor();await p.getByRole('button',{name:'openbare werken',exact:true}).click();await item.waitFor();await openActie(p,'Lees de ploegmeldingen opnieuw');await item.waitFor();
 await openActie(p,'Bespreek de meldingen met Rahul');assert.equal(await p.locator('#rahulSheet').isVisible(),true);await p.locator('#rahulSluit').click();
 await weergaven(p,'gemeentepda');await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
 await p.reload();await item.waitFor();await p.locator('#wissel').click();assert.equal(await p.locator('#app').isVisible(),false);assert.equal(await p.locator('#rahulFab').isVisible(),false);assert.equal(await p.locator('#ververs').isVisible(),false);assert.equal(await p.locator('#lijst').innerText(),'');assert.equal(await p.locator('#pin').inputValue(),'');
 const owner=await post('/api/auth/login',{login:'roellie.i@gmail.com',password:'Imran',pasApp:'business'});
 await p.evaluate(t=>localStorage.setItem('rtg_office_token',t),owner.token);
 await p.goto(srv.base+'/apps/stadsdoos.html');await p.getByRole('navigation',{name:'Delen van deze app'}).getByRole('button',{name:'De vloot',exact:true}).click();await p.locator('#vLijst .klus').first().waitFor();await openActie(p,'Lees de veldgegevens opnieuw');await p.locator('#vLijst .klus').first().waitFor();
 // Annuleren schrijft geen klaarmelding.
 await p.getByRole('navigation',{name:'Delen van deze app'}).getByRole('button',{name:'Werklijst',exact:true}).click();await p.locator('#vNaam').fill('Veldproef');let writes=0;p.on('request',r=>{if(r.url().includes('/stad/werk/klaar'))writes++;});
 const klaar=p.locator('[data-klaar]').first();await klaar.waitFor();p.once('dialog',d=>d.dismiss());await klaar.click();assert.equal(writes,0);
 await weergaven(p,'stadsdoos');await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
 await p.getByRole('navigation',{name:'Delen van deze app'}).getByRole('button',{name:'De vloot',exact:true}).click();await p.route('**/api/office/stad',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Bron tijdelijk niet beschikbaar.'})}));await openActie(p,'Lees de veldgegevens opnieuw');await p.getByText('Vlootgegevens niet beschikbaar.',{exact:true}).waitFor();assert.equal(await p.locator('#vLijst .klus').count(),0);await p.unroute('**/api/office/stad');await openActie(p,'Lees de veldgegevens opnieuw');await p.locator('#vLijst .klus').first().waitFor();
 assert.deepEqual(errors,[]);await ctx.close();
 const g=await browser.newPage();await g.goto(srv.base+'/apps/stadsdoos.html');await g.locator('.rtgdeur').waitFor();await g.goto(srv.base+'/apps/gemeentepda.html');assert.equal(await g.locator('#login').isVisible(),true);assert.equal(await g.locator('#app').isVisible(),false);await g.close();
 }finally{await browser.close();await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
