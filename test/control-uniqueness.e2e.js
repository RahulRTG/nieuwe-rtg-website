/* Equivalent controls converge by action identity, never by translated text. */
'use strict';
const { edgeUit } = require('./lib/edge-uit');
const test=require('node:test'),assert=require('node:assert/strict');
const {startServer,stopHard,laadPlaywright,browserOpties,geenBrowser,wachtOpNetstilte}=require('./helper');
const {haalSessies,opslagVoor}=require('../scripts/lib/proefsessies');
const pw=laadPlaywright();
test('de Edge biedt elke backoffice- en reisactie eenmaal en voert de juiste handeling uit',{skip:geenBrowser(pw)},async()=>{
 const srv=await startServer({env:{RTG_MAGNAAT_TEST:'1',RTG_AI_UIT:'1',SMTP_URL:''}});let browser;
 try{const {sessies}=await haalSessies(srv.base);browser=await pw.chromium.launch(browserOpties(pw));
 for(const width of [390,1440]){
  const ctx=await browser.newContext({viewport:{width,height:900},isMobile:width<600,hasTouch:width<600,reducedMotion:'reduce'});
  await ctx.addInitScript(s=>{for(const[k,v]of Object.entries(s))localStorage.setItem(k,v)},{...opslagVoor(sessies),rtg_lang:'nl'});
  const page=await ctx.newPage();
  await page.goto(srv.base+'/apps/backoffice.html');await wachtOpNetstilte(page);
  await page.locator('.rtg-adaptive-bar [data-rtg-adaptive-action="context"]').click();
  const actions=page.locator('.rtg-adaptive-controls');
  for(const name of ['Actiecentrum','Live onderweg','Partnerprestaties','Omzet per dag']){
   assert.equal(await actions.getByRole('button',{name,exact:true}).count(),1,width+': één '+name);
  }
  await actions.getByRole('button',{name:'Partnerprestaties',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('.wos-rail button.actief')?.getAttribute('aria-label')==='Partnerprestaties');
  /* Reizen & Veilig staat op het Design System (TRAVELOS-MIGRATIE.md batch 4):
     zijn handelingen staan onder Acties van de ds-Edge (data-ds-actie), en ook
     daar elk precies een keer, ook na een wissel van werkblad. */
  await page.goto(srv.base+'/apps/reizen-veilig.html');await wachtOpNetstilte(page);
  const rvActies=page.locator('#dsEdgeBlad');
  await edgeUit(page); await page.locator('[data-ds-edge="acties"]').click();
  assert.equal(await rvActies.getByRole('button',{name:'Vandaag',exact:true}).count(),1,width+': Vandaag eenmaal');
  await rvActies.getByRole('button',{name:'Reizen',exact:true}).click();
  await page.waitForFunction(()=>!!document.querySelector('[data-actief][data-id="reisblad"]'));
  await edgeUit(page); await page.locator('[data-ds-edge="acties"]').click();
  assert.equal(await rvActies.getByRole('button',{name:'Reizen',exact:true}).count(),1,'een nieuw actief werkblad maakt geen dubbele actie');
  await rvActies.getByRole('button',{name:'Vandaag',exact:true}).click();
  await page.waitForFunction(()=>!!document.querySelector('[data-actief][data-id="overzicht"]'));
  await edgeUit(page); await page.locator('[data-ds-edge="acties"]').click();
  assert.equal(await rvActies.getByRole('button',{name:'Vandaag',exact:true}).count(),1,'teruggaan blijft dezelfde handeling');
  await ctx.close();
 }
 }finally{if(browser)await browser.close();await stopHard(srv.child)}
});
