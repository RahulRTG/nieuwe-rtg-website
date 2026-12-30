/* Restaurantkeuze uit de widget gebruikt de bestaande Food Court-bron. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const h=require('./helper'),pw=h.laadPlaywright();
test('Food Court opent het gekozen restaurant, ook met bewaarde filters; ontbrekend is niet onbereikbaar',{skip:h.geenBrowser(pw)},async()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-widget-foodcourt-'));let srv,browser;
 try{
  srv=await h.startServer({env:{RTG_DATA_DIR:tmp,SMTP_URL:'',RTG_AI_UIT:'1',RTG_EXTERNE_AI_UIT:'1'}});
  async function api(pad,body,token){const r=await fetch(srv.base+'/api/'+pad,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+(token||'')},body:JSON.stringify(body||{})});assert.equal(r.status,200,await r.clone().text());return r.json();}
  const u=await api('auth/register',{name:'Widget Food Court',email:'widgetfoodcourt@voorbeeld.test',phone:'0612345678',password:'geheim12345',geboortedatum:'1980-01-01'}),token=u.token;
  await h.keurLidGoed(srv.base,token,u.state.user.codename,'1980-01-01');
  const chosen=(await api('foodcourt',{},token)).restaurants[0];assert.ok(chosen.code);
  browser=await h.startBrowser(pw);const ctx=await browser.newContext({viewport:{width:1440,height:1000},serviceWorkers:'block'});
  await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},token);
  const page=await ctx.newPage(),errors=h.letOpFouten(page,[]);let writes=0;
  page.on('request',r=>{if(new URL(r.url()).pathname==='/api/reserveer')writes++;});
  await page.goto(srv.base+'/apps/wonen.html');
  await page.locator('.wd-app-controls > summary').click();await page.locator('#wdSearch').fill('Food Court');
  await page.locator('.wd-library [data-widget="foodcourt"] .wd-widget-pin').click();
  await page.locator('.wd-favorites [data-resume-restaurant="'+chosen.code+'"]').click({timeout:5000});
  const frame=page.frameLocator('iframe[data-widget-instance="widget-1"]');
  await frame.locator('#blad.open').waitFor();assert.equal(await frame.locator('#bladNaam').textContent(),chosen.naam);
  assert.equal(new URL(await page.locator('iframe[data-widget-instance="widget-1"]').getAttribute('src'),srv.base).searchParams.get('zaak'),chosen.code);
  await frame.locator('#blad').screenshot({path:'/tmp/rtg-widget-foodcourt.png'});
  // Een bewaarde zoekterm mag een expliciet gekozen zaak niet verdringen.
  await page.goto(srv.base+'/apps/foodcourt.html');await page.locator('.resto').first().waitFor();
  await page.locator('#intentRemember').check();await page.locator('#avondZoek').fill('geen restaurant met deze naam');
  await page.locator('#intentStatus').filter({hasText:'maximaal twee uur'}).waitFor();
  await page.goto(srv.base+'/apps/foodcourt.html?zaak='+encodeURIComponent(chosen.code)+'&campagne=voorbeeld');
  await page.locator('#blad.open').waitFor();assert.equal(await page.locator('#bladNaam').textContent(),chosen.naam);
  assert.equal(await page.locator('#avondZoek').inputValue(),'geen restaurant met deze naam');
  await page.locator('#bladTerug').click();assert.equal(await page.locator('.resto').count(),0);
  await page.waitForFunction(()=>document.activeElement===document.querySelector('#avondZoek'));
  await page.goto(srv.base+'/apps/foodcourt.html?zaak=BESTAATNIET');
  await page.locator('#zaakStatus').filter({hasText:'niet beschikbaar'}).waitFor();assert.equal(await page.locator('#blad.open').count(),0);
  // Een onvolledig HTTP 200-antwoord mag geen verdwenen restaurant betekenen.
  await page.route('**/api/foodcourt',r=>r.fulfill({json:{ok:false}}));
  await page.goto(srv.base+'/apps/foodcourt.html?zaak='+encodeURIComponent(chosen.code));
  await page.locator('#zoekOpnieuw').waitFor();assert.equal(await page.locator('#zaakStatus').textContent(),'');
  assert.equal(await page.locator('#blad.open').count(),0);
  await page.unroute('**/api/foodcourt');await page.locator('#zoekOpnieuw').click();
  await page.locator('#blad.open').waitFor();assert.equal(await page.locator('#bladNaam').textContent(),chosen.naam);
  assert.equal(writes,0,'hervatten verstuurt nooit een reserveringsaanvraag');assert.deepEqual(errors,[]);
  await ctx.close();
 }finally{if(browser)await browser.close();if(srv)await h.stop(srv.child);fs.rmSync(tmp,{recursive:true,force:true});}
});
