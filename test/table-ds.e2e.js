/* Table op de echte server: gasten en menu voorbereiden is geen reservering. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten,edgeActies,elevateTier}=require('./helper');
const {decodeer,PAD}=require('../server/middleware/stijlbundel-rij');
const pw=laadPlaywright();
test('Table: gelegenheid via Edge, gasten en menu, herladen en verwijderen', {skip:geenBrowser(pw),timeout:120000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-table-ds-'));let srv,browser;
 try{
  srv=await startServer({env:{NODE_ENV:'test',RTG_DEMO:'1',RTG_AI_UIT:'1',SMTP_URL:'',RTG_DATA_DIR:dir,OFFICE_CODE:'TABLE-LOKAAL'}});
  async function post(url,body,token){const r=await fetch(srv.base+url,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body||{})});assert.equal(r.status,200,url);return r.json();}
  const lid=await post('/api/auth/register',{name:'Table proef',email:'table'+Date.now()+'@x.nl',phone:'0612345678',password:'geheim12345',geboortedatum:'1980-04-04',tier:'rtg'});
  const kantoor=await post('/api/office/login',{code:'TABLE-LOKAAL'});
  await elevateTier(srv.base,lid.token,'lifestyle',kantoor.token);
  browser=await pw.chromium.launch(browserOpties(pw));
  const ctx=await browser.newContext({viewport:{width:390,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
  await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_cookieinfo_v1','1');localStorage.setItem('rtg_lang','nl');},lid.token);
  const page=await ctx.newPage(),fouten=letOpFouten(page,[]);
  await page.goto(srv.base+'/apps/table.html');
  await page.getByLabel('Naam',{exact:true}).fill('Zomerdiner');
  await page.getByLabel('Locatie',{exact:true}).fill('Thuis');
  await page.getByLabel('Datum',{exact:true}).fill('2027-06-20');
  await page.getByLabel('Tijd',{exact:true}).fill('19:30');
  await page.waitForSelector('.ds-edge__balk',{state:'attached'});
  if(await page.locator('.ds-edge__ontvouw').isVisible())await page.locator('.ds-edge__ontvouw').click();
  await edgeActies(page);
  await page.locator('#dsEdgeBlad').getByRole('button',{name:'Gelegenheid bewaren',exact:true}).click();
  const gelegenheid=page.getByRole('button',{name:/Zomerdiner/});await gelegenheid.waitFor();
  await gelegenheid.focus();await page.keyboard.press('Enter');
  await page.getByLabel('Naam gast',{exact:true}).fill('Mara');
  await page.getByLabel('Tafel',{exact:true}).fill('1');
  await page.getByLabel('Dieetwensen',{exact:true}).fill('Vegetarisch');
  await page.locator('#gAdd').click();
  await page.locator('.item').filter({hasText:'Mara'}).waitFor();
  await page.getByLabel('Gang',{exact:true}).fill('Hoofdgerecht');
  await page.getByLabel('Gerecht',{exact:true}).fill('Risotto');
  await page.locator('#mAdd').click();
  await page.locator('.item').filter({hasText:'Risotto'}).waitFor();
  const opgeslagen=await post('/api/member/rechterhand/table',{},lid.token);
  const diner=opgeslagen.events.find(e=>e.naam==='Zomerdiner');
  assert.ok(diner);assert.equal(diner.gasten.length,1);assert.equal(diner.gasten[0].dieet,'Vegetarisch');assert.equal(diner.menu[0].gerecht,'Risotto');
  await page.reload();await page.getByRole('button',{name:/Zomerdiner/}).click();
  await page.locator('.item').filter({hasText:'Risotto'}).waitFor();
  assert.match(await page.locator('#main').textContent(),/Vegetarisch/);
  for(const width of [390,820,1440]){
   await page.setViewportSize({width,height:900});const gronden=new Set();
   for(const mode of ['licht','donker','bordeaux']){
    await page.evaluate(m=>window.RTGDs.weergave.zet(m),mode);
    gronden.add(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor));
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'past op '+width+'/'+mode);
   }
   assert.equal(gronden.size,3);
   if(process.env.RTG_DS_SCREENSHOTS){fs.mkdirSync('.review/table',{recursive:true});await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:'.review/table/'+width+'.png',fullPage:true});}
  }
  await page.evaluate(()=>document.documentElement.dir='rtl');assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.equal(await page.locator('.ds-edge__balk').count(),1);
  for(const href of await page.evaluate(()=>[...document.styleSheets].map(s=>s.href).filter(Boolean))){const u=new URL(href),paden=u.pathname===PAD?decodeer(u.searchParams.get('f')):[u.pathname];for(const p of paden)assert.match(p,/^\/(ds|fonts)\//);}
  await page.getByRole('button',{name:'Gast verwijderen',exact:true}).click();
  await page.locator('.item').filter({hasText:'Mara'}).waitFor({state:'detached'});
  const zonderGast=await post('/api/member/rechterhand/table',{},lid.token);
  assert.equal(zonderGast.events.find(e=>e.id===diner.id).gasten.length,0);
  assert.equal(zonderGast.events.find(e=>e.id===diner.id).menu.length,1,'gast verwijderen behoudt het menu');
  assert.deepEqual(fouten,[]);await ctx.close();
 }finally{if(browser)await browser.close();if(srv)await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
