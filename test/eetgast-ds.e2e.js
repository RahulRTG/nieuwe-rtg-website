/* Aan tafel en Bestellen delen DS en Edge; voorbereiden voert niets uit. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {haalSessies}=require('../scripts/lib/proefsessies');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const pw=laadPlaywright(),skip=geenBrowser(pw);let srv,tmp,browser,lid;
test.before(async()=>{if(skip)return;tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-eetgast-'));srv=await startServer({env:{RTG_DATA_DIR:tmp,SMTP_URL:'',RTG_AI_UIT:'1'}});const r=await haalSessies(srv.base,['lid'],{betaaldeTestDatamap:tmp});assert.deepEqual(r.overgeslagen,[]);lid=r.sessies.lid;browser=await pw.chromium.launch(browserOpties(pw));});
test.after(async()=>{if(browser)await browser.close();if(srv)await stop(srv);if(tmp)fs.rmSync(tmp,{recursive:true,force:true});});
for(const route of ['/apps/gast.html','/apps/bestellen.html']){
 test(route+' DS en Edge: publieke ingang en passende voorbereiding',{skip,timeout:120000},async()=>{
  const ctx=await browser.newContext({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
  await ctx.addInitScript(lid=>{localStorage.setItem(lid.sleutel,lid.waarde);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},lid);
  const p=await ctx.newPage(),fouten=[];letOpFouten(p,fouten);p.setDefaultTimeout(15000);
  try{
   await p.goto(srv.base+route);await p.waitForSelector('body[data-rtg-desktop-state="ready"]');
   if(route.includes('/gast.')){await p.locator('#melding:not([hidden])').waitFor();assert.match(await p.locator('#melding').textContent(),/Scan de QR/);assert.equal(await p.locator('#vApp').isVisible(),false);}
   else {
    await p.locator('#zaken .zaakknop').first().waitFor();let uitvoer=0;p.on('request',r=>{if(/\/(bestel|betaal|bevestig)$/.test(new URL(r.url()).pathname))uitvoer++;});
    await openActie(p,'Zoekopdracht voorbereiden');assert.equal(await p.locator('#zoek').evaluate(e=>e===document.activeElement),true);
    await openActie(p,'Mijn bestellingen');await p.locator('[data-paneel="lopend"]:not([hidden])').waitFor();assert.equal(uitvoer,0);
    await openActie(p,'Bestellen');await p.locator('#zoek').waitFor();assert.equal(uitvoer,0);
   }
   await weergaven(p,route.includes('/gast.')?'eetgast-ingang':'eetgast-zoeken');
   if(route.includes('/gast.'))for(const width of [390,834]){
    await p.setViewportSize({width,height:900});await p.evaluate(()=>document.fonts.ready);
    const raak=await p.evaluate('(function(){'+require('../scripts/raakvlakkeuring').BRON+'\nreturn window.__a11yRaakvlak(44)})()');
    assert.ok(raak.gekeken>=3,'de ingang bevat werkelijke bediening');
    assert.deepEqual(raak.klein,[],width+'px: minimaal44px, ook voor de merklink');
   }
   assert.deepEqual(fouten,[]);
  }finally{await ctx.close();}
 });
}
