/* Bronbewijzen blijven leesbaar; Edge zoekt en leest zonder te schakelen. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten,kantoorAlsPersoon,zaakMensOpNaam,maakBetaaldRtgTestaccount}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop,nativeModalTab}=require('./lib/ds-toets');
const pw=laadPlaywright();
test('Registerruimte: echte filters en dossierbronnen, gescheiden toegang en leesfouten',{skip:geenBrowser(pw),timeout:120000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-registerruimte-'));
 const srv=await startServer({env:{RTG_DATA_DIR:dir,SMTP_URL:''}});
 const browser=await pw.chromium.launch(browserOpties(pw));
 const api=async(p,b,t)=>{const r=await fetch(srv.base+p,{method:'POST',headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:JSON.stringify(b||{})});assert.equal(r.status,200,p);return r.json();};
 try{
  const lid=await api('/api/auth/register',{name:'Register Lid',email:'register-ds@x.nl',password:'geheim123',geboortedatum:'1990-01-01',tier:'rtg',pasApp:'rtg'});maakBetaaldRtgTestaccount(dir,'register-ds@x.nl');
  const office=await kantoorAlsPersoon(srv.base);
  const tech=await api('/api/techniek/inloggen',{login:'roellie.i@gmail.com',wachtwoord:'Imran'});
  const roster=await api('/api/supplier/roster',{code:'KIKUNOI'});
  const login=await api('/api/supplier/login',{code:'KIKUNOI',staffId:roster.staff.find(x=>x.role==='manager').id,pin:'1234'});
  const sup=await zaakMensOpNaam(srv.base,login.token,'KIKUNOI');
  await api('/api/techniek/tenant',{org:'O-DS-DOSSIER',naam:'DS Uitgever'},tech.token);
  await api('/api/techniek/tenant/bind',{org:'O-DS-DOSSIER',soort:'zaak',code:'KIKUNOI'},tech.token);
  await api('/api/appstore/uitgever/aanvraag',{naam:'DS Uitgever',contact:'ds@example.test'},sup);
  await api('/api/appstore/kantoor/uitgever',{org:'O-DS-DOSSIER',besluit:'toegelaten',door:'DS Beoordelaar'},office);
  const versie=await api('/api/appstore/uitgever/inzenden',{manifest:{sleutel:'ds-bronapp',naam:'Bronapp',versie:'1.0.0',uitleg:'Lokale bronproef voor de presentatie van het inkoopdossier.',categorie:'leven',machtigingen:[{id:'opslag.eigen',doel:'voortgang-onthouden'}]},bestanden:[{pad:'index.html',inhoud:'<!doctype html><html lang="nl"><head><meta charset="utf-8"><title>Bronapp</title></head><body><main><h1>Bronapp</h1></main></body></html>'}]},sup);
  // Alleen de fixturekeuring wordt gezet; deze proef certificeert geen app.
  const code=await api('/api/office/login',{code:'RTG-OFFICE'});
  await api('/api/appstore/kantoor/toegankelijk',{versieId:versie.versie.id,stand:'in-orde',fouten:0},code.token);
  await api('/api/appstore/kantoor/besluit',{versieId:versie.versie.id,besluit:'gepubliceerd',door:'DS Beoordelaar'},office);
  const ctx=await browser.newContext({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
  await ctx.addInitScript(s=>{localStorage.setItem('rtg_member_token',s.lid);localStorage.setItem('rtg_office_token',s.office);localStorage.setItem('rtg_cookieinfo_v1','1');},{lid:lid.token,office});
  const p=await ctx.newPage(),fouten=[],verzoeken=[];letOpFouten(p,fouten);
  p.on('request',r=>{if(r.method()==='POST'&&/\/api\/(office\/platformregister|appstore\/)/.test(r.url()))verzoeken.push(new URL(r.url()).pathname);});
  await p.goto(srv.base+'/apps/platformregister.html');await p.locator('.ding').first().waitFor();
  const register=await api('/api/office/platformregister',{limiet:40},office);
  assert.deepEqual(await p.locator('.ding .nm').allTextContents(),register.lijst.resultaten.map(x=>x.naam));
  await p.locator('.ding').first().focus();await p.keyboard.press('Enter');await nativeModalTab(p,p.locator('#kaart'));assert.equal(await p.locator('#kNaam').innerText(),register.lijst.resultaten[0].naam);await p.locator('#kSluit').click();
  await openActie(p,'Volgende registerpagina');await p.waitForFunction(()=>document.querySelector('#paginatel').textContent.startsWith('pagina 2'));
  await openActie(p,'Vorige registerpagina');await p.waitForFunction(()=>document.querySelector('#paginatel').textContent.startsWith('pagina 1'));
  await p.locator('#zoek').fill('Nergens-ds-gevonden');await openActie(p,'Zoek in het register');await p.getByText('Geen ding past bij dit filter.',{exact:true}).waitFor();assert.equal(await p.locator('#volgende').isDisabled(),true);
  await openActie(p,'Wis filter');await p.locator('.ding').first().waitFor();
  await p.locator('#aandacht').check();await p.waitForFunction(()=>document.querySelector('#filteruitleg').textContent.startsWith('Alleen wat aandacht vraagt.'));
  await weergaven(p,'platformregister');await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
  await p.route('**/api/office/platformregister',r=>r.abort());await openActie(p,'Zoek in het register');await p.getByText('Geen verbinding. Het register is niet opgehaald.',{exact:true}).waitFor();assert.equal(await p.locator('#volgende').isDisabled(),true);assert.equal(await p.locator('#samenvatting').innerText(),'Register niet beschikbaar.');await p.unroute('**/api/office/platformregister');await openActie(p,'Wis filter');await p.locator('.ding').first().waitFor();
  await p.goto(srv.base+'/apps/appstore-dossier.html');await p.getByRole('heading',{name:'Wat geen enkele app kan vragen',exact:true}).waitFor();
  const kanaal=await api('/api/appstore/kanaal',{},lid.token);assert.equal(await p.locator('.bw').count(),kanaal.machtigingen.length);
  await openActie(p,'Dossier opnieuw lezen');await p.waitForFunction(()=>document.querySelector('#main').getAttribute('aria-busy')==='false');
  await p.goto(srv.base+'/apps/appstore-dossier.html?app=ds-bronapp');await p.getByRole('heading',{name:'Wat dit dossier NIET zegt',exact:true}).waitFor();
  const dossier=await api('/api/appstore/dossier',{sleutel:'ds-bronapp'},lid.token);assert.ok((await p.locator('#main').innerText()).includes(dossier.watErDraait.hash));assert.ok(await p.locator('.bw .bron').count()>5);
  await weergaven(p,'inkoopdossier');await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
  await p.route('**/api/appstore/dossier',r=>r.abort());await openActie(p,'Dossier opnieuw lezen');await p.getByText('Geen verbinding. Het dossier is niet opgehaald.',{exact:true}).waitFor();await p.unroute('**/api/appstore/dossier');await openActie(p,'Dossier opnieuw lezen');await p.getByRole('heading',{name:'Wat dit dossier NIET zegt',exact:true}).waitFor();
  await openActie(p,'Lees het kanaaldossier');await p.waitForURL('**/apps/appstore-dossier.html');await p.getByRole('heading',{name:'Wat geen enkele app kan vragen',exact:true}).waitFor();
  assert.ok(verzoeken.every(u=>['/api/office/platformregister','/api/appstore/kanaal','/api/appstore/dossier'].includes(u)),'de schermen gebruiken uitsluitend leesroutes');
  const gast=await browser.newContext({serviceWorkers:'block'}),g=await gast.newPage();letOpFouten(g,fouten);
  await g.goto(srv.base+'/apps/appstore-dossier.html');await g.getByRole('heading',{name:'Log eerst in',exact:true}).waitFor();await g.goto(srv.base+'/apps/platformregister.html');await g.locator('#kgDeur').waitFor();assert.equal(await g.locator('.ding').count(),0);
  assert.deepEqual(fouten,[]);await gast.close();await ctx.close();
 }finally{await browser.close();await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
