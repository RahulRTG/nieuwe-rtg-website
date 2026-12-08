'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {startServer,stop,laadPlaywright,startBrowser,geenBrowser}=require('./helper');
const pw=laadPlaywright();
test('public Edge stays quiet until intentional activation',{skip:geenBrowser(pw),timeout:180000},async()=>{
 const srv=await startServer({env:{RTG_AI_UIT:'1'}});let browser;
 try{browser=await startBrowser(pw);for(const width of [390,834,1440])for(const route of ['/','/site/werelden/livingos.html']){
  const page=await browser.newPage({viewport:{width,height:1000},reducedMotion:'reduce'});
  await page.goto(srv.base+route);const entry=page.locator('.ds-edge-ingang');await entry.waitFor();
  const state=()=>page.locator('.rtg-adaptive-edge').getAttribute('data-rtg-adaptive-state');
  assert.equal(await state(),'peek');await entry.hover();await page.mouse.wheel(0,500);await page.waitForTimeout(1100);assert.equal(await state(),'peek');
  assert.equal(await entry.evaluate(e=>getComputedStyle(e).backgroundColor),'rgba(0, 0, 0, 0)');
  assert.equal(await entry.evaluate(e=>getComputedStyle(e).boxShadow),'none');
  assert.equal(await entry.evaluate(e=>{document.dispatchEvent(new Event('scroll'));return getComputedStyle(e).opacity;}),'0.1');
  await page.waitForTimeout(250);assert.equal(await entry.evaluate(e=>getComputedStyle(e).opacity),'1');
  await page.emulateMedia({reducedMotion:'no-preference'});
  assert.equal(await entry.evaluate(e=>getComputedStyle(e).transitionDuration),'0.42s');
  await page.evaluate(()=>{window.edgeScrollTest=setInterval(()=>document.dispatchEvent(new Event('scroll')),50);});
  await page.waitForTimeout(180);let opacity=await entry.evaluate(e=>Number(getComputedStyle(e).opacity));assert.ok(opacity>.1&&opacity<1,'fade out has intermediate opacity');
  await page.waitForTimeout(400);assert.equal(await entry.evaluate(e=>getComputedStyle(e).opacity),'0.1');
  await page.evaluate(()=>clearInterval(window.edgeScrollTest));await page.waitForTimeout(300);
  opacity=await entry.evaluate(e=>Number(getComputedStyle(e).opacity));assert.ok(opacity>.1&&opacity<1,'fade in has intermediate opacity');
  await page.waitForTimeout(450);assert.equal(await entry.evaluate(e=>getComputedStyle(e).opacity),'1');
  await page.emulateMedia({reducedMotion:'reduce'});
  if(route==='/'&&width===390)await page.screenshot({path:'/tmp/rtg-lips-only-mobile.png'});
  assert.equal(await page.locator('.ds-beleving-bediening').evaluate(e=>e.inert),true);
  await entry.click();assert.equal(await state(),'dock');await page.keyboard.press('Escape');await entry.waitFor();assert.equal(await state(),'peek');
  await page.evaluate(()=>RTGAdaptiveEdge.setPresence({label:'Algemene informatie'}));assert.equal(await entry.innerText(),'');
  await page.evaluate(()=>RTGAdaptiveEdge.setPresence({label:'Uw taak is klaar',priority:'important'}));await page.waitForTimeout(100);assert.match(await entry.innerText(),/Uw taak is klaar/);assert.equal(await state(),'peek');
  await page.evaluate(()=>RTGAdaptiveEdge.setPresence(null));await page.waitForTimeout(100);assert.equal(await entry.innerText(),'');
  await entry.click();await page.locator('h1:visible').first().click({force:true});assert.equal(await state(),'peek');
  await page.close();
 }}finally{if(browser)await browser.close();await stop(srv);}
});
