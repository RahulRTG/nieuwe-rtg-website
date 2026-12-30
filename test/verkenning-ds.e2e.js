/* Ontdekken en Onderzoekslab: centrale presentatie, voorbereiding en duurzaam eigen werk. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,kantoorAlsPersoon,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop,beeld}=require('./lib/ds-toets');
const pw=laadPlaywright();
async function omgeving(run){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-verkenning-')),srv=await startServer({env:{SMTP_URL:'',RTG_DATA_DIR:dir,RTG_AI_UIT:'1'}});
 const browser=await pw.chromium.launch(browserOpties(pw));
 const post=async(p,b,t)=>{const r=await fetch(srv.base+p,{method:'POST',headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:JSON.stringify(b||{})});assert.equal(r.status,200,p);return r.json();};
 try{await run({browser,post,base:srv.base});}finally{await browser.close();await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
}
async function tekstgroot(p){await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');}
test('Ontdekken DS: Edge focust plaats zonder schrijven, voorkeur blijft na herladen',{skip:geenBrowser(pw),timeout:120000},()=>omgeving(async({browser,post,base})=>{
 const lid=await post('/api/auth/register',{name:'Ontdekker',email:'ontdekker@ds.test',password:'geheim12345',phone:'0612345678',geboortedatum:'1990-05-05',tier:'rtg'});
 const p=await browser.newPage({viewport:{width:390,height:900},serviceWorkers:'block',reducedMotion:'reduce'}),errors=[];letOpFouten(p,errors);
 await p.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_cookieinfo_v1','1');},lid.token);
 await p.goto(base+'/apps/connect.html');await p.locator('.vondst').first().waitFor();await weergaven(p,'ontdekken');await tekstgroot(p);
 await p.getByRole('navigation',{name:'Delen van deze app'}).getByRole('button',{name:'Jij',exact:true}).click();
 let writes=0;p.on('request',r=>{if(/\/connect\/(werk|signaal|schuif)/.test(r.url()))writes++;});
 await openActie(p,'Plaats invullen');assert.equal(await p.locator('#plaats').evaluate(e=>e===document.activeElement),true);assert.equal(writes,0);
 await weergaven(p,'ontdekken-voorkeuren');await tekstgroot(p);
 const plaatsAntwoord=p.waitForResponse(r=>r.url().endsWith('/connect/ontdek'));await p.locator('#plaats').fill('Haarlem');await p.locator('#plaats').press('Tab');
 assert.equal((await plaatsAntwoord).request().postDataJSON().plaats,'Haarlem');
 const voorkeur=p.waitForResponse(r=>r.url().endsWith('/connect/schuif'));await p.locator('#schuif').press('End');assert.equal((await voorkeur).status(),200);
 await p.reload();await p.locator('#schuif').waitFor();await p.waitForFunction(()=>document.querySelector('#schuif').value==='100');assert.deepEqual(errors,[]);
}));
test('Onderzoekslab DS: voorbereiding, project, herladen en afdrukbaar dossier',{skip:geenBrowser(pw),timeout:120000},()=>omgeving(async({browser,post,base})=>{
 const token=await kantoorAlsPersoon(base),p=await browser.newPage({viewport:{width:390,height:900},serviceWorkers:'block',reducedMotion:'reduce'}),errors=[];letOpFouten(p,errors);
 await p.addInitScript(t=>{localStorage.setItem('rtg_office_token',t);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},token);
 await p.goto(base+'/apps/lab.html');await p.waitForFunction(()=>document.querySelectorAll('#pVeld option').length===9);
 let writes=0;p.on('request',r=>{if(r.url().endsWith('/api/lab/project/maak'))writes++;});
 await openActie(p,'Onderzoeksproject voorbereiden');assert.equal(await p.locator('#pTitel').evaluate(e=>e===document.activeElement),true);assert.equal(writes,0);
 await weergaven(p,'onderzoekslab');await tekstgroot(p);
 await p.locator('#pTitel').fill('Water in de tuin');await p.locator('#pVeld').selectOption('landbouw');await p.locator('#pDoel').fill('Regenwater meten');
 const saved=p.waitForResponse(r=>r.url().endsWith('/api/lab/project/maak'));await p.locator('#pMaak').click();assert.equal((await saved).status(),200);
 await p.getByRole('navigation',{name:'Delen van deze app'}).getByRole('button',{name:'Projecten',exact:true}).click();await p.getByRole('heading',{name:'Water in de tuin',exact:true}).waitFor();assert.equal(writes,1);
 await weergaven(p,'onderzoekslab-projecten');await tekstgroot(p);
 await p.reload();await p.getByRole('heading',{name:'Water in de tuin',exact:true}).waitFor();
 const template=await browser.newPage();await template.goto(base+'/ds/sjablonen/lab-dossier.html');
 const audit=require('../scripts/lib/desktop-ds'), row={route:'/ds/sjablonen/lab-dossier.html',http:200};
 await audit(template,row,[]);assert.deepEqual(row.failures,[]);
 await template.setViewportSize({width:390,height:900});await geenOverloop(template);
 assert.equal(await template.getByRole('heading',{name:'Onderzoeksdossier',exact:true}).isVisible(),true);
 assert.equal(await template.getByRole('link',{name:'Open het Onderzoekslab'}).getAttribute('href'),'/apps/lab.html');
 const mob=require('../scripts/mobielkeuring');
 for(const hand of ['rechts','links']){
  const m=await template.evaluate(mob.mobielInPagina,{hand,maat:mob.MAAT,onder:mob.ONDER,smal:mob.SMAL,kwart:mob.ANKERKWART});
  assert.equal(m.leeg,false,'de echte mobiele meter ziet de uitleg voor '+hand);
 }

 assert.equal(await template.evaluate(()=>!!window.RTGi18n),false,'de ruwe mal voert geen taalcode uit');
 assert.equal(await template.locator('#dossiertaal').evaluate(e=>e instanceof HTMLTemplateElement && [...e.content.querySelectorAll('script[src]')].filter(s=>new URL(s.getAttribute('src'),location.href).pathname==='/shared/i18n.js').length===1),true);

 await template.evaluate(()=>{for(const n of document.body.childNodes)if(n.nodeType===Node.COMMENT_NODE)n.data='ontbreekt';});
 await audit(template,row,[]);assert.ok(row.failures.includes('invalid-dossier-export-template'));await template.close();
 assert.equal((await p.request.get(base+'/ds/sjablonen/lab-dossier.html')).status(),200);const popup=p.waitForEvent('popup');await p.locator('[data-p]').filter({hasText:'Water in de tuin'}).locator('[data-dossier]').click();const dossier=await popup;letOpFouten(dossier,errors);
 await dossier.waitForURL('blob:**');await dossier.waitForLoadState();assert.match(await dossier.locator('h1').innerText(),/Water in de tuin/);assert.equal(await dossier.locator('style').count(),0);assert.equal(await dossier.locator('#dossierStart').count(),0);
 await dossier.waitForFunction(()=>window.RTGi18n && window.RTGAutoVertaling && RTGi18n.lang==='nl');
 assert.equal(await dossier.locator('script[src]').evaluateAll(xs=>xs.filter(s=>new URL(s.src).pathname==='/shared/i18n.js').length),1);
 for(const tekst of ['Water in de tuin','Regenwater meten']) {
  const waarden=await dossier.locator('[data-user-content]').allTextContents();assert.ok(waarden.includes(tekst),'projectinhoud blijft buiten UI-vertaling: '+tekst);
 }
 // Gecontroleerde vertaalrand: meet werkelijk uitgaande teksten, zonder model of externe dienst.
 const vertaalteksten=[];
 await dossier.route('**/api/vertaal/ui',async route=>{
  const body=route.request().postDataJSON();vertaalteksten.push(...body.teksten);
  await route.fulfill({json:{naar:body.naar,teksten:body.teksten,voltooid:body.teksten.map(()=>false),volledig:false}});
 });
 const vertaald=dossier.waitForResponse(r=>r.url().endsWith('/api/vertaal/ui'));
 await dossier.evaluate(()=>RTGAutoVertaling.apply('yi'));await vertaald;
 assert.ok(vertaalteksten.length>0,'de automatische laag heeft echte interface gelezen');
 for(const tekst of ['Water in de tuin','Regenwater meten'])assert.ok(!vertaalteksten.some(t=>t.includes(tekst)),'projectinhoud ging naar UI-vertaling');
 assert.match(await dossier.locator('h1').innerText(),/Water in de tuin/);
 await dossier.evaluate(()=>RTGAutoVertaling.apply('nl'));
 await dossier.setViewportSize({width:390,height:900});await geenOverloop(dossier);await beeld(dossier,'onderzoekslab-dossier');await dossier.emulateMedia({media:'print'});assert.equal(await dossier.locator('.balk').isVisible(),false);await dossier.close();
 const data=await post('/api/lab/overzicht',{},token);assert.equal(data.projecten.filter(x=>x.titel==='Water in de tuin').length,1);assert.deepEqual(errors,[]);
}));
