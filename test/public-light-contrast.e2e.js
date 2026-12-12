'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {startServer,stop,laadPlaywright,startBrowser,geenBrowser}=require('./helper');const pw=laadPlaywright();
test('light editorial sections retain readable headings and links across worlds',{skip:geenBrowser(pw),timeout:120000},async()=>{
 const srv=await startServer({env:{RTG_AI_UIT:'1'}});let browser;
 try{browser=await startBrowser(pw);for(const width of [390,1440]){
 const page=await browser.newPage({viewport:{width,height:1000}});await page.goto(srv.base+'/#inhoudsopgave');await page.locator('.ds-issue-contents').waitFor();
 for(const world of ['living','travel','work','foundation']){await page.evaluate(world=>document.body.dataset.rtgWorld=world,world);
 const failures=await page.evaluate(()=>{
 const lum=c=>{const a=c.match(/[\d.]+/g).slice(0,3).map(Number).map(v=>(v/=c.startsWith('color(srgb')?1:255)<=.04045?v/12.92:((v+.055)/1.055)**2.4);return a[0]*.2126+a[1]*.7152+a[2]*.0722;};const out=[];
 const elements=document.querySelectorAll('.ds-issue-contents h2,.ds-issue-contents a,.ds-issue-notes h2,.ds-issue-notes-list h3');if(!elements.length)throw new Error('Geen redactionele tekst gemeten');for(const el of elements){
 let bg=el;while(bg&&getComputedStyle(bg).backgroundColor==='rgba(0, 0, 0, 0)')bg=bg.parentElement;
 const a=lum(getComputedStyle(el).color),b=lum(getComputedStyle(bg).backgroundColor),ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
 if(ratio<4.5)out.push({text:el.textContent,ratio,color:getComputedStyle(el).color});
 }return out;});assert.deepEqual(failures,[],world+' '+width);
 }await page.close();}
 }finally{if(browser)await browser.close();await stop(srv);}
});
