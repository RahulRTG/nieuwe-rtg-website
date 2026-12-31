/* Garderobe op de echte server: eigen collectie en vakcontacten blijven gescheiden. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten,edgeActies,elevateTier}=require('./helper');
const {openActie}=require('./lib/persoonlijk-ds');
const {decodeer,PAD}=require('../server/middleware/stijlbundel-rij');
const pw=laadPlaywright();
test('Garderobe: bewaren via Edge, herladen en gericht verwijderen', {skip:geenBrowser(pw),timeout:120000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-garderobe-ds-'));let srv,browser;
 try{
  srv=await startServer({env:{NODE_ENV:'test',RTG_DEMO:'1',RTG_AI_UIT:'1',SMTP_URL:'',RTG_DATA_DIR:dir,OFFICE_CODE:'GARDEROBE-LOKAAL'}});
  async function post(url,body,token){const r=await fetch(srv.base+url,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body||{})});assert.equal(r.status,200,url);return r.json();}
  const lid=await post('/api/auth/register',{name:'Garderobe proef',email:'garderobe'+Date.now()+'@x.nl',phone:'0612345678',password:'geheim12345',geboortedatum:'1980-04-04',tier:'rtg'});
  const kantoor=await post('/api/office/login',{code:'GARDEROBE-LOKAAL'});
  await elevateTier(srv.base,lid.token,'lifestyle',kantoor.token);
  browser=await pw.chromium.launch(browserOpties(pw));
  const ctx=await browser.newContext({viewport:{width:390,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
  await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_cookieinfo_v1','1');localStorage.setItem('rtg_lang','nl');},lid.token);
  const page=await ctx.newPage(),fouten=letOpFouten(page,[]);page.setDefaultTimeout(15000);
  await page.goto(srv.base+'/apps/garderobe.html');
  await page.waitForFunction(()=>window.RTGDeel && RTGDeel.delen().includes('uw-vakcontacten'));
  await openActie(page,'Uw garderobe');
  await page.getByLabel('Kledingstuk',{exact:true}).fill('Linnen colbert');
  await page.getByLabel('Kleur',{exact:true}).fill('Donkerblauw');
  await page.getByLabel('Bewaarplek',{exact:true}).fill('Kast boven');
  await page.waitForSelector('.ds-edge__balk',{state:'attached'});
  // Laat de door veldfocus veroorzaakte scroll afhandelen voor Edge wordt geopend.
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  if(await page.locator('.ds-edge__ontvouw').isVisible())await page.locator('.ds-edge__ontvouw').click();
  await edgeActies(page);
  await page.locator('#dsEdgeBlad').getByRole('button',{name:'Kledingstuk bewaren',exact:true}).click();
  await page.locator('#stukken .item').filter({hasText:'Linnen colbert'}).waitFor();
  await page.locator('.ds-deelmenu').waitFor({state:'attached'});
  await openActie(page,'Uw vakcontacten');
  await page.getByLabel('Naam of atelier',{exact:true}).fill('Atelier Linde');
  await page.getByLabel('Plaats',{exact:true}).fill('Amsterdam');
  await page.getByLabel('Telefoon',{exact:true}).fill('0201234567');
  await page.locator('#vAdd').click();
  await page.locator('#vaklui .item').filter({hasText:'Atelier Linde'}).waitFor();
  await page.reload();
  await page.waitForFunction(()=>window.RTGDeel && RTGDeel.delen().includes('uw-vakcontacten'));
  await openActie(page,'Uw garderobe');
  await page.locator('#stukken .item').filter({hasText:'Linnen colbert'}).waitFor();
  await page.locator('.ds-deelmenu').waitFor({state:'attached'});
  await openActie(page,'Uw vakcontacten');
  await page.locator('#vaklui .item').filter({hasText:'Atelier Linde'}).waitFor();
  const opgeslagen=await post('/api/member/rechterhand/garderobe',{},lid.token);
  assert.equal(opgeslagen.stukken.length,1);assert.equal(opgeslagen.stukken[0].waar,'Kast boven');
  assert.equal(opgeslagen.vaklui.length,1);assert.equal(opgeslagen.vaklui[0].naam,'Atelier Linde');
  for(const width of [390,820,1440]){
   await page.setViewportSize({width,height:900});const gronden=new Set();
   for(const mode of ['licht','donker','bordeaux']){
    await page.evaluate(m=>window.RTGDs.weergave.zet(m),mode);
    gronden.add(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor));
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'past op '+width+'/'+mode);
   }
   assert.equal(gronden.size,3);
   if(process.env.RTG_DS_SCREENSHOTS){fs.mkdirSync('.review/garderobe',{recursive:true});await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:'.review/garderobe/'+width+'.png',fullPage:true});}
  }
  await page.evaluate(()=>document.documentElement.dir='rtl');assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.equal(await page.locator('.ds-edge__balk').count(),1);
  for(const href of await page.evaluate(()=>[...document.styleSheets].map(s=>s.href).filter(Boolean))){const u=new URL(href),paden=u.pathname===PAD?decodeer(u.searchParams.get('f')):[u.pathname];for(const p of paden)assert.match(p,/^\/(ds|fonts)\//);}
  await openActie(page,'Uw garderobe');
  await page.getByRole('button',{name:'Kledingstuk verwijderen',exact:true}).click();
  await page.locator('#stukken .item').waitFor({state:'detached'});
  const zonderStuk=await post('/api/member/rechterhand/garderobe',{},lid.token);
  assert.equal(zonderStuk.stukken.length,0);
  assert.equal(zonderStuk.vaklui.length,1,'kledingstuk verwijderen behoudt het vakcontact');
  assert.deepEqual(fouten,[]);await ctx.close();
 }finally{if(browser)await browser.close();if(srv)await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
