/* Hermeet de concrete mobiele raakvlakfouten uit de platformronde.
   Ook een toegangsscherm moet bedienbaar zijn zonder bevoegdheden te omzeilen. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const h=require('./helper'),{geenOverloop,beeld}=require('./lib/ds-toets');
const pw=h.laadPlaywright(),skip=h.geenBrowser(pw);
const routes=[
 ['project-room.html','a.terug'],['decision-room.html','a.terug'],
 ['rtgone.html','a.terug'],['rtgkantoor.html','a.terug'],['werkplek.html','a.terug'],
 ['redactie.html','.inlog a'],['meet.html','a[href="/apps/sociaal-prive.html"]'],
 ['sociaal.html','.sociaal-kringactie'],
 ['muziek.html','#muziekKies']
];
test('bekende kleine aanraakdoelen blijven bruikbaar op telefoon en tablet',{skip,timeout:180000},async()=>{
 const srv=await h.startServer({env:{SMTP_URL:'',RTG_AI_UIT:'1'}});let browser;
 try{
  const r=await fetch(srv.base+'/api/auth/register',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'Aanraakproef',email:'aanraak@example.test',password:'geheim12345',geboortedatum:'1980-01-01'})});
  assert.equal(r.status,200);const {token}=await r.json();assert.ok(token);
  browser=await pw.chromium.launch(h.browserOpties(pw));
  const ctx=await browser.newContext({serviceWorkers:'block',reducedMotion:'reduce'});
  await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_cookieinfo_v1','1');localStorage.setItem('rtg_lang','nl');},token);
  const p=await ctx.newPage(),fouten=[];
  for(const width of [390,834]){
   await p.setViewportSize({width,height:900});
   for(const [route,selector] of routes){
    await p.goto(srv.base+'/apps/'+route);
    await p.locator(selector).first().waitFor({state:'visible'});
    await p.evaluate(()=>document.fonts.ready);
    for(const el of await p.locator(selector).all()){
     const maat=await el.boundingBox();
     if(!maat||maat.width<44||maat.height<44)fouten.push({route,width,selector,maat});
     await el.focus();assert.equal(await el.evaluate(e=>document.activeElement===e),true,route+': focus bereikbaar');
    }
    await geenOverloop(p);
    if(route==='muziek.html'){
     if(await p.locator('#muziekBestand').isVisible())fouten.push({route,width,probleem:'verborgen bestandsinvoer blijft een tabstop'});
     const chooser=p.waitForEvent('filechooser');
     await p.locator('#muziekKies').focus();await p.keyboard.press('Enter');
     assert.equal(await (await chooser).element().getAttribute('id'),'muziekBestand');
    }
    await beeld(p,'aanraak-'+route.replaceAll('/','-').replace('.html','')+'-'+width);
   }
  }
  assert.deepEqual(fouten,[],'ieder afzonderlijk doel heeft minimaal 44 x 44 CSS-pixels');
  await ctx.close();
 }finally{if(browser)await browser.close();await h.stop(srv.child);}
});
