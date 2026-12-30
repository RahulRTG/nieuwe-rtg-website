/* Native DS op de laatste account- en werkhosts, met echte sessies. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const h=require('./helper'),{alleenDs,geenOverloop,beeld}=require('./lib/ds-toets');
const pw=h.laadPlaywright(),skip=h.geenBrowser(pw);let srv,browser,keys;
const routes={lid:'/apps/app.html',kantoor:'/apps/kantoren.html?kamer=reisbureau',zaak:'/apps/leverancier.html'};
async function post(p,b){const r=await fetch(srv.base+p,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)});return r.json();}
test.before(async()=>{if(skip)return;srv=await h.startServer({env:{RTG_AI_UIT:'1'}});browser=await pw.chromium.launch(h.browserOpties(pw));const t=Date.now();const lid=await post('/api/auth/register',{name:'Ontwerptoets',email:'hostds'+t+'@e.test',phone:'06'+String(t).slice(-8),password:'geheim123',geboortedatum:'1985-04-04',tier:'rtg'});assert.ok(lid.token);const office=await h.kantoorAlsPersoon(srv.base);const roster=await post('/api/supplier/roster',{code:'KIKUNOI'}),man=roster.staff.find(x=>x.role==='manager'),sup=await post('/api/supplier/login',{code:'KIKUNOI',staffId:man.id,pin:'1234'});assert.ok(sup.token);keys={lid:{rtg_member_token:lid.token},kantoor:{rtg_office_token:office},zaak:{rtg_sup_token:sup.token}};});
test.after(async()=>{if(browser)await browser.close();if(srv)await h.stop(srv.child);});
for(const role of Object.keys(routes))for(const width of [1440,390])test(role+' native DS op '+width,{skip,timeout:90000},async()=>{
 const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
 await ctx.addInitScript(k=>{for(const[n,v]of Object.entries(k))localStorage.setItem(n,v);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},keys[role]);
 // This probe covers the restored shell; signed onboarding has its own existing chain.
 if(role==='lid')await ctx.route('**/api/onboarding/status',r=>r.fulfill({status:200,json:{klaar:true}}));
 const p=await ctx.newPage(),errors=[];require('./helper').letOpFouten(p,errors);
 try{
  await p.goto(srv.base+routes[role]);await p.locator('.ds-edge__balk').waitFor({state:'attached'});
  if(role==='kantoor')await p.locator('#rp-titel').waitFor();else await p.locator('#app.active').waitFor();
  await alleenDs(p);await geenOverloop(p);await beeld(p,'host-'+role+'-'+width);
  if(role==='lid'){assert.equal(await p.locator('#rtgCommand .cmd-balk').isVisible(),false,'geen tweede mobiele onderbalk naast Edge');await h.edgeActies(p);await p.locator('#dsEdgeBlad').getByRole('button',{name:'Persoonlijke werkruimte',exact:true}).click();await p.waitForFunction(()=>document.querySelector('#rtgCommand').dataset.rtgSecondScreen==='panel');await p.locator('.rtg-ss-header').waitFor({state:'visible'});await p.locator('.rtg-ss-close').click();await p.waitForFunction(()=>document.querySelector('#rtgCommand').dataset.rtgSecondScreen==='peek');}
  if(role==='kantoor'){await p.locator('#rp-titel').fill('Mijn onopgeslagen reis');await p.locator('#rp-basis').click();assert.equal(await p.locator('#rp-onderdelen > li').count(),8);}
  if(role==='zaak'){await p.getByRole('button',{name:'Orders',exact:true}).first().click();await p.locator('.view[data-view="orders"]').waitFor();}
  for(const mode of ['licht','donker','bordeaux']){await p.evaluate(m=>RTGDs.weergave.zet(m),mode);await geenOverloop(p);}
  await p.evaluate(()=>{RTGDs.weergave.zet('licht');document.documentElement.dir='rtl';document.documentElement.style.fontSize='32px';});await geenOverloop(p);
  if(role==='kantoor')assert.equal(await p.locator('#rp-titel').inputValue(),'Mijn onopgeslagen reis');
  assert.deepEqual(errors,[]);
 }catch(e){await p.screenshot({path:'.review/host-fout-'+role+'-'+width+'.png',fullPage:true});throw e;}finally{await ctx.close();}
});
