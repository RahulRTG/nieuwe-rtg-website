/* Eigen Table-bron, twee frames en bevestigde mutaties; geen externe reservering. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const h=require('./helper'),pw=h.laadPlaywright();
test('Table hervat twee gelegenheden met eigen invoer, bronherstel en begrensde Edge-context',{skip:h.geenBrowser(pw)},async()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-widget-table-'));let srv,browser;
 try{
  srv=await h.startServer({env:{RTG_DATA_DIR:tmp,SMTP_URL:'',RTG_AI_UIT:'1',RTG_EXTERNE_AI_UIT:'1'}});
  async function api(pad,body,token){const r=await fetch(srv.base+'/api/'+pad,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+(token||'')},body:JSON.stringify(body||{})});assert.equal(r.status,200,await r.clone().text());return r.json();}
  const user=await api('auth/register',{name:'Widget Table',email:'widgettable@voorbeeld.test',phone:'0612345678',password:'geheim12345',geboortedatum:'1980-01-01',tier:'rtg'}),token=user.token;
  await h.elevateTier(srv.base,token,'lifestyle'); const route='member/rechterhand/';
  const first=(await api(route+'table/zet',{naam:'Eerste diner',locatie:'Privélocatie A'},token)).event;
  const second=(await api(route+'table/zet',{naam:'Tweede diner',locatie:'Privélocatie B'},token)).event;
  browser=await h.startBrowser(pw);const ctx=await browser.newContext({viewport:{width:1440,height:1000},serviceWorkers:'block'});
  await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},token);
  const page=await ctx.newPage(),errors=h.letOpFouten(page,[]);await page.goto(srv.base+'/apps/wonen.html');
  await page.locator('.wd-app-controls > summary').click();await page.locator('#wdSearch').fill('Table');
  await page.locator('.wd-library [data-widget="table"] .wd-widget-pin').click();
  await page.locator('.wd-favorites [data-resume-occasion="'+first.id+'"]').click();
  const one=page.frameLocator('iframe[data-widget-instance="widget-1"]');await one.locator('#gN').waitFor();
  await page.waitForFunction(id=>RTGEdgeRahulzicht.lees(window)?.context?.verwijzingen?.some(x=>x.id===id&&x.soort==='table'),first.id);
  assert.doesNotMatch(JSON.stringify(await page.evaluate(()=>RTGEdgeRahulzicht.lees(window).context)),/Eerste diner|Privélocatie/);
  await page.locator('.wd-focus-head').getByRole('button',{name:'Terug naar uw overzicht'}).click();
  await page.locator('.wd-favorites [data-resume-occasion="'+second.id+'"]').click();
  const two=page.frameLocator('iframe[data-widget-instance="widget-2"]');await two.locator('#gN').fill('Tweede eigen gastconcept');
  await page.locator('nav[data-widget-instances] [data-widget-instance="widget-1"]').click();
  let release,received;const arrival=new Promise(r=>received=r),held=new Promise(r=>release=r);
  await page.route('**/api/member/rechterhand/table/gast',async r=>{const response=await r.fetch();received();await held;await r.fulfill({response});});
  await one.locator('#gN').fill('Eerste echte gast');await one.locator('#gDi').fill('Privé dieet');await one.locator('#gAdd').click();await arrival;
  await one.locator('#gN').fill('Volgende gast');await one.locator('#mGe').fill('Eigen menuconcept');release();
  await one.locator('.item').getByText('Eerste echte gast',{exact:true}).waitFor();
  assert.equal(await one.locator('#gN').inputValue(),'Volgende gast');assert.equal(await one.locator('#gDi').inputValue(),'');
  assert.equal(await one.locator('#mGe').inputValue(),'Eigen menuconcept');assert.equal(await two.locator('#gN').inputValue(),'Tweede eigen gastconcept');
  await page.waitForFunction(id=>document.querySelector('.wd-favorites [data-resume-occasion="'+id+'"]')?.closest('.wd-data-row')?.textContent.includes('1 gast'),first.id,{timeout:5000});
  let events=(await api(route+'table',{},token)).events;assert.equal(events.find(x=>x.id===first.id).gasten.length,1);assert.equal(events.find(x=>x.id===second.id).gasten.length,0);
  await page.unroute('**/api/member/rechterhand/table/gast');
  await one.locator('#mAdd').click();await one.locator('.item').getByText('Eigen menuconcept',{exact:true}).waitFor();assert.equal(await one.locator('#gN').inputValue(),'Volgende gast');
  await page.route('**/api/member/rechterhand/table/gast',r=>r.fulfill({json:{ok:false}}));
  await one.locator('#gAdd').click();await one.locator('#bronHerstel').waitFor();assert.equal(await one.locator('#gAdd').isDisabled(),true);assert.equal(await one.locator('#gN').inputValue(),'Volgende gast');
  await page.unroute('**/api/member/rechterhand/table/gast');await one.locator('#bronHerstel button').click();await one.locator('#gAdd:not([disabled])').waitFor();assert.equal(await one.locator('#gN').inputValue(),'Volgende gast');
  await one.locator('#main').screenshot({path:'/tmp/rtg-widget-table.png'});
  const general=await ctx.newPage();h.letOpFouten(general,errors);await general.goto(srv.base+'/apps/table.html');
  await general.locator('#nN').fill('Derde diner');await general.locator('#nDoe').click();
  /* Table toont een deel tegelijk (shared/deelmenu.js): eerst het deel Gelegenheden openen, dan pas de kaart kiezen. */
  await general.locator('.ev').filter({hasText:'Derde diner'}).waitFor({state:'attached'});
  await general.waitForFunction(()=>window.RTGDeel&&RTGDeel.delen().includes('gelegenheden'));await general.evaluate(()=>RTGDeel.open('gelegenheden'));
  await general.locator('.ev').filter({hasText:'Derde diner'}).click();await general.locator('#gN').waitFor();
  assert.equal((await api(route+'table',{},token)).events.length,3);
  await api(route+'table/weg',{id:first.id},token);
  const missing=await ctx.newPage();h.letOpFouten(missing,errors);await missing.goto(srv.base+'/apps/table.html?gelegenheid='+first.id);
  await missing.getByText('Deze gelegenheid is niet beschikbaar in uw eigen dossier.',{exact:true}).waitFor();assert.equal(await missing.locator('#gAdd').count(),0);assert.equal(await missing.evaluate(()=>RTGAdaptief.context().object),null);
  await missing.evaluate(()=>localStorage.setItem('rtg_member_token','andere-sessie'));
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('iframe[data-widget-instance]')).every(f=>!f.contentDocument?.querySelector('#gN')));
  assert.deepEqual(errors,[]);await ctx.close();
 }finally{if(browser)await browser.close();if(srv)await h.stop(srv.child);fs.rmSync(tmp,{recursive:true,force:true});}
});
