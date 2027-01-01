/* Identiteitsregie: Edge bereidt alleen voor; echte bronnen bewaren toestemming en weigering. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop}=require('./lib/ds-toets');
const pw=laadPlaywright();
test('RTG iD en toegang: centrale weergaven, voorbereiding en bevestigde weigering',{skip:geenBrowser(pw)},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-idregie-ds-'));
 const srv=await startServer({env:{RTG_DATA_DIR:dir,SMTP_URL:'',RTG_AI_UIT:'1'}});let browser;
 const post=async(pad,body,token)=>{
  const r=await fetch(srv.base+pad,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body||{})});
  return {status:r.status,body:await r.json()};
 };
 try{
  const reg=await post('/api/auth/register',{name:'Identiteit DS',email:'idregie@example.test',phone:'0612345629',password:'geheim12345',geboortedatum:'1990-03-03',tier:'rtg',pasApp:'rtg'});
  assert.ok(reg.body.token);const token=reg.body.token;
  const aan=await post('/api/mijn/post/zet',{soort:'aanbiedingen',kanalen:['email'],bron:'toets'},token);assert.equal(aan.status,200);
  browser=await pw.chromium.launch(browserOpties(pw));const p=await browser.newPage({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'}),errors=[];
  letOpFouten(p,errors);await p.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_cookieinfo_v1','1');localStorage.setItem('rtg_lang','nl');},token);
  await p.goto(srv.base+'/apps/rtgid.html');await p.locator('#codeIn').waitFor();await weergaven(p,'idregie');
  let uitvoeringen=0;p.on('request',r=>{if(/\/api\/rtgid\/(machtig|bevestig|weiger)$/.test(r.url()))uitvoeringen++;});
  await openActie(p,'Machtiging voorbereiden');assert.equal(await p.locator('#mCode').evaluate(e=>e===document.activeElement),true);assert.equal(uitvoeringen,0);
  await openActie(p,'Koppelcode invoeren');assert.equal(await p.locator('#codeIn').evaluate(e=>e===document.activeElement),true);
  const start=await post('/api/rtgid/start',{dienst:'MijnOverheid',attributen:['codenaam'],idem:'ds-idregie-weigering-0001'});assert.equal(start.status,200);
  await p.locator('#codeIn').fill(start.body.code);await p.locator('#codeForm button').click();await p.locator('#koppelKaart').waitFor();assert.equal(await p.locator('#kBevestig').isDisabled(),true);
  await weergaven(p,'idregie-koppel');
  await p.route('**/api/rtgid/weiger',r=>r.fulfill({status:409,contentType:'application/json',body:JSON.stringify({error:'Weigering niet bevestigd door de bron.'})}));
  await p.locator('#kWeiger').click();await p.waitForFunction(()=>document.querySelector('#melding').textContent.includes('niet bevestigd'));
  assert.equal(await p.locator('#koppelKaart').isVisible(),true);assert.doesNotMatch(await p.locator('#melding').innerText(),/er is niets gedeeld/);
  await p.unroute('**/api/rtgid/weiger');
  await p.route('**/api/rtgid/weiger',r=>r.fulfill({status:200,contentType:'application/json',body:'{}'}));
  await p.locator('#kWeiger').click();await p.waitForFunction(()=>document.querySelector('#melding').textContent.includes('Weigeren is nog niet bevestigd'));
  assert.equal(await p.locator('#koppelKaart').isVisible(),true,'HTTP 200 zonder bronbewijs is geen bevestiging');
  await p.unroute('**/api/rtgid/weiger');await p.locator('#kWeiger').click();await p.locator('#koppelKaart').waitFor({state:'hidden'});
  const status=await post('/api/rtgid/status',{koppelId:start.body.koppelId});assert.equal(status.status,200);assert.equal(status.body.stand,'geweigerd');
  await p.goto(srv.base+'/apps/mijn-relaties.html');await p.locator('article.partij').waitFor();await weergaven(p,'toegangsregie');
  await openActie(p,'Toegang per soort');await p.locator('#soort').waitFor();await openActie(p,'Toegang per partij');await p.locator('article.partij').waitFor();
  await openActie(p,'Inzagegeschiedenis bekijken');assert.equal(await p.locator('#kaartKop').evaluate(e=>e===document.activeElement),true);
  await weergaven(p,'toegangsregie-inzage');
  const relaties=await post('/api/toestemming/relaties',{},token);assert.ok(relaties.body.relaties.some(x=>x.partij==='rtg'),'Edge heeft geen toestemming ingetrokken');
  for(const url of ['/apps/rtgid.html','/apps/mijn-relaties.html']){
   await p.goto(srv.base+url);await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await geenOverloop(p);
  }
  assert.deepEqual(errors,[]);
 }finally{if(browser)await browser.close();await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
