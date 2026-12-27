/* Aandacht op de echte server: bewaren is een persoonlijke notitie, geen bestelling. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten,edgeActies,elevateTier}=require('./helper');
const {decodeer,PAD}=require('../server/middleware/stijlbundel-rij');
const pw=laadPlaywright();
test('Aandacht: relatie via Edge, toetsenborddetail, gift en herladen', {skip:geenBrowser(pw),timeout:120000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-aandacht-ds-'));let srv,browser;
 try{
  srv=await startServer({env:{NODE_ENV:'test',RTG_DEMO:'1',RTG_AI_UIT:'1',SMTP_URL:'',RTG_DATA_DIR:dir,OFFICE_CODE:'AANDACHT-LOKAAL'}});
  async function post(url,body,token){const r=await fetch(srv.base+url,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body||{})});assert.equal(r.status,200,url);return r.json();}
  const lid=await post('/api/auth/register',{name:'Aandacht proef',email:'aandacht'+Date.now()+'@x.nl',phone:'0612345678',password:'geheim12345',geboortedatum:'1980-04-04',tier:'rtg'});
  const kantoor=await post('/api/office/login',{code:'AANDACHT-LOKAAL'});
  await elevateTier(srv.base,lid.token,'lifestyle',kantoor.token);
  browser=await pw.chromium.launch(browserOpties(pw));
  const ctx=await browser.newContext({viewport:{width:390,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
  await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_cookieinfo_v1','1');localStorage.setItem('rtg_lang','nl');},lid.token);
  const page=await ctx.newPage(),fouten=letOpFouten(page,[]);
  await page.goto(srv.base+'/apps/attenties.html');
  await page.getByLabel('Naam',{exact:true}).fill('Mara');
  await page.getByLabel('Voorkeuren',{exact:true}).fill('Kunst en boeken');
  await page.waitForSelector('.ds-edge__balk',{state:'attached'});
  if(await page.locator('.ds-edge__ontvouw').isVisible())await page.locator('.ds-edge__ontvouw').click();
  await edgeActies(page);
  await page.locator('#dsEdgeBlad').getByRole('button',{name:'Relatie bewaren',exact:true}).click();
  const relatie=page.getByRole('button',{name:/Mara/});await relatie.waitFor();
  await relatie.focus();await page.keyboard.press('Enter');
  await page.getByLabel('Gift',{exact:true}).fill('Kunstboek');
  await page.getByLabel('Gelegenheid',{exact:true}).fill('Verjaardag');
  await page.getByLabel('Bedrag in euro',{exact:true}).fill('35');
  await page.locator('#gAdd').click();
  await page.locator('.item').filter({hasText:'Kunstboek'}).waitFor();
  const opgeslagen=await post('/api/member/rechterhand/attenties',{},lid.token);
  const mara=opgeslagen.relaties.find(r=>r.naam==='Mara');assert.ok(mara);assert.equal(mara.giften.length,1);assert.equal(mara.giften[0].wat,'Kunstboek');
  await page.reload();await page.getByRole('button',{name:/Mara/}).click();
  await page.locator('.item').filter({hasText:'Kunstboek'}).waitFor();
  await page.getByLabel('Persoonlijke notitie',{exact:true}).fill('Liever een boek dan bloemen');
  await page.locator('#rBewaar').click();
  await page.waitForFunction(()=>document.querySelector('.aandacht-meta').textContent.includes('Liever een boek'));
  for(const width of [390,820,1440]){
   await page.setViewportSize({width,height:900});const gronden=new Set();
   for(const mode of ['licht','donker','bordeaux']){
    await page.evaluate(m=>window.RTGDs.weergave.zet(m),mode);
    gronden.add(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor));
    assert.equal(await page.locator('#gD').evaluate(el=>getComputedStyle(el).colorScheme),mode==='licht'?'light':'dark','native datumveld volgt de weergave');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'past op '+width+'/'+mode);
   }
   assert.equal(gronden.size,3);
   if(process.env.RTG_DS_SCREENSHOTS){fs.mkdirSync('.review/aandacht',{recursive:true});await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:'.review/aandacht/'+width+'.png',fullPage:true});}
  }
  await page.evaluate(()=>document.documentElement.dir='rtl');assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.equal(await page.locator('.ds-edge__balk').count(),1);
  for(const href of await page.evaluate(()=>[...document.styleSheets].map(s=>s.href).filter(Boolean))){const u=new URL(href),paden=u.pathname===PAD?decodeer(u.searchParams.get('f')):[u.pathname];for(const p of paden)assert.match(p,/^\/(ds|fonts)\//);}
  assert.deepEqual(fouten,[]);await ctx.close();
 }finally{if(browser)await browser.close();if(srv)await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
