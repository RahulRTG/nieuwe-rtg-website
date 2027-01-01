'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {startServer,stop,laadPlaywright,startBrowser,geenBrowser,letOpFouten}=require('./helper');
const {gezinAanAccount}=require('./gezinaccount');
const {edgeKeuze}=require('./edge-weergave-helper');
const pw=laadPlaywright();
test('Foundation Edge leest gezinspoorten zonder desktophost of ledentoken', {skip:geenBrowser(pw),timeout:90000},async()=>{
 const srv=await startServer({env:{RTG_AI_UIT:'1',RTF_GEZIN_ACCOUNTPLICHT:'1'}});let browser;
 try {
  const family=await gezinAanAccount(srv.base,{gezinsnaam:'Edge gezin'});
  async function onboarding(path,body={}){
   const response=await fetch(srv.base+'/api/rtf/onboarding/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:family.code,token:family.token,...body})});
   const data=await response.json();assert.equal(response.status,200,JSON.stringify(data));return data;
  }
  const status=await onboarding('status'),velden={};
  status.velden.forEach(v=>{if(v.type!=='kyc')velden[v.id]=v.id==='email'?'widget@example.test':v.id==='land'?'NL':'Ouder';});
  await onboarding('opslaan',{velden});
  assert.equal((await onboarding('teken',{naam:'Ouder',akkoord:true,expectedVersion:status.contract.versie})).klaar,true);
  const r=await fetch(srv.base+'/api/foundation/gezin/klus',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:family.code,token:family.token,titel:'Samen tafel dekken',sterren:2})});
  assert.equal(r.status,200);
  for(const [path,body] of [['/api/rtf/tiener/toets-maak',{vak:'Eigen wiskunde',wat:'Breuken',datum:'2099-01-01'}],['/api/rtf/baby/entry-maak',{tekst:'Samen eerste stapjes'}]]){
   const response=await fetch(srv.base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:family.code,token:family.token,...body})});assert.equal(response.status,200);
  }
  browser=await startBrowser(pw);
  const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block'});
  await ctx.addInitScript(f=>{localStorage.setItem('rtf_sessie',JSON.stringify({code:f.code,token:f.token,profiel:f.profiel}));localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},family);
  const p=await ctx.newPage(),errors=letOpFouten(p,[]);p.setDefaultTimeout(15000);
  await p.goto(srv.base+'/apps/foundation/index.html');
  await p.getByRole('button',{name:'Open Edge',exact:true}).click();
  await edgeKeuze(p,'Edge stand','werkruimte');
  await p.getByRole('button',{name:'Toon Widgets',exact:true}).click();
  await p.getByRole('button',{name:'Wijzig widgets',exact:true}).click();
  for(const id of ['foundation-klusjes','foundation-toetsen','foundation-babyboek','foundation-markt','foundation-index','foundation-campus'])await p.locator('[data-widget-keuze="'+id+'"]').check();
  assert.equal(await p.locator('[data-widget-keuze="horeca"]').count(),0);
  assert.equal(await p.locator('[data-widget-keuze="foundation-geven"]').count(),0,'zelfde wereld verleent geen ledenrechten');
  await p.locator('[data-widget-keuze="foundation-geld-later"]').check();
  await p.locator('[data-widget-keuze="foundation-gevoel"]').check();
  for(const id of ['foundation-arena','foundation-societeit','spelen-pas-foundation-open-magnaat'])await p.locator('[data-widget-keuze="'+id+'"]').check();
  await p.getByRole('button',{name:'Wijzig widgets',exact:true}).click();
  const widget=p.locator('.ds-edgewerk__widgets [data-widget="foundation-klusjes"]');
  await widget.scrollIntoViewIfNeeded();await widget.locator('[data-state="ready"]').waitFor();
  assert.match(await widget.innerText(),/Samen tafel dekken/);
  for(const [id,text] of [['foundation-toetsen','Eigen wiskunde'],['foundation-babyboek','Samen eerste stapjes']]){
   const card=p.locator('.ds-edgewerk__widgets [data-widget="'+id+'"]');await card.scrollIntoViewIfNeeded();await card.locator('[data-state="ready"]').waitFor();assert.ok((await card.innerText()).includes(text));
  }
  const market=p.locator('.ds-edgewerk__widgets [data-widget="foundation-markt"]');await market.scrollIntoViewIfNeeded();await market.locator('[data-state="ready"][data-content-state="empty"]').waitFor();
  const gevoel=p.locator('.ds-edgewerk__widgets [data-widget="foundation-gevoel"]');
  await gevoel.scrollIntoViewIfNeeded();await gevoel.locator('[data-state="locked"]').waitFor();
  const geld=p.locator('.ds-edgewerk__widgets [data-widget="foundation-geld-later"]');
  await geld.scrollIntoViewIfNeeded();await geld.locator('[data-state="ready"]').waitFor();
  for(const id of ['foundation-arena','foundation-societeit','spelen-pas-foundation-open-magnaat']){
   const card=p.locator('.ds-edgewerk__widgets [data-widget="'+id+'"]');await card.scrollIntoViewIfNeeded();
   await card.locator('[data-state="ready"][data-content-state="empty"]').waitFor();
   assert.ok((await card.innerText()).includes('Uw partijen en uitnodigingen'));
  }
  const installed=p.locator('.ds-edgewerk__widgets [data-widget="foundation-index"]');
  await installed.scrollIntoViewIfNeeded();await installed.locator('[data-state="ready"]').waitFor();
  const campus=p.locator('.ds-edgewerk__widgets [data-widget="foundation-campus"]');
  await campus.scrollIntoViewIfNeeded();await campus.locator('[data-state="locked"]').waitFor();
  assert.equal(await p.evaluate(()=>localStorage.getItem('rtg_member_token')),null);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  assert.deepEqual(errors,[]);await ctx.close();
 }finally{if(browser)await browser.close();await stop(srv);}
});
