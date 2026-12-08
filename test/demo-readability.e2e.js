'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {startServer,stop,laadPlaywright,startBrowser,geenBrowser}=require('./helper');
const pw=laadPlaywright();
test('demo controls keep readable sizes, solid contrast and mobile reading width',{skip:geenBrowser(pw),timeout:180000},async()=>{
 const srv=await startServer({env:{RTG_AI_UIT:'1'}});let browser;
 try{browser=await startBrowser(pw);for(const width of [390,834,1440])for(const world of ['travel','living','work','foundation']){
  const page=await browser.newPage({viewport:{width,height:1000},reducedMotion:'reduce'});await page.addInitScript(()=>localStorage.setItem('rtg_lang','nl'));
  await page.goto(srv.base+'/site/werelden/'+world+'os.html');await page.locator('.ds-travel-stage').waitFor();
  const failures=await page.locator('.ds-reisproef:not(.ds-reisproef__sheet)').evaluate(root=>{
   const failures=[];
   const luminance=c=>{const values=c.match(/[\d.]+/g).slice(0,3).map(Number).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;});return values[0]*.2126+values[1]*.7152+values[2]*.0722;};
   for(const e of root.querySelectorAll('button,label,select,input,textarea')){const s=getComputedStyle(e);if(parseFloat(s.fontSize)<16)failures.push('small: '+e.textContent.slice(0,30));if(e.matches('button')&&!e.disabled&&e.checkVisibility()){const a=luminance(s.color),b=luminance(s.backgroundColor);if((Math.max(a,b)+.05)/(Math.min(a,b)+.05)<4.5)failures.push('contrast: '+e.textContent.slice(0,30));}}
   for(const e of root.querySelectorAll('.ds-travel-stage__eyebrow,.ds-travel-stage__milestone small'))if(parseFloat(getComputedStyle(e).fontSize)<14)failures.push('small metadata');
   return failures;
  });assert.deepEqual(failures,[],world+' '+width);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  if(width===390)assert.equal(await page.locator('.ds-travel-stage__track').evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length),1);
  if(width===390&&world==='living')await page.locator('.ds-travel-stage__timeline').screenshot({path:'/tmp/rtg-demo-readable-mobile.png'});
  await page.close();
 }}finally{if(browser)await browser.close();await stop(srv);}
});
