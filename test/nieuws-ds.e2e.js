/* Nieuws leest alleen gepubliceerd redactiewerk; Edge gebruikt de bestaande artikelroute. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const pw=laadPlaywright();
test('Nieuws: toetsenbord, rubriek, artikel en brongebonden Edge-antwoord',{skip:geenBrowser(pw),timeout:120000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-nieuws-ds-'));let srv,browser;
 try {
  srv=await startServer({env:{NODE_ENV:'test',RTG_DEMO:'1',RTG_AI_UIT:'1',SMTP_URL:'',RTG_DATA_DIR:dir}});
  async function post(p,b,t){const r=await fetch(srv.base+p,{method:'POST',headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:JSON.stringify(b)});assert.equal(r.status,200);return r.json();}
  const lid=await post('/api/auth/register',{name:'Nieuws lezer',email:'nieuws'+Date.now()+'@x.nl',phone:'0612345678',password:'geheim12345',geboortedatum:'1980-04-04',tier:'rtg'});
  const lijst=await post('/api/member/nieuws',{},lid.token);assert.ok(lijst.artikelen.length);
  const artikel=lijst.artikelen[0];
  browser=await pw.chromium.launch(browserOpties(pw));const page=await browser.newPage({viewport:{width:390,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
  await page.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_cookieinfo_v1','1');localStorage.setItem('rtg_lang','nl');},lid.token);
  const fouten=letOpFouten(page,[]);
  await page.goto(srv.base+'/apps/nieuws.html');await page.locator('.art').first().waitFor();
  await weergaven(page,'nieuws-collectie');
  await page.getByRole('button',{name:artikel.rubriek,exact:true}).click();
  await page.waitForFunction(r=>document.querySelector('.rub.aan')?.dataset.r===r,artikel.rubriek);
  const knop=page.getByRole('button',{name:artikel.kop,exact:true});assert.equal(await knop.getAttribute('aria-controls'),'main','de artikelknop koppelt haar inhoudsgebied');await knop.focus();await page.keyboard.press('Enter');
  await page.locator('.lees .tekst').waitFor();
  const bron=await post('/api/member/nieuws/artikel',{id:artikel.id},lid.token);
  assert.equal(await page.locator('.lees .tekst').textContent(),bron.artikel.tekst);
  await page.getByLabel('Vraag over dit artikel',{exact:true}).fill('Vat samen');
  await openActie(page,'Vraag over dit artikel');
  await page.getByText('Regelroute uit het artikel · geen model gebruikt.',{exact:true}).waitFor();
  assert.ok((await page.locator('#aiA').textContent()).length>10);
  await weergaven(page,'nieuws-artikel');
  await page.setViewportSize({width:390,height:900});
  await page.waitForFunction(()=>{
   const bron=document.querySelector('#aiBron'),knop=document.querySelector('.ds-uitvoer-knop');
   if(!bron||!knop||!knop.parentElement)return false;
   bron.scrollIntoView({block:'center',behavior:'instant'});
   return knop.parentElement.classList.contains('ds-uitvoer-host') &&
    bron.getBoundingClientRect().bottom<=knop.getBoundingClientRect().top &&
    knop.getBoundingClientRect().bottom<=innerHeight;
  },null,{timeout:10000});
  // Een antwoord op het vorige artikel mag niet in een nieuw geopend artikel verschijnen.
  let vrij,binnen;const ontvangen=new Promise(r=>binnen=r),wacht=new Promise(r=>vrij=r);
  await page.route('**/api/member/nieuws/ai',async r=>{binnen();await wacht;await r.fulfill({json:{antwoord:'Oud antwoord',ai:false,modus:'regels'}});});
  await page.getByLabel('Vraag over dit artikel',{exact:true}).fill('Nog een vraag');await openActie(page,'Vraag over dit artikel');await ontvangen;
  await openActie(page,'Alle artikelen');await knop.waitFor();await knop.click();await page.locator('#aiA').waitFor({state:'attached'});const antwoord=page.waitForResponse(r=>r.url().endsWith('/nieuws/ai'));vrij();
  await antwoord;await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  assert.equal(await page.locator('#aiA').textContent(),'');
  await openActie(page,'Alle artikelen');await page.reload();await page.locator('.art').first().waitFor();
  assert.deepEqual(fouten,[]);
 } finally {if(browser)await browser.close();if(srv)await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
