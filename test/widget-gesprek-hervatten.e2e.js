/* De widget hervat de bestaande communicatiebron; verzenden blijft bij het gesprek. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const h=require('./helper'),pw=h.laadPlaywright();
test('twee gesprekswidgets behouden hun eigen invoer, bronverwijzing en verzending',{skip:h.geenBrowser(pw)},async()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-widget-comm-'));let srv,browser;
 try {
  srv=await h.startServer({env:{RTG_DATA_DIR:tmp,SMTP_URL:'',RTG_DEMO:'1',RTG_AI_UIT:'1',RTG_EXTERNE_AI_UIT:'1'}});
  async function api(pad,body,token){const r=await fetch(srv.base+'/api/'+pad,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+(token||'')},body:JSON.stringify(body||{})});assert.equal(r.status,200,await r.clone().text());return r.json();}
  async function member(n) {
   const u=await api('auth/register',{name:'Gespreksproef '+n,email:'gespreksproef'+n+'@voorbeeld.test',phone:'061234567'+n,password:'geheim12345',geboortedatum:'1980-01-01',tier:'rtg'});
   const me=await api('auth/me',{},u.token);assert.ok(me.user.id);return {...u,key:'user-'+me.user.id};
  }
  const a=await member(1),b=await member(2),c=await member(3);
  for(const person of [b,c]){await api('member/connect',{key:person.key},a.token);await api('member/connect/respond',{key:a.key,action:'accept'},person.token);}
  const first=(await api('comm/begin',{met:b.key},a.token)).gesprek,second=(await api('comm/begin',{met:c.key},a.token)).gesprek;
  await api('comm/stuur',{id:first.id,tekst:'Bronbericht bij de eerste reis',idem:'widget-comm-start-a'},b.token);
  await api('comm/stuur',{id:second.id,tekst:'Bronbericht bij de tweede reis',idem:'widget-comm-start-b'},c.token);
  browser=await h.startBrowser(pw);const ctx=await browser.newContext({viewport:{width:1440,height:1000},serviceWorkers:'block'});
  await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},a.token);
  const page=await ctx.newPage(),errors=h.letOpFouten(page,[]);await page.goto(srv.base+'/apps/wonen.html');
  await page.locator('.wd-app-controls > summary').click();await page.locator('#wdSearch').fill('Berichten');
  await page.locator('.wd-library [data-widget="comm"] .wd-widget-pin').click();
  const resume=id=>page.locator('.wd-favorites [data-resume-conversation="'+id+'"]');await resume(first.id).click();
  const one=page.frameLocator('iframe[data-widget-instance="widget-1"]');await one.locator('#bubbels').getByText('Bronbericht bij de eerste reis').waitFor();await one.locator('#veld').fill('Mijn vervolg voor de eerste reis');
  await page.waitForFunction(id=>RTGEdgeRahulzicht.lees(window)?.context?.verwijzingen?.some(x=>x.id===id),first.id);
  const projection=await page.evaluate(()=>RTGEdgeRahulzicht.lees(window).context);assert.doesNotMatch(JSON.stringify(projection),/Bronbericht|Mijn vervolg/);
  await page.locator('.wd-focus-head').getByRole('button',{name:'Terug naar uw overzicht'}).click();await resume(second.id).click();
  const two=page.frameLocator('iframe[data-widget-instance="widget-2"]');await two.locator('#bubbels').getByText('Bronbericht bij de tweede reis').waitFor();await two.locator('#veld').fill('Mijn vervolg voor de tweede reis');
  await page.waitForFunction(id=>RTGEdgeRahulzicht.lees(window)?.context?.verwijzingen?.some(x=>x.id===id),second.id);
  await page.locator('nav[data-widget-instances] [data-widget-instance="widget-1"]').click();assert.equal(await one.locator('#veld').inputValue(),'Mijn vervolg voor de eerste reis');
  for(const body of [{ok:true,gesprek:{id:second.id}},{},null]) {
   const wrongAck=r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)});
   await page.route('**/api/comm/stuur',wrongAck);const alert=page.waitForEvent('dialog'),click=one.locator('#stuur').click();const dialog=await alert;assert.match(dialog.message(),/Geen bevestiging|onvolledig/);await dialog.dismiss();await click;
   assert.equal(await one.locator('#veld').inputValue(),'Mijn vervolg voor de eerste reis');await page.unroute('**/api/comm/stuur',wrongAck);
  }
  await page.evaluate(()=>{window.commSignals=[];document.addEventListener('rtg-widget-changed',e=>{if(e.detail?.id==='comm')window.commSignals.push(e.detail);});});
  await one.locator('#stuur').click();await one.locator('#bubbels').getByText('Mijn vervolg voor de eerste reis').waitFor();
  await page.waitForFunction(()=>document.querySelector('.wd-people')?.textContent.includes('Mijn vervolg voor de eerste reis'),null,{timeout:5000});
  await page.waitForFunction(()=>document.querySelector('.wd-favorites [data-widget="comm"]')?.textContent.includes('Mijn vervolg voor de eerste reis'),null,{timeout:5000});
  const signals=await page.evaluate(()=>window.commSignals);assert.ok(signals.length);for(const detail of signals)assert.deepEqual(detail,{id:'comm'});

  const savedA=(await api('comm/gesprek',{id:first.id},b.token)).gesprek,savedB=(await api('comm/gesprek',{id:second.id},c.token)).gesprek;
  assert.equal(savedA.berichten.filter(x=>x.tekst==='Mijn vervolg voor de eerste reis').length,1);assert.equal(savedB.berichten.some(x=>x.tekst.includes('Mijn vervolg')),false);
  await page.locator('nav[data-widget-instances] [data-widget-instance="widget-2"]').click();assert.equal(await two.locator('#veld').inputValue(),'Mijn vervolg voor de tweede reis');
  await two.locator('#draad').screenshot({path:'/tmp/rtg-widget-gesprek.png'});
  const stranger=await browser.newContext({serviceWorkers:'block'});
  await stranger.addInitScript(t=>localStorage.setItem('rtg_member_token',t),b.token);
  const denied=await stranger.newPage();h.letOpFouten(denied,errors);await denied.goto(srv.base+'/apps/comm.html?gesprek='+second.id);
  await denied.getByText('Dit gesprek is niet beschikbaar in uw inbox.',{exact:true}).waitFor();assert.equal(await denied.locator('#draad').isVisible(),false);
  await denied.route('**/api/comm/gesprek',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,gesprek:{id:second.id,titel:'Verkeerde bron',berichten:[{tekst:'Mag niet verschijnen'}]}})}));
  await denied.goto(srv.base+'/apps/comm.html?gesprek='+first.id);await denied.getByText('Dit gesprek is nu niet beschikbaar.',{exact:true}).waitFor();
  assert.equal(await denied.getByText('Mag niet verschijnen',{exact:true}).count(),0);assert.equal(await denied.evaluate(()=>RTGAdaptief.context().object),null);
  await stranger.close();assert.deepEqual(errors,[]);await ctx.close();
 } finally {if(browser)await browser.close();if(srv)await h.stop(srv.child);fs.rmSync(tmp,{recursive:true,force:true});}
});
