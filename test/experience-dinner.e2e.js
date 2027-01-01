/* Browserbewijs van de pilot, met echte server en echte domeinmutaties.
   Een verloren HTTP-antwoord wordt gesimuleerd nadat de server heeft verwerkt. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const h=require('./helper');let srv,token,supplier;
const pw=h.laadPlaywright();
async function api(route,body={},auth=token){const r=await fetch(srv.base+route,{method:'POST',headers:{'content-type':'application/json',...(auth?{Authorization:'Bearer '+auth}:{})},body:JSON.stringify(body)});const d=await r.json();assert.equal(r.status,200,JSON.stringify(d));return d;}
test.before(async()=>{
 assert.ok(pw,'Een echte browser is vereist voor Experience Proof.');
 srv=await h.startServer({env:{SMTP_URL:'',RTG_AI_UIT:'1'}});
 const reg=await api('/api/auth/register',{name:'Avondproef',email:'experience-browser-'+Date.now()+'@example.test',phone:'0612345678',password:'geheim12345',geboortedatum:'1980-01-01',tier:'rtg',pasApp:'rtg'},null);
 token=reg.token;assert.equal(reg.state.user.tier,'guest');
 await h.keurLidGoed(srv.base,token,reg.state.user.codename,'1980-01-01');
 const status=await api('/api/onboarding/status');await api('/api/onboarding/teken',{naam:'Avondproef',akkoord:true,contractVersion:status.contract.versie});
 const roster=await api('/api/supplier/roster',{code:'KIKUNOI'},null),manager=roster.staff.find(x=>x.role==='manager');
 supplier=(await api('/api/supplier/login',{code:'KIKUNOI',staffId:manager.id,pin:'1234'},null)).token;
});
test.after(async()=>{if(srv)await h.stop(srv.child);});
for(const width of [390,1440])test(width+'px: context, verloren antwoord, broncontrole, bevestiging en agenda',async()=>{
 const browser=await pw.chromium.launch(h.browserOpties(pw));
 try{
  const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
  await ctx.addInitScript(token=>{localStorage.setItem('rtg_member_token',token);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},token);
  const page=await ctx.newPage(),errors=[];page.setDefaultTimeout(12000);h.letOpFouten(page,errors);
  await page.goto(await h.pasAppAdres(srv.base,token));await h.wachtOpSchil(page);
  await page.getByRole('button',{name:'Open Edge',exact:true}).click();
  await require('./edge-weergave-helper').edgeKeuze(page,'Edge stand','werkruimte');
  if(width<1024) await page.getByRole('button',{name:'Toon Werelden',exact:true}).click();
  else await page.getByRole('button',{name:'Open LivingOS',exact:true}).click();
  await page.getByRole('navigation',{name:'Navigatie living',exact:true}).getByRole('button',{name:'Food Court',exact:true}).click();
  await page.getByRole('button',{name:'Werk in Food Court',exact:true}).click();
  const host=page.locator('.ds-edgewereld__app:not([hidden]) iframe');
  await host.waitFor();
  await page.waitForFunction(()=>{const f=document.querySelector('.ds-edgewereld__app:not([hidden]) iframe');return f&&f.contentWindow.location.pathname==='/apps/foodcourt.html';});
  const app=page.frames().find(frame=>new URL(frame.url()).pathname==='/apps/foodcourt.html');
  assert.ok(app,'Food Court is werkelijk geopend als werkblad');
  assert.equal(await page.locator('.ds-edge').count(),1,'één Edge opent Food Court op elk formaat');
  await app.waitForSelector('.resto[data-code="KIKUNOI"]');
  const layout=await page.locator('.ds-edgewereld__app:visible,.ds-edgewereld__app:visible iframe:visible').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return{node:n.className||n.tagName,x:r.x,width:r.width,right:r.right,height:r.height};}));
  assert.equal(layout.length,2,'één zichtbaar native werkblad en één appkader');
  assert.ok(layout.every(n=>n.width>0&&n.height>0&&n.x>=0&&n.right<=width+2),'werkblad past in het venster: '+JSON.stringify(layout));
  if(width>=1000){
   const gesprek=await page.locator('.ds-edgewerk__gesprek').boundingBox();
   assert.ok(gesprek&&layout.every(n=>n.right<=gesprek.x+1),'app en gesprek overlappen niet: '+JSON.stringify({gesprek,layout}));
  }

  await app.locator('#intentRemember').check();
  fs.mkdirSync(path.join(__dirname,'../artifacts/experience'),{recursive:true});
  await app.locator('.resto[data-code="KIKUNOI"]').scrollIntoViewIfNeeded();
  await page.screenshot({path:path.join(__dirname,'../artifacts/experience/before-'+width+'.png')});
  await app.locator('.resto[data-code="KIKUNOI"]').click();
  const date=new Date(Date.now()+(width===390?3:4)*86400000).toISOString().slice(0,10);
  await app.locator('#rDatum').fill(date);await app.locator('#rDatum').dispatchEvent('change');
  await app.locator('#rPlus').click();await app.waitForSelector('.slot:not([disabled])');
  await app.locator('#bladTerug').click();
  await app.locator('.resto[data-code="KIKUNOI"]').click();
  assert.equal(await app.locator('#rDatum').inputValue(),date);assert.equal(await app.locator('#rAantal').textContent(),'3');
  // Reloading the embedded page restores only explicit, still valid intent.
  await app.goto(srv.base+'/apps/foodcourt.html');await app.waitForSelector('.resto[data-code="KIKUNOI"]');
  await app.locator('.resto[data-code="KIKUNOI"]').click();
  assert.equal(await app.locator('#rDatum').inputValue(),date);assert.equal(await app.locator('#rAantal').textContent(),'3');
  await app.waitForSelector('.slot[data-tijd="19:00"]:not([disabled])');
  await app.locator('.slot[data-tijd="19:00"]').click();
  assert.match(await app.locator('#rSummary').textContent(),/3 personen/);
  let calls=0;
  await page.route('**/api/reserveer',async route=>{calls++;await route.fetch();await route.abort('failed');});
  await app.locator('#rSubmit').click();await app.waitForSelector('#rCheck:not([hidden])');
  assert.equal(calls,1);assert.match(await app.locator('#rStatus').textContent(),/onbekend/);
  assert.equal(await app.locator('#rDatum').inputValue(),date);
  await app.locator('#rCheck').click();await app.waitForSelector('#rAgenda:not([hidden])');
  assert.match(await app.locator('#rStatus').textContent(),/nog niet bevestigd/);
  const reservations=(await api('/api/reserveringen/mijn')).reserveringen.filter(r=>r.datum===date&&r.tijd==='19:00');
  assert.equal(reservations.length,1);assert.equal(reservations[0].personen,3);
  assert.equal(await app.evaluate(()=>JSON.parse(sessionStorage.getItem('rtg.intent.v1')).rows.filter(r=>r.status==='ACTIVE').length),0);
  await api('/api/supplier/reservering/beslis',{id:reservations[0].id,action:'bevestig'},supplier);
  await app.locator('#rAgenda').click();
  await app.waitForURL('**/apps/agenda.html?datum='+date,{waitUntil:'domcontentloaded'});
  await app.waitForFunction(()=>document.body.innerText.includes('Tafel bij')&&document.body.innerText.includes('bevestigd'));
  /* Agenda is inmiddels een volledig DS-scherm. Wacht op het gedeelde
     schilcontract: gemigreerde schermen hebben de centrale DS Edge, terwijl
     nog niet gemigreerde schermen de Adaptive Edge houden. De pilot mag geen
     legacy-runtime terugvragen op een scherm waar die bewust is verwijderd. */
  await app.locator('html.ds-ingebed').waitFor({state:'attached'});
  assert.equal(await app.locator('.ds-edge__balk:visible,.rtg-adaptive-bar:visible').count(),0,'het werkblad tekent geen tweede Edge');
  assert.equal(await page.locator('.ds-edge').count(),1,
    'de agenda houdt precies één centrale Edge');
  assert.ok(await app.locator('.litem .wat').first().evaluate(el=>el.getBoundingClientRect().width)>=120,'afspraaktitel houdt leesruimte');
  assert.ok(!(await app.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2)),'geen horizontale overflow');
  assert.deepEqual(errors,[]);
  const out=path.join(__dirname,'../artifacts/experience');fs.mkdirSync(out,{recursive:true});
  await page.screenshot({path:path.join(out,'dinner-'+width+'.png')});
 }finally{await browser.close();}
});
