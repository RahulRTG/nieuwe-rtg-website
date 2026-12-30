/* De synthetische oefenwereld houdt zijn scenario-owner binnen de native DS-schil. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser}=require('./helper');
const {alleenDs,geenOverloop,beeld}=require('./lib/ds-toets');
const pw=laadPlaywright(),skip=geenBrowser(pw);let srv,browser,token;
test.before(async()=>{if(skip)return;srv=await startServer({env:{RTG_AI_UIT:'1'}});browser=await pw.chromium.launch(browserOpties(pw));const stamp=Date.now();const r=await fetch(srv.base+'/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Magnaat ontwerp',email:'magnaatds'+stamp+'@e.test',phone:'06'+String(stamp).slice(-8),password:'geheim123',geboortedatum:'1986-04-04',tier:'rtg'})});token=(await r.json()).token;assert.ok(token);});
test.after(async()=>{if(browser)await browser.close();if(srv)await stop(srv.child);});
for(const width of [1440,390])test('Magnaat DS: voorzijde en bestaande wereld op '+width,{skip,timeout:90000},async()=>{
 const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
 await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},token);
 const p=await ctx.newPage(),errors=[];require('./helper').letOpFouten(p,errors);
 try{
  await p.goto(srv.base+'/apps/magnaat.html');await p.locator('.ds-edge__balk').waitFor({state:'attached'});await p.waitForFunction(()=>document.querySelector('#mvReputatie').textContent!=='-');
  await alleenDs(p);assert.equal(await p.locator('.app').isVisible(),false);await geenOverloop(p);await beeld(p,'magnaat-voorzijde-'+width);
  await p.locator('[data-mv-diep="vandaag"]').click();await p.waitForFunction(()=>/64,32/.test(document.querySelector('#vnKas').textContent));
  for(const scherm of ['vandaag','wereld','geld','netwerk']){await p.evaluate(x=>go(x),scherm);await geenOverloop(p);}
  await p.evaluate(()=>go('vandaag'));await p.locator('#vnKas').waitFor({state:'visible'});await beeld(p,'magnaat-vandaag-'+width);
  for(const mode of ['licht','donker','bordeaux']){await p.evaluate(m=>RTGDs.weergave.zet(m),mode);await geenOverloop(p);}
  await p.evaluate(()=>{RTGDs.weergave.zet('licht');document.documentElement.dir='rtl';document.documentElement.style.fontSize='32px';});await geenOverloop(p);
  assert.deepEqual(errors,[]);
 }catch(e){await p.screenshot({path:'.review/magnaat-fout-'+width+'.png',fullPage:true});throw e;}finally{await ctx.close();}
});
