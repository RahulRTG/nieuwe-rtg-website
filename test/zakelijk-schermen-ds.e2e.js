/* Echte partneraanvraag en merkbeheer; Edge neemt geen zakelijk besluit. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten,elevateTier}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop}=require('./lib/ds-toets');
const pw=laadPlaywright();
test('Zakelijke schermen: expliciete aanvraag, duurzaam merk en voorbereidende Edge',{skip:geenBrowser(pw),timeout:120000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-zakelijk-ds-'));
 const srv=await startServer({env:{RTG_DATA_DIR:dir,SMTP_URL:'',OFFICE_CODE:'ZAKELIJK'}});
 const browser=await pw.chromium.launch(browserOpties(pw));
 const post=async(p,b,t)=>{const r=await fetch(srv.base+p,{method:'POST',headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:JSON.stringify(b)});assert.equal(r.status,200,p);return r.json();};
 try{
  const lid=await post('/api/auth/register',{name:'Zakelijk Lid',email:'zakelijk@x.nl',phone:'0612345839',password:'geheim123',geboortedatum:'1990-01-01',tier:'rtg',pasApp:'rtg'});
  await elevateTier(srv.base,lid.token,'business');
  const office=await post('/api/office/login',{code:'ZAKELIJK'});
  const ctx=await browser.newContext({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
  await ctx.addInitScript(s=>{localStorage.setItem('rtg_member_token',s.lid);localStorage.setItem('rtg_office_token',s.office);localStorage.setItem('rtg_cookieinfo_v1','1');},{lid:lid.token,office:office.token});
  const p=await ctx.newPage(),fouten=[],writes=[];letOpFouten(p,fouten);
  p.on('request',r=>{const u=new URL(r.url()).pathname;if(r.method()==='POST'&&(u==='/api/partner/apply'||(/^\/api\/office\/merk\//.test(u)&&!u.endsWith('/lijst')&&!u.endsWith('/haal'))))writes.push(u);});
  await p.goto(srv.base+'/apps/partner-worden.html');await p.waitForFunction(()=>document.querySelector('[name=landCode]').options.length>100);
  for(const [naam,id] of [['Aanvraag voorbereiden','bedrijf'],['Mijn aanvragen bekijken','statusLijst'],['Beoordeling bekijken','beoordeling']]){await openActie(p,naam);assert.equal(await p.locator('#'+id).evaluate(e=>e===document.activeElement),true);}
  assert.equal(writes.length,0);
  await p.selectOption('[name=landCode]','BE');await p.selectOption('[name=type]','restaurant');await p.locator('[data-bewijs=sector_lokaal]').waitFor();assert.equal(await p.locator('#vestigingVeld').isVisible(),false);
  await p.selectOption('[name=landCode]','NL');await p.locator('[data-bewijs=nvwa]').waitFor();assert.equal(await p.locator('#registerBronVeld').isVisible(),false);
  for(const [name,value] of Object.entries({company:'Zakelijke proef',registratieNummer:'68750110',vestigingsnummer:'000037178598',city:'Haarlem',contactName:'Contactpersoon',email:'contact@proef.example'}))await p.locator('[name='+name+']').fill(value);
  await p.locator('[data-bewijs=nvwa]').fill('NVWA-PROEF');for(const n of ['bevoegd','waarheidsgetrouw','akkoord'])await p.locator('[name='+n+']').check();
  await weergaven(p,'partneraanvraag');await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
  await p.route('**/api/partner/apply',r=>r.abort());await p.locator('#verstuur').click();await p.getByText('Geen verbinding. De uitkomst is niet bevestigd. Bekijk uw aanvragen voordat u opnieuw verstuurt.',{exact:true}).waitFor();assert.equal(await p.locator('#bedrijf').inputValue(),'Zakelijke proef');assert.equal(await p.locator('#verstuur').isDisabled(),false);await p.unroute('**/api/partner/apply');
  await p.locator('#verstuur').click();await p.locator('#melding.good').waitFor();await p.locator('#statusLijst').getByText('Zakelijke proef',{exact:true}).waitFor();assert.deepEqual(writes,['/api/partner/apply','/api/partner/apply']);
  await p.reload();await p.locator('#statusLijst').getByText('Zakelijke proef',{exact:true}).waitFor();assert.match(await p.locator('#statusLijst').innerText(),/controle/);
  await p.goto(srv.base+'/apps/merken.html');await p.locator('#nCode').waitFor();await openActie(p,'Nieuw merk voorbereiden');assert.equal(await p.locator('#nCode').evaluate(e=>e===document.activeElement),true);assert.equal(writes.length,2);
  await p.locator('#nCode').fill('DSMERK');await p.locator('#nNaam').fill('Gezamenlijk merk');await p.locator('#nMaak').click();await p.getByRole('heading',{name:'Gezamenlijk merk (DSMERK)'}).waitFor();
  await openActie(p,'Beheer Gezamenlijk merk');await p.getByLabel('Hoofdontwerp').waitFor();
  await p.getByLabel('Zaakcode',{exact:true}).fill('ESVEDRA');await p.getByRole('button',{name:'Koppel vestiging',exact:true}).click();await p.locator('.vest').filter({hasText:'ESVEDRA'}).waitFor();
  await weergaven(p,'merkbeheer');await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
  const voor=writes.length;p.once('dialog',d=>d.dismiss());await p.getByRole('button',{name:'Uitrollen naar alle vestigingen',exact:true}).click();assert.equal(writes.length,voor,'annuleren voert geen uitrol uit');
  await p.reload();await openActie(p,'Beheer Gezamenlijk merk');await p.locator('.vest').filter({hasText:'ESVEDRA'}).waitFor();
  await p.route('**/api/office/merk/maak',r=>r.abort());await p.locator('#nCode').fill('ONBEVESTIGD');await p.locator('#nNaam').fill('Nog niet bevestigd');await p.locator('#nMaak').click();await p.getByText('Geen verbinding. De uitkomst is niet bevestigd. Controleer het overzicht voordat u opnieuw uitvoert.',{exact:true}).waitFor();assert.equal(await p.locator('#nCode').inputValue(),'ONBEVESTIGD');await p.unroute('**/api/office/merk/maak');
  assert.equal(writes.includes('/api/office/merk/uitrol'),false);
  const gast=await browser.newContext({serviceWorkers:'block'}),g=await gast.newPage();letOpFouten(g,fouten);
  await g.goto(srv.base+'/apps/merken.html');await g.locator('#lGesprek').waitFor();assert.equal(await g.locator('#nMaak').count(),0);
  await g.goto(srv.base+'/apps/partner-worden.html');await g.locator('#verstuur').click();await g.getByText('Log eerst in met uw RTG-account, of maak gratis een account. Kom daarna terug naar dit formulier.',{exact:true}).waitFor();
  assert.deepEqual(fouten,[]);await gast.close();await ctx.close();
 }finally{await browser.close();await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
