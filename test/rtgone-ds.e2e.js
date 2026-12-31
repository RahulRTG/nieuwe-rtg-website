/* RTG One: echte persoonlijke kantoorbron, registers, modal en Edge.
   Voorbereiden schrijft niets; alleen de expliciete bronknop bewaart. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {startWerkdocumentFixture}=require('./lib/werkdocument-fixture');
const {weergaven,openActie}=require('./lib/persoonlijk-ds');
const {geenOverloop,beeld}=require('./lib/ds-toets');
const pw=laadPlaywright(),skip=geenBrowser(pw);let f,browser;
test.before(async()=>{if(skip)return;f=await startWerkdocumentFixture();browser=await pw.chromium.launch(browserOpties(pw));});
test.after(async()=>{if(browser)await browser.close();if(f)await f.sluit();});
test('RTG One: drie overzichtsschermen, tien registers en voorbereiding via één Edge',{skip,timeout:180000},async()=>{
 const c=await browser.newContext({viewport:{width:390,height:900},serviceWorkers:'block',reducedMotion:'reduce',locale:'nl-NL'});
 try{
  await c.addInitScript(({token,office})=>{localStorage.setItem('rtg_member_token',token);localStorage.setItem('rtg_office_token',office);localStorage.setItem('rtg_cookieinfo_v1','1');localStorage.setItem('rtg_lang','nl');},{token:f.token,office:f.office});
  const p=await c.newPage(),fouten=[];p.setDefaultTimeout(15000);letOpFouten(p,fouten);
  await p.goto(f.srv.base+'/apps/rtgone.html');await p.locator('#oneDagLabel').filter({hasText:'RTG · uw werkdag'}).waitFor();
  for(const id of ['werkdag','besluit','overdracht']){await p.locator('[data-one-open='+id+']').click();await weergaven(p,'one-'+id);}
  await p.setViewportSize({width:390,height:900});
  let writes=0;p.on('request',r=>{if(r.url().includes('/api/rtgone/')&&!r.url().endsWith('/state'))writes++;});
  await openActie(p,'Overdracht voorbereiden');await p.locator('#modal[open]').waitFor();assert.equal(writes,0);
  await p.locator('[name=eigenaar]').fill('Lokale collega');await p.locator('[name=naar]').fill('Vervanger');await p.locator('[name=context]').fill('Controleer de bronstukken.');
  await geenOverloop(p);await beeld(p,'one-overdracht-formulier');await p.keyboard.press('Escape');assert.equal(await p.locator('#modal').isVisible(),false);assert.equal(writes,0);
  await p.locator('[data-one-diep=today]').first().click();
  for(const id of ['today','workstreams','decisions','promises','intentions','handover','friction','automation','governance','audit']){await p.locator('#nav [data-view='+id+']').click();await weergaven(p,'one-register-'+id);}
  for(const [id,actie] of [['intentions','Intentie voorbereiden'],['friction','Frictie invullen'],['automation','Automatisering voorbereiden']]){
   await p.locator('#nav [data-view='+id+']').click();await openActie(p,actie);await p.locator('#modal[open]').waitFor();
   for(const width of [390,820,1440]){await p.setViewportSize({width,height:900});for(const mode of ['licht','donker','bordeaux']){await p.evaluate(m=>RTGDs.weergave.zet(m),mode);await geenOverloop(p);}}
   await p.keyboard.press('Escape');assert.equal(await p.locator('#modal').isVisible(),false);assert.equal(writes,0);
  }
  await p.keyboard.press('Control+k');await p.locator('.rtgsprong[open]').waitFor();assert.equal(await p.locator('.palette').isVisible(),false);await p.keyboard.press('Escape');await openActie(p,'Opdracht kiezen');await p.locator('.palette[open]').waitFor();assert.equal(await p.locator('#oneOpdracht').getAttribute('aria-haspopup'),'dialog','de opdrachtknop kondigt de dialoog aan');assert.equal(await p.locator('#oneOpdracht').getAttribute('aria-controls'),await p.locator('.palette').getAttribute('id'),'de opdrachtknop verwijst naar haar bestaande dialoog');await p.locator('#commandInput').fill('belofte');await p.locator('[data-command="new:promise"]').click();await p.locator('#modal[open]').waitFor();assert.equal(await p.locator('.palette').isVisible(),false);await p.keyboard.press('Escape');assert.equal(writes,0);
  await p.setViewportSize({width:390,height:900});await p.locator('#nav [data-view=promises]').click();await openActie(p,'Belofte voorbereiden');await p.locator('#modal[open]').waitFor();
  await p.locator('[name=belofte]').fill('Controleer het ontwerp met de collega');await p.locator('[name=eigenaar]').fill('Ontwerpteam');await p.locator('[name=aan]').fill('Collega');
  assert.equal(writes,0);const antwoord=p.waitForResponse(r=>r.url().endsWith('/api/rtgone/belofte'));await p.locator('#form button[type=submit],#form button:not([type])').click();assert.equal((await antwoord).status(),200);assert.equal(writes,1);
  await p.locator('#main').getByText('Controleer het ontwerp met de collega',{exact:true}).waitFor();await p.reload();await p.locator('#oneDagLabel').filter({hasText:'RTG · uw werkdag'}).waitFor();await p.locator('[data-one-diep=today]').first().click();await p.locator('#nav [data-view=promises]').click();await p.locator('#main').getByText('Controleer het ontwerp met de collega',{exact:true}).waitFor();
  await p.locator('[data-one-terug]').click();await p.locator('[data-one-huis=rtf]').click();await p.locator('#oneDagLabel').filter({hasText:'RTF · uw werkdag'}).waitFor();await p.locator('[data-one-open=besluit]').click();assert.ok((await p.locator('#oneBesluit').innerText()).includes(f.huizen.rtf.besluit.titel));assert.ok(!(await p.locator('#oneBesluit').innerText()).includes(f.huizen.rtg.besluit.titel));
  await p.evaluate(()=>document.documentElement.style.fontSize='32px');await beeld(p,'one-besluit-grote-tekst');await geenOverloop(p);assert.deepEqual(fouten,[]);
 }finally{await c.close();}
});
test('RTG One: zonder kantooridentiteit gaat de bezoeker naar de bestaande toegang',{skip,timeout:30000},async()=>{const p=await browser.newPage();try{await p.goto(f.srv.base+'/apps/rtgone.html');await p.waitForURL('**/apps/rtgkantoor.html');}finally{await p.close();}});
