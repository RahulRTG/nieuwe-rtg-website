/* Neutrale publieke hulpschermen, via de echte server. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {alleenDs,geenOverloop,beeld}=require('./lib/ds-toets');
const pw=laadPlaywright();
test('Hulpruimte: neutrale deuren, gedeelde vormgeving en bereikbare uitstap',{skip:geenBrowser(pw),timeout:120000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-hulp-ds-'));
 const srv=await startServer({env:{RTG_DATA_DIR:dir,SMTP_URL:'',RTG_DEMO:'1'}});
 const browser=await pw.chromium.launch(browserOpties(pw));
 try{
  const ctx=await browser.newContext({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
  await ctx.addInitScript(()=>localStorage.setItem('rtg_cookieinfo_v1','1'));
  const p=await ctx.newPage(),fouten=[];letOpFouten(p,fouten);
  for(const pad of ['/apps/foundation/onveilig.html','/apps/foundation/wegwijzer.html']){
   await p.goto(srv.base+pad);await p.locator('#rtg-uitstap').waitFor();
   const audit = require('../scripts/lib/desktop-ds'), row = {route:pad,http:200};
   await audit(p,row,[]);assert.deepEqual(row.failures,[]);
   await p.locator('#rtg-uitstap').evaluate(e=>e.disabled=true);
   await audit(p,row,[]);assert.ok(row.failures.includes('unreachable-emergency-exit'));
   await p.locator('#rtg-uitstap').evaluate(e=>e.disabled=false);
   assert.equal(await p.title(),'Wegwijzer');assert.equal(await p.locator('.ds-edge__balk,.wd-favorites,.wd-people').count(),0);
   for(const width of [390,820,1440]){
    await p.setViewportSize({width,height:900});const kleuren=new Set();
    for(const mode of ['licht','donker','bordeaux']){
     await p.evaluate(m=>{document.documentElement.dataset.dsWeergave=m;document.body.dataset.dsWeergave=m;},mode);
     kleuren.add(await p.evaluate(()=>getComputedStyle(document.body).backgroundColor));await geenOverloop(p);
    }
    assert.equal(kleuren.size,3);await beeld(p,path.basename(pad,'.html')+'-'+width);
   }
   await p.setViewportSize({width:390,height:900});await p.evaluate(()=>{document.documentElement.dir='rtl';document.documentElement.style.fontSize='200%';});await geenOverloop(p);
   if(pad.endsWith('onveilig.html')){
    assert.equal(await p.locator('#meenemen .ds-uitvoer-knop').count(),1);
    assert.equal(await p.locator('.spoed').evaluate(e=>!!(e.compareDocumentPosition(document.getElementById('meenemen')) & Node.DOCUMENT_POSITION_FOLLOWING)),true);
   }
   if(pad.endsWith('wegwijzer.html')){
    await p.route('**/api/bescherming/deur/stand',r=>r.abort());await p.locator('#mijncode').fill('ONBEKEND');await p.locator('#kijk').click();
    await p.getByText('De uitkomst is niet bevestigd. Verstuur niet opnieuw voordat u de stand heeft gecontroleerd.',{exact:true}).waitFor();
    assert.equal(await p.locator('#standuit').innerText(),'');await p.unroute('**/api/bescherming/deur/stand');
   }
   await alleenDs(p);await p.evaluate(()=>{document.documentElement.dir='ltr';document.documentElement.style.fontSize='';});
  }
  await ctx.close();
  assert.deepEqual(fouten,[]);
 }finally{await browser.close();await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
