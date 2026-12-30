/* De zichtbare Travel-reis: voorbereiding, antwoordverlies, broncontrole,
   menselijke bevestiging en terugvinden in het reisoverzicht. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),h=require('./helper');
const pw=h.laadPlaywright();let srv,office,motor;
async function api(route,body={},token){const r=await fetch(srv.base+route,{method:'POST',headers:{'content-type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});const d=await r.json();assert.equal(r.status,200,JSON.stringify(d));return d;}
test.before(async()=>{assert.ok(pw,'Travel Proof vereist een echte browser.');motor=await require('./lib/echte-motor').startEchteMotor();srv=await h.startServer({env:{SMTP_URL:'',RTG_AI_UIT:'1',RTG_MOTOR_REKEN_URL:motor.url,RTG_EDGE_RUST:'motor'}});office=await h.kantoorAlsPersoon(srv.base);assert.ok(office);});
test.after(async()=>{try{if(srv)await h.stop(srv.child);}finally{if(motor)motor.stop();}});
for(const width of [390,1440])test(width+'px: Travel bewaart context, herstelt antwoordverlies en toont de bevestigde reis',async()=>{
 /* Deze proef meet Travel, niet de betaalprovider. Gebruik daarom de expliciete
    betaalde testpersona; registratie alleen levert terecht een gratis account. */
 const token=(await api('/api/login',{tier:'rtg',pasApp:'rtg'})).token;
 const bestaandeRefs=new Set((await api('/api/reisbureau/mijn',{},token)).aanvragen.map(x=>x.ref));
 const browser=await h.startBrowser(pw);
 try{
  const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
  await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},token);
  const page=await ctx.newPage(),errors=[];page.setDefaultTimeout(15000);h.letOpFouten(page,errors);
  /* TravelOS staat op het RTG Design System (TRAVELOS-MIGRATIE.md): de ingang
     naar het reisbureau is de beeldkaart Reisinspiratie in de Collectie van
     het huis, op telefoon en desktop dezelfde weg. Er is precies een Edge, die
     van het scherm zelf; de reisapp opent in hetzelfde venster. */
  await page.goto(srv.base+'/apps/reizen.html',{waitUntil:'domcontentloaded'});
  await page.waitForSelector('.ds-edge__balk [data-ds-edge="rahul"]', { state: 'attached' });
  assert.equal(await page.locator('.ds-edge').count(),1,'één Edge rondom TravelOS');
  await page.locator('.ds-kaart--beeld[href="/apps/reisbureau.html"]').click();
  await page.waitForURL('**/apps/reisbureau.html');
  const app=page.mainFrame();
  /* Ook het reisbureau staat op het Design System; zijn Edge ligt op 390 px
     als vaste balk onderin, dus deze toets bedient de onderste knoppen met het
     toetsenbord, een even echte weg. */
  const druk=async sel=>{await app.locator(sel).focus();await app.locator(sel).press('Enter');};
  await app.waitForSelector('html[data-ds] #lijst [data-id]');
  await app.locator('#lijst [data-id="ibiza-jetset"]').click();
  const date=new Date(Date.now()+30*86400000).toISOString().slice(0,10);
  await app.locator('#rDatum').fill(date);await app.locator('#rPlus').click();
  await app.locator('#travelRemember').check();await app.locator('#rNotitie').fill('Wens blijft alleen in dit formulier');
  await app.locator('#bladTerug').click();await app.locator('#lijst [data-id="ibiza-jetset"]').click();
  assert.equal(await app.locator('#rDatum').inputValue(),date);assert.equal(await app.locator('#rAantal').textContent(),'3');
  await app.goto(srv.base+'/apps/reisbureau.html');await app.locator('#lijst [data-id="ibiza-jetset"]').click();
  assert.equal(await app.locator('#rDatum').inputValue(),date);assert.equal(await app.locator('#rAantal').textContent(),'3');
  assert.equal(await app.locator('#rNotitie').inputValue(),'','vrije tekst wordt niet opgeslagen');
  let sends=0;
  const out=path.join(__dirname,'../artifacts/experience');fs.mkdirSync(out,{recursive:true});
  await page.screenshot({path:path.join(out,'travel-form-'+width+'.png')});
  await page.route('**/api/member/doe/eap/confirm',async route=>{sends++;const response=await route.fetch();assert.equal(response.status(),200);await route.abort('failed');});
  await app.locator('#rReview').click();await app.locator('#rBoek').waitFor({state:'visible'});assert.equal(sends,0,'controleren verstuurt niets');
  assert.match(await app.locator('#rSummary').textContent(),/3 reizigers/);
  await app.locator('#rBoek').click();await app.waitForSelector('#rCheck:not([hidden])');
  assert.match(await app.locator('#rStatus').textContent(),/onbekend/);assert.equal(sends,1);
  assert.equal(await app.locator('#rBoek').isDisabled(),true);assert.equal(await app.locator('#rDatum').inputValue(),date);
  // Een mislukte broncontrole blijft onzeker en veroorzaakt geen tweede mutatie.
  await page.route('**/api/member/doe/eap/reconcile',route=>route.abort('failed'));
  await druk('#rCheck');await app.waitForFunction(()=>document.querySelector('#rStatus').textContent.includes('Controleren lukt nu niet'));
  assert.equal(sends,1);await page.unroute('**/api/member/doe/eap/reconcile');
  await druk('#rCheck');await app.waitForSelector('#rTrips:not([hidden])');
  assert.match(await app.locator('#rStatus').textContent(),/nog niet definitief geboekt/);
  const rows=(await api('/api/reisbureau/mijn',{},token)).aanvragen.filter(x=>!bestaandeRefs.has(x.ref));assert.equal(rows.length,1);const ref=rows[0].ref;
  assert.equal(rows[0].personen,3);assert.equal(rows[0].vertrek,date);
  await app.waitForSelector('[data-aanvraag="'+ref+'"]',{state:'attached'});
  assert.equal(await app.evaluate(()=>JSON.parse(sessionStorage.getItem('rtg.intent.v1')).rows.filter(r=>r.purpose==='travel'&&r.status==='ACTIVE').length),0);
  await api('/api/office/reisbureau/besluit',{ref,besluit:'bevestigd',bericht:'Uw vertrek is bevestigd.'},office);
  await druk('#rTrips');
  await app.waitForURL('**/apps/reizen.html#reizen',{waitUntil:'domcontentloaded'});
  await app.waitForSelector('.ds-edge__balk [data-ds-edge="rahul"]', { state: 'attached' });
  await app.waitForFunction(()=>!document.querySelector('[data-blad="reizen"]').hidden,null);
  try { await app.waitForFunction(ref=>{const el=document.querySelector('#komend');return el&&el.innerText.includes(ref)&&el.innerText.toLowerCase().includes('bevestigd');},ref); }
  catch(e) { await page.screenshot({path:path.join(out,'travel-overview-error-'+width+'.png')}); console.log('Reisoverzicht',ref,await app.locator('#komend').innerText(),await app.locator('#komend').textContent()); throw e; }
  assert.match(await app.locator('#komend').innerText(),/Ibiza/);
  assert.equal(await app.locator('body').getAttribute('data-rtg-world'),'travel');
  const visibleTrip=app.locator('#komend .reis[data-sleep-id="'+ref+'"]');
  await visibleTrip.scrollIntoViewIfNeeded();assert.match(await visibleTrip.innerText(),/bevestigd/i);
  await page.screenshot({path:path.join(out,'travel-'+width+'.png')});
  assert.ok(!(await app.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2)),'geen horizontale overflow');
  assert.deepEqual(errors,[]);
  await page.screenshot({path:path.join(out,'travel-'+width+'.png')});
 }finally{await browser.close();}
});
