/* De centrale geldwereld: alle standen, responsieve huid en voorbereiden zonder betalen. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten,volgVerzoeken,wachtOpRust}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop}=require('./lib/ds-toets');
const pw=laadPlaywright();
test('Geld: alle standen centraal, Edge bereidt spaardoel voor en bewaart alleen na bevestiging',{skip:geenBrowser(pw)},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-geld-ds-'));
 const srv=await startServer({env:{RTG_DATA_DIR:dir,SMTP_URL:'',RTG_AI_UIT:'1'}});
 let browser;
 try{
  // Bestaand betaald lid: nieuwe registratie is bewust gast tot de betaalpoort.
  require('./lib/historisch-account')(dir,{email:'geld-ds@example.test',tier:'rtg',password:'geheim123'});
  const reg=await fetch(srv.base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({login:'geld-ds@example.test',password:'geheim123',pasApp:'rtg'})}).then(r=>r.json());assert.ok(reg.token);
  browser=await pw.chromium.launch(browserOpties(pw,{args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']}));const p=await browser.newPage({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'}),errors=[];
  await volgVerzoeken(p);letOpFouten(p,errors);await p.addInitScript(token=>{localStorage.setItem('rtg_member_token',token);localStorage.setItem('rtg_cookieinfo_v1','1');localStorage.setItem('rtg_lang','nl');},reg.token);
  await p.goto(srv.base+'/apps/geld.html');await p.locator('#gxBedragen').waitFor();await weergaven(p,'geld-overzicht');
  await p.locator('#gxBedragen').click();assert.equal(await p.locator('#gxBedragen').getAttribute('aria-pressed'),'true');await p.locator('#gxBedragen').click();
  for(const id of ['betalen','vooruit','meer','wallet','waarde','bank','wbw','kosten','lidmaatschap','metier','balans','rtgcode','labfonds','mecenaat','logboek','nalatenschap']){
   await p.evaluate(id=>RTGGeld.toon(id),id);await p.waitForFunction(id=>document.querySelector('#paneel').dataset.stand===id,id);await wachtOpRust(p,'#paneel');for(const width of [390,820,1440]){await p.setViewportSize({width,height:900});await geenOverloop(p);}
   if(id==='metier'){
    // Elke zichtbare onderdelenknop benoemt hetzelfde echte doelpaneel.
    // Zo blijven de vervolgacties bereikbaar bij wisselen en terugkeren.
    for(const [tab,actie] of [['naam','mtBvrij'],['register','mtBzoek'],['loon','mtBtoets'],['ik','mtBkaart'],['naam','mtBvrij']]){
     const knop=p.locator('[data-mtt="'+tab+'"]');assert.equal(await knop.getAttribute('aria-controls'),'mtVak');
     await knop.click();await p.locator('#'+actie).waitFor();
     assert.equal(await knop.getAttribute('aria-pressed'),'true');
     assert.equal(await p.locator('#mtTabs [aria-pressed="true"]').count(),1);
    }
   }
   if(id==='rtgcode'){
    // Virtuele Chromium-camera: echte mediapoort, video en tracks; geen
    // bewijs voor fysieke toestellen. Stop moet ieder track vrijgeven.
    await p.locator('#rcCamAan').click();
    await p.waitForFunction(()=>document.querySelector('#rcCam').videoWidth>0);
    await p.evaluate(()=>{window.geldProefTracks=document.querySelector('#rcCam').srcObject.getTracks();});
    await p.locator('#rcCamUit').click();
    assert.equal(await p.evaluate(()=>geldProefTracks.length>0&&geldProefTracks.every(t=>t.readyState==='ended')),true);
    assert.equal(await p.evaluate(()=>document.querySelector('#rcCam').srcObject),null);
    assert.equal(await p.locator('#rcCamAan').isVisible(),true);
   }
  }
  await openActie(p,'Vooruit');await p.locator('#gxDoelOpen').waitFor();
  let writes=0;p.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/api/geld/pot/zet'))writes++;});
  await openActie(p,'Spaardoel voorbereiden');await p.locator('#gxDoelNaam').waitFor();assert.equal(writes,0);assert.equal(await p.locator('#gxDoelNaam').evaluate(e=>e===document.activeElement),true);
  await weergaven(p,'geld-spaardoel');await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
  await p.locator('#gxDoelNaam').fill('Reisbuffer');await p.locator('#gxDoelBedrag').fill('250');
  const antwoord=p.waitForResponse(r=>r.url().endsWith('/api/geld/pot/zet'));await p.getByRole('button',{name:'Spaardoel bewaren',exact:true}).click();assert.equal((await antwoord).status(),200);
  await p.locator('.gx-goal').getByText('Reisbuffer',{exact:true}).waitFor();assert.equal(writes,1);
  await p.reload();await p.locator('.gx-goal').getByText('Reisbuffer',{exact:true}).waitFor();assert.equal(writes,1);
  assert.deepEqual(errors.filter(x=>!/Failed to load resource.*403/.test(x)),[]);
 }finally{if(browser)await browser.close();await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
