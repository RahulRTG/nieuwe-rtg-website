/* Cellier bewaart eigen voorraad; Edge gebruikt dezelfde domeinhandeling. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten,elevateTier}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {beeld}=require('./lib/ds-toets');
const pw=laadPlaywright();
test('Cellier: Edge bewaart, schenken wijzigt voorraad, verwijderen vraagt bevestiging',{skip:geenBrowser(pw),timeout:120000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-cellier-ds-'));let srv,browser;
 try {
  srv=await startServer({env:{NODE_ENV:'test',RTG_DEMO:'1',RTG_AI_UIT:'1',SMTP_URL:'',RTG_DATA_DIR:dir,OFFICE_CODE:'CELLIER-LOKAAL'}});
  async function post(url,body,token){const r=await fetch(srv.base+url,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body||{})});assert.equal(r.status,200,url);return r.json();}
  const lid=await post('/api/auth/register',{name:'Cellier proef',email:'cellier'+Date.now()+'@x.nl',phone:'0612345678',password:'geheim12345',geboortedatum:'1980-04-04',tier:'rtg'});
  const kantoor=await post('/api/office/login',{code:'CELLIER-LOKAAL'});
  await elevateTier(srv.base,lid.token,'lifestyle',kantoor.token);
  browser=await pw.chromium.launch(browserOpties(pw));
  const ctx=await browser.newContext({viewport:{width:390,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
  await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_cookieinfo_v1','1');localStorage.setItem('rtg_lang','nl');},lid.token);
  const page=await ctx.newPage(),fouten=letOpFouten(page,[]);page.setDefaultTimeout(15000);
  await page.goto(srv.base+'/apps/cellier.html');
  await page.getByLabel('Wijn',{exact:true}).fill('Avondselectie');
  await page.getByLabel('Domein of producent',{exact:true}).fill('Eigen collectie');
  await page.getByLabel('Aantal flessen',{exact:true}).fill('3');
  await page.getByLabel('Waarde per fles',{exact:true}).fill('25');
  await beeld(page,'cellier-invoer');
  await openActie(page,'Fles vastleggen');
  // Het scherm opent op 'Fles toevoegen'; de kelder staat dan klaar maar is nog niet in beeld.
  await page.locator('#lijst .fles').filter({hasText:'Avondselectie'}).waitFor({state:'attached'});
  await page.reload();await page.getByRole('button',{name:'Uw kelder',exact:true}).click();await page.locator('#lijst .fles').waitFor();
  let stand=await post('/api/member/rechterhand/cellier',{},lid.token);
  assert.equal(stand.flessen.length,1);assert.equal(stand.flessen[0].aantal,3);assert.equal(stand.kelderwaarde,75);
  await page.getByRole('button',{name:'Uw kelder',exact:true}).click();
  await weergaven(page,'cellier');
  await page.getByRole('button',{name:'schenken',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('#lijst').textContent.includes('2×'));
  await page.reload();await page.getByRole('button',{name:'Uw kelder',exact:true}).click();await page.locator('#lijst .fles').waitFor();
  stand=await post('/api/member/rechterhand/cellier',{},lid.token);assert.equal(stand.flessen[0].aantal,2);
  await page.getByRole('button',{name:'Uw kelder',exact:true}).click();
  page.once('dialog',d=>d.dismiss());await page.getByRole('button',{name:'Wijn verwijderen',exact:true}).click();
  assert.equal((await post('/api/member/rechterhand/cellier',{},lid.token)).flessen.length,1);
  page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Wijn verwijderen',exact:true}).click();
  await page.locator('#lijst .fles').waitFor({state:'detached'});
  await page.reload();await page.getByRole('button',{name:'Uw kelder',exact:true}).click();await page.getByText('Uw kelder is nog leeg.',{exact:true}).waitFor();
  assert.equal((await post('/api/member/rechterhand/cellier',{},lid.token)).flessen.length,0);
  assert.deepEqual(fouten,[]);
 } finally {if(browser)await browser.close();if(srv)await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
