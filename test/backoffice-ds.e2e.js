/* Backoffice: echte persoonlijke kantoorsessie, bronpanelen en expliciet bewaren.
   Geen goedkeuring, identiteitsvrijgave of externe communicatie in deze proef. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {laadPlaywright,browserOpties,geenBrowser,letOpFouten,elevateTier}=require('./helper');
const {startWerkdocumentFixture}=require('./lib/werkdocument-fixture');
const {weergaven,openActie}=require('./lib/persoonlijk-ds');
const {geenOverloop,beeld}=require('./lib/ds-toets');
const pw=laadPlaywright(),skip=geenBrowser(pw);let f,browser;
test.before(async()=>{if(skip)return;f=await startWerkdocumentFixture();browser=await pw.chromium.launch(browserOpties(pw));});
test.after(async()=>{if(browser)await browser.close();if(f)await f.sluit();});
test('Backoffice: panelen, drie thema’s, Edge-voorbereiding en duurzame tafel',{skip,timeout:180000},async()=>{
 const c=await browser.newContext({viewport:{width:390,height:900},serviceWorkers:'block',reducedMotion:'reduce',locale:'nl-NL'});
 try{
  await c.addInitScript(({token,office})=>{localStorage.setItem('rtg_member_token',token);localStorage.setItem('rtg_office_token',office);localStorage.setItem('rtg_cookieinfo_v1','1');localStorage.setItem('rtg_lang','nl');},{token:f.token,office:f.office});
  const p=await c.newPage(),fouten=[];p.setDefaultTimeout(15000);letOpFouten(p,fouten);
  await p.goto(f.base+'/apps/backoffice.html');await p.locator('#app.on').waitFor();await p.locator('#stat .b').first().waitFor();assert.equal(await p.locator('#ontLiveScrim').isVisible(),false);
  await weergaven(p,'backoffice-overzicht');
  const koppen=await p.locator('#app .panel h2').count();assert.ok(koppen>=20);
  await openActie(p,'Panelen bekijken');await p.locator('#backofficePanelen[open]').waitFor();
  assert.equal(await p.locator('.ds-backoffice-panelen button').count(),koppen);
  for(const width of [390,820,1440]){await p.setViewportSize({width,height:900});await geenOverloop(p);}
  await p.getByLabel('Zoek een paneel').fill('Identiteit');await p.locator('.ds-backoffice-panelen button:visible').click();
  assert.equal(await p.locator('#backofficePanelen').isVisible(),false);assert.match(await p.evaluate(()=>document.activeElement.textContent),/Identiteitsverificaties/);
  for(let i=0;i<koppen;i++){await p.locator('#panelenKnop').click();await p.getByLabel('Zoek een paneel').fill('');await p.locator('.ds-backoffice-panelen button').nth(i).click();assert.notEqual(await p.locator('#app .panel h2').nth(i).getAttribute('aria-expanded'),'false');}
  await p.keyboard.press('Control+k');await p.locator('.rtgsprong[open]').waitFor();assert.equal(await p.locator('#backofficePanelen').isVisible(),false);await p.keyboard.press('Escape');
  await openActie(p,'Dagbriefing bekijken');await p.locator('#briefBox.on').waitFor();await p.waitForFunction(()=>document.querySelector('#briefBox').textContent.length>10);
  let writes=0;p.on('request',r=>{if(r.url().endsWith('/api/office/rendezvous/tafel/maak'))writes++;});
  await openActie(p,'Tafel voorbereiden');await p.locator('.ds-backoffice-tafel[open]').waitFor();assert.equal(writes,0);
  await p.getByLabel('Naam',{exact:true}).fill('Ontwerpbespreking');await p.getByLabel('Stad',{exact:true}).fill('Amsterdam');
  await p.getByLabel('Datum',{exact:true}).fill('2027-04-17');await p.getByLabel('Tijd',{exact:true}).fill('19:00');
  await p.setViewportSize({width:390,height:900});await p.locator('.ds-backoffice-tafel').scrollIntoViewIfNeeded();await geenOverloop(p);await beeld(p,'backoffice-tafel');
  assert.equal(writes,0);assert.equal(await p.locator('#ontLiveScrim').isVisible(),false);const antwoord=p.waitForResponse(r=>r.url().endsWith('/api/office/rendezvous/tafel/maak'));
  await p.locator('#tfMaak').click();assert.equal((await antwoord).status(),200);assert.equal(writes,1);
  await p.locator('#rvTafels').getByText('Ontwerpbespreking',{exact:true}).waitFor();await p.reload();await p.locator('#rvTafels').getByText('Ontwerpbespreking',{exact:true}).waitFor();
  await p.evaluate(()=>document.documentElement.style.fontSize='32px');await geenOverloop(p);assert.deepEqual(fouten,[]);
 }finally{await c.close();}
});
test('Backoffice: zonder sessie blijft de personeelsingang de toegang',{skip,timeout:30000},async()=>{const p=await browser.newPage();try{await p.goto(f.base+'/apps/backoffice.html');await p.waitForURL('**/apps/personeel.html?kantoor=1&terug=*');}finally{await p.close();}});
test('Backoffice: documentinzage en gesprek sluiten zonder beoordeling of verzending',{skip,timeout:60000},async()=>{
 const post=async(pad,body,token)=>{const r=await fetch(f.base+pad,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});assert.equal(r.status,200,pad);return r.json();};
 const lid=await post('/api/auth/register',{name:'Lokale dossierproef',email:'backoffice-dossier@example.test',password:'Lokale-Dossier-proef-2026!',geboortedatum:'1990-01-01',tier:'lifestyle'});
 assert.ok(lid.token);
 await elevateTier(f.base,lid.token,'lifestyle',f.office);
 await post('/api/verify/upload',{image:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M8AAAMCAoHf3ZQAAAAASUVORK5CYII='},lid.token);
 await post('/api/chat/send',{text:'Lokale proef: ik wil mijn reiswensen bespreken.'},lid.token);
 const c=await browser.newContext({viewport:{width:390,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
 try{
  await c.addInitScript(({token,office})=>{localStorage.setItem('rtg_member_token',token);localStorage.setItem('rtg_office_token',office);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},{token:f.token,office:f.office});
  const p=await c.newPage(),fouten=[];p.setDefaultTimeout(15000);letOpFouten(p,fouten);let mutations=0;
  p.on('request',r=>{if(/\/api\/office\/(verify|reply|trust\/reply)$/.test(new URL(r.url()).pathname))mutations++;});
  await p.goto(f.base+'/apps/backoffice.html');
  const doc=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/office/doc');
  await p.locator('#verify [data-doc]').first().click();const res=await doc;assert.equal(res.status(),200);assert.ok(res.request().headers().authorization);assert.equal(new URL(res.url()).searchParams.has('token'),false);
  await p.waitForFunction(()=>document.querySelector('#docImg').naturalWidth>0);await p.locator('#docScrim[open]').waitFor();await geenOverloop(p);await beeld(p,'backoffice-document');
  await p.keyboard.press('Escape');assert.equal(await p.locator('#docScrim').isVisible(),false);await p.waitForFunction(()=>!document.querySelector('#docImg').hasAttribute('src'));
  await openActie(p,'Panelen bekijken');await p.getByLabel('Zoek een paneel').fill('Concierge');await p.locator('.ds-backoffice-panelen button:visible').click();
  await p.locator('#concierge [data-open]').first().click();await p.locator('#convScrim[open]').waitFor();
  await p.getByLabel('Antwoord als concierge').fill('Dit concept wordt niet verzonden.');await geenOverloop(p);await beeld(p,'backoffice-gesprek');
  await p.keyboard.press('Escape');assert.equal(await p.locator('#convScrim').isVisible(),false);assert.equal(mutations,0);assert.deepEqual(fouten,[]);
 }finally{await c.close();}
});
