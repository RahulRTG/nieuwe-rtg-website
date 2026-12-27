/* Complete app entry, real scanner manual input and two signed-in contexts.
   Synthetic SQLite pilot; no camera, installed PWA or physical-device claim. */
'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const h=require('./helper'), pw=h.laadPlaywright();
test('volledige app bevestigt CONTINUITY via scanner en herstelt intrekking na herladen',
 {skip:h.geenBrowser(pw),timeout:90000},async()=>{
 let srv,browser;
 try {
  srv=await h.startServer({env:{SMTP_URL:'',RTG_STORE:'sqlite',RTG_DROP_CONTINUITY_PILOT:'1',RTG_AI_UIT:'1'}});
  async function api(route,body,token){const r=await fetch(srv.base+route,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+(token||'')},body:JSON.stringify(body||{})});const d=await r.json();assert.equal(r.status,200,route+' '+JSON.stringify(d));return d;}
  const email='continuity-fullapp@example.test',password='continuity-app-123';
  const token=(await api('/api/auth/register',{name:'Continuity app',email,password,phone:'0612456789',geboortedatum:'1990-01-01',tier:'rtg',pasApp:'rtg'})).token;
  const status=await api('/api/onboarding/status',{},token);
  await api('/api/onboarding/teken',{naam:'Continuity app',akkoord:true,contractVersion:status.contract.versie},token);
  const target=(await api('/api/auth/login',{email,password})).token;
  const pw=h.laadPlaywright();browser=await pw.chromium.launch(h.browserOpties(pw));
  const ctx=await browser.newContext({viewport:{width:1440,height:960},serviceWorkers:'block'});
  await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},token);
  const page=await ctx.newPage();page.setDefaultTimeout(25000);const errors=h.letOpFouten(page,[]);
  await page.goto(srv.base+'/apps/app.html?pas=rtg',{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'Werkruimte overdragen',exact:true}).waitFor();
  async function action(p,label,route){const wait=p.waitForResponse(r=>r.url().endsWith(route));await p.getByRole('button',{name:label,exact:true}).click();const r=await wait,d=await r.json();assert.equal(r.status(),200,JSON.stringify(d));return d;}
  await page.getByRole('button',{name:'Aanpassen',exact:true}).click();
  await action(page,'Compact','/api/ik/workspace/zet');
  await page.getByRole('button',{name:'Gereed',exact:true}).click();
  const targetSession=(await api('/api/mijn/sessies',{},target)).huidige;
  await action(page,'Werkruimte overdragen','/api/mijn/sessies');
  await page.getByLabel('Andere eigen inlog').selectOption(targetSession);
  const draft=await action(page,'Opgeslagen indeling voorbereiden','/continuity/prepare');
  assert.ok(draft.checkpoint.composition.order.length>2);
  await action(page,'Dit aanbod bevestigen','/continuity/offer');
  await action(page,'Overdrachtscode tonen','/api/link/cap/maak');
  const code=await page.getByLabel('Code voor de gekozen inlog').inputValue();
  const targetContext=await browser.newContext({viewport:{width:1440,height:960},serviceWorkers:'block'});
  await targetContext.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},target);
  const receiver=await targetContext.newPage();receiver.setDefaultTimeout(25000);const targetErrors=h.letOpFouten(receiver,[]);
  let reads=0,accepts=0;
  receiver.on('request',r=>{if(r.url().endsWith('/continuity/read'))reads++;if(r.url().endsWith('/continuity/accept'))accepts++;});
  await receiver.goto(srv.base+'/apps/app.html?pas=rtg#scan',{waitUntil:'domcontentloaded'});
  await receiver.getByLabel('Code met de hand invoeren').fill(code);
  await receiver.getByRole('button',{name:'Ok',exact:true}).click();
  await action(receiver,'Open in Werkruimte','/continuity/inspect');
  assert.equal(reads,0);assert.equal(accepts,0);
  await action(receiver,'Ontvangst bevestigen','/continuity/accept');assert.equal(reads,0);
  await action(receiver,'Indeling bekijken','/continuity/read');
  await action(receiver,'Deze indeling hier gebruiken','/continuity/read');
  await receiver.getByText('Indeling hier toegepast',{exact:false}).waitFor();
  assert.deepEqual(errors,[]);assert.deepEqual(targetErrors,[]);
  await action(page,'Overdracht intrekken','/continuity/revoke');
  assert.equal((await api('/api/ik/workspace',{},token)).workspace.revision,1, 'toepassing schrijft niet naar de accountbron');
  await receiver.reload();
  await receiver.getByRole('dialog',{name:'Scan een RTG-code'}).getByRole('button',{name:'Sluiten',exact:true}).click();
  await action(receiver,'Bestaande overdrachten','/continuity/list');
  const restored=receiver.waitForResponse(r=>r.url().endsWith('/continuity/status'));
  await receiver.getByRole('button',{name:/^Open aanbod:/}).click();const restoredResponse=await restored;assert.equal(restoredResponse.status(),200);assert.equal((await restoredResponse.json()).status,'REVOKED');
  assert.equal(await receiver.getByRole('button',{name:'Indeling bekijken',exact:true}).isVisible(),false);

  assert.deepEqual(errors,[]);assert.deepEqual(targetErrors,[]);
 }finally{if(browser)await browser.close();if(srv)await h.stopNet(srv.child,10000);}
});
