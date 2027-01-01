/* Maison bewaart contact, huishoudelijke taak en logboek via bestaande domeinroutes. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten,elevateTier}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const pw=laadPlaywright();
test('Maison: contact, taak en logboek via Edge blijven afzonderlijk bewaard',{skip:geenBrowser(pw),timeout:120000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-maison-ds-'));let srv,browser;
 try {
  srv=await startServer({env:{NODE_ENV:'test',RTG_DEMO:'1',RTG_AI_UIT:'1',SMTP_URL:'',RTG_DATA_DIR:dir,OFFICE_CODE:'MAISON-LOKAAL'}});
  async function post(url,body,token){const r=await fetch(srv.base+url,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body||{})});assert.equal(r.status,200,url);return r.json();}
  const lid=await post('/api/auth/register',{name:'Maison proef',email:'maison'+Date.now()+'@x.nl',phone:'0612345678',password:'geheim12345',geboortedatum:'1980-04-04',tier:'rtg'});
  const kantoor=await post('/api/office/login',{code:'MAISON-LOKAAL'});
  await elevateTier(srv.base,lid.token,'lifestyle',kantoor.token);
  browser=await pw.chromium.launch(browserOpties(pw));
  const ctx=await browser.newContext({viewport:{width:390,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
  await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_cookieinfo_v1','1');localStorage.setItem('rtg_lang','nl');},lid.token);
  const page=await ctx.newPage(),fouten=letOpFouten(page,[]);page.setDefaultTimeout(15000);
  await page.goto(srv.base+'/apps/maison.html');
  const naam='Linde Huisbeheer';
  await page.getByLabel('Naam',{exact:true}).fill(naam);
  await page.getByLabel('Rol',{exact:true}).fill('Huisbeheer');
  await openActie(page,'Personeelscontact bewaren');
  await page.locator('#staf .item').waitFor();
  await page.getByRole('button',{name:/^Taken/}).click();
  await page.getByLabel('Taak',{exact:true}).fill('Tuin voorbereiden');
  await page.getByLabel('Voor wie',{exact:true}).selectOption({label:naam});
  await page.getByLabel('Datum',{exact:true}).fill('2027-04-17');
  await openActie(page,'Huishoudelijke taak bewaren');
  await page.locator('#taken .item').waitFor();
  await page.getByRole('button',{name:/^Taken/}).click();
  assert.match(await page.locator('#taken').textContent(),/Linde Huisbeheer/);
  await page.getByLabel('Taak afgerond',{exact:true}).check();
  await page.locator('#taken .item.klaar').waitFor();
  await page.getByRole('button',{name:'Logboek',exact:true}).click();
  await page.getByLabel('Logboeknotitie',{exact:true}).fill('Sleutels liggen bij de ingang.');
  await openActie(page,'Logboeknotitie bewaren');
  await page.locator('#log .item').waitFor();
  await page.reload();
  // Deelmenu herstelt Logboek; wacht op die stand voordat Personeel wordt geopend.
  await page.locator('.rtgdeel-balk button[aria-current="true"]').filter({hasText:'Logboek'}).waitFor();
  await page.getByRole('button',{name:'Personeel',exact:true}).click();
  await page.locator('#staf .item').filter({hasText:naam}).waitFor();
  let stand=await post('/api/member/rechterhand/maison',{},lid.token);
  assert.equal(stand.staf.length,1);assert.equal(stand.taken.length,1);
  assert.equal(stand.taken[0].klaar,true);assert.equal(stand.taken[0].dag,'2027-04-17');
  assert.equal(stand.logboek[0].tekst,'Sleutels liggen bij de ingang.');
  await page.getByRole('button',{name:/^Taken/}).click();
  await weergaven(page,'maison');
  await page.getByLabel('Taak afgerond',{exact:true}).uncheck();
  await page.locator('#taken .item:not(.klaar)').waitFor();
  await page.getByRole('button',{name:/^Taken/}).click();
  await page.getByRole('button',{name:'Taak verwijderen',exact:true}).click();
  await page.locator('#taken .item').waitFor({state:'detached'});
  stand=await post('/api/member/rechterhand/maison',{},lid.token);
  assert.equal(stand.taken.length,0);assert.equal(stand.staf.length,1);assert.equal(stand.logboek.length,1);
  await page.reload();
  await page.getByRole('button',{name:'Personeel',exact:true}).click();
  await page.locator('#staf .item').filter({hasText:naam}).waitFor();
  await page.getByRole('button',{name:'Logboek',exact:true}).click();
  await page.locator('#log .item').filter({hasText:'Sleutels liggen'}).waitFor();
  assert.deepEqual(fouten,[]);
 } finally {if(browser)await browser.close();if(srv)await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
