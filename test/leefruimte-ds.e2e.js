/* Leven leest bronpanelen; Het Vooruitzicht bewaart intentie en vraagt expliciet akkoord. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten,maakBetaaldRtgTestaccount}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop,nativeModalTab}=require('./lib/ds-toets');
const pw=laadPlaywright();
test('Leefruimte: bronlijn, ontdekfilter, opgeslagen intentie en expliciete voorbereiding',{skip:geenBrowser(pw),timeout:120000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-leefruimte-ds-'));
 const srv=await startServer({env:{RTG_DATA_DIR:dir,SMTP_URL:''}});
 const browser=await pw.chromium.launch(browserOpties(pw));
 const api=async(p,b,t)=>{const r=await fetch(srv.base+p,{method:'POST',headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:JSON.stringify(b||{})});assert.equal(r.status,200,p);return r.json();};
 try{
  const lid=await api('/api/auth/register',{name:'Leefruimte Lid',email:'leefruimte@x.nl',password:'geheim123',geboortedatum:'1990-01-01',tier:'rtg',pasApp:'rtg'});
  maakBetaaldRtgTestaccount(dir,'leefruimte@x.nl');
  const ctx=await browser.newContext({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
  await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_cookieinfo_v1','1');},lid.token);
  const p=await ctx.newPage(),fouten=[],events=[];letOpFouten(p,fouten);
  p.on('request',r=>{if(new URL(r.url()).pathname==='/api/instant-reality/event')events.push(r.postDataJSON());});
  await p.goto(srv.base+'/apps/leven.html');await p.locator('[data-fase-id=geboorte]').waitFor();
  const bron=await api('/api/leven/cockpit',{},lid.token);
  assert.deepEqual(await p.locator('[data-fase-id]').evaluateAll(es=>es.map(e=>e.dataset.faseId)),bron.lijn.fasen.filter(f=>f.staat!=='nvt').map(f=>f.id));
  await openActie(p,'Ontdekken');await p.locator('[data-restaurants] h2').waitFor();
  const restaurants=(await api('/api/foodcourt',{},lid.token)).restaurants;
  assert.deepEqual(await p.locator('[data-restaurants] [data-zaak]').evaluateAll(es=>es.map(e=>e.dataset.zaak)),restaurants.slice(0,4).map(r=>r.code));
  await p.locator('[data-filter=reserveerbaar]').click();
  assert.deepEqual(await p.locator('[data-restaurants] [data-zaak]').evaluateAll(es=>es.map(e=>e.dataset.zaak)),restaurants.filter(r=>r.reserverenOpen).slice(0,4).map(r=>r.code));
  await weergaven(p,'leven');await openActie(p,'Mijn lijn');await p.locator('[data-fase-id=geboorte]').waitFor();
  await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
  await openActie(p,'Uw avond');await p.locator('iframe[src="/apps/avond.html"]').waitFor();assert.equal(await p.locator('[data-composer]').count(),0);
  await p.goto(srv.base+'/apps/living-os.html');await p.getByText('Bron verbonden',{exact:true}).waitFor();
  assert.equal(events.length,0);assert.equal(await p.locator('#loFinalState').innerText(),'GEEN STATUS');
  await openActie(p,'Voornemen');await p.locator('#loIntent').waitFor({state:'visible'});
  await p.locator('#loIntent').fill('Een rustig weekend met ruimte voor familie.');await p.getByText('Bron bijgewerkt',{exact:true}).waitFor();
  assert.equal(events.length,1);assert.equal(events[0].type,'intent.delta');
  await weergaven(p,'vooruitzicht');await openActie(p,'Beslissingen');assert.equal(await p.locator('body').getAttribute('data-view'),'decisions');await p.setViewportSize({width:390,height:900});
  await p.reload();await p.getByText('Bron verbonden',{exact:true}).waitFor();await openActie(p,'Voornemen');assert.equal(await p.locator('#loIntent').inputValue(),'Een rustig weekend met ruimte voor familie.');
  await openActie(p,'Routes vergelijken');await p.locator('#loApprove').click();await nativeModalTab(p,p.locator('#loDialog'));
  await p.getByRole('button',{name:'Annuleren',exact:true}).click();assert.equal(events.length,1);
  await p.locator('#loApprove').click();await p.locator('#loDialog input').check();await p.getByRole('button',{name:'Geef voorbereiding vrij',exact:true}).click();
  await p.getByText('Bron bijgewerkt',{exact:true}).waitFor();assert.equal(events.length,2);assert.equal(events[1].type,'preparation.authorized');assert.equal(await p.locator('#loFinalState').innerText(),'GEEN STATUS');
  await p.reload();await p.getByText('Bron verbonden',{exact:true}).waitFor();assert.equal(await p.locator('#loApprove').isDisabled(),true);assert.equal(await p.locator('#loFinalState').innerText(),'GEEN STATUS');
  await openActie(p,'Voornemen');await p.route('**/api/instant-reality/event',r=>r.abort());await p.locator('#loIntent').fill('Lokale wijziging tijdens verbindingsverlies.');await p.getByText('Uitkomst nog niet bevestigd · controleer de bron voor u verdergaat',{exact:true}).waitFor();assert.equal(await p.locator('#loIntent').inputValue(),'Lokale wijziging tijdens verbindingsverlies.');assert.equal(await p.locator('#loApprove').isDisabled(),true);
  await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
  await p.unroute('**/api/instant-reality/event');assert.deepEqual(fouten,[]);await ctx.close();
 }finally{await browser.close();await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
