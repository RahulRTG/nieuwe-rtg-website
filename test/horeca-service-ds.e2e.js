/* Service en PDA behouden echte bronstanden, Edge, thema's en toegang. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop}=require('./lib/ds-toets');
const pw=laadPlaywright();
test('Horeca service: echte zaakbron, Edge leest zonder mutatie en responsive bediening',{skip:geenBrowser(pw),timeout:90000},async()=>{
 const srv=await startServer({env:{SMTP_URL:'',RTG_EXTERNE_AI_UIT:'1'}}),browser=await pw.chromium.launch(browserOpties(pw));
 const post=async(p,b,t)=>{const r=await fetch(srv.base+p,{method:'POST',headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:JSON.stringify(b||{})});assert.equal(r.status,200);return r.json();};
 try{
 const roster=await post('/api/supplier/roster',{code:'HOSHI'}),mgr=roster.staff.find(x=>x.role==='manager'),token=(await post('/api/supplier/login',{code:'HOSHI',staffId:mgr.id,pin:'1234'})).token;
 const ctx=await browser.newContext({viewport:{width:390,height:1000},serviceWorkers:'block',reducedMotion:'reduce'});
 await ctx.addInitScript(t=>{localStorage.setItem('rtg_sup_token',t);localStorage.setItem('rtg_cookieinfo_v1','1');},token);
 const p=await ctx.newPage(),errors=[],mutaties=[];
 p.on('request',r=>{if(r.method()==='POST'&&/\/horeca\/(?:rekening\/|gang\/|verzoeken\/zet|pas\/(?:pak|los|uit)|wave\/activeer|venue\/|recovery\/|dish-twin\/|arrival\/promise)/.test(r.url()))mutaties.push(new URL(r.url()).pathname);});p.setDefaultTimeout(10000);letOpFouten(p,errors);
 for(const name of ['horeca','horeca-pda']){
  await p.goto(srv.base+'/apps/'+name+'.html');
  if(name==='horeca'){
   await p.locator('#svEdit').waitFor();await openActie(p,'Open de keuken');assert.equal(await p.locator('#vKeuken').isVisible(),true);assert.equal(await p.locator('#vZaal').isVisible(),false);
   await openActie(p,'Open de zaal');assert.equal(await p.locator('#vZaal').isVisible(),true);
   await openActie(p,'Bekijk de gerechten');await p.locator('#dtDishes').waitFor();await openActie(p,'Bekijk de gerechten');assert.equal(await p.locator('#dtDishes').isVisible(),false);
   await openActie(p,'Lees de service opnieuw');
  }else{await p.locator('#pModi button').first().waitFor();await openActie(p,'Lees de werklijst opnieuw');}
  await weergaven(p,name+'-service');await p.setViewportSize({width:390,height:1000});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
 }
 assert.deepEqual(errors,[]);assert.deepEqual(mutaties,[],'Edge-leesacties schrijven geen bestelling, publicatie of servicebesluit');await ctx.close();
 const g=await browser.newPage();await g.goto(srv.base+'/apps/horeca.html');await g.locator('.rtgdeur').waitFor();await g.goto(srv.base+'/apps/horeca-pda.html');await g.locator('.rtgdeur').waitFor();await g.close();
 }finally{await browser.close();await stop(srv.child);}
});
