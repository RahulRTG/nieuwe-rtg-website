/* Beide medewerkersloketten: centrale vorm, echte sessie en expliciete bronhandeling. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop}=require('./lib/ds-toets');
const pw=laadPlaywright();
const loketten=[
 {route:'/apps/gemeenteloket.html',code:'GEMEENTE',api:'gemeente',aantal:4},
 {route:'/apps/rijksloket.html',code:'RIJK',api:'overheid',aantal:9}
];
for(const loket of loketten)test(loket.code+' DS: medewerkersdeur, alle onderdelen, Edge, opslaan en herladen',
 {skip:geenBrowser(pw),timeout:120000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-loket-ds-'));
 const srv=await startServer({env:{SMTP_URL:'',RTG_DATA_DIR:dir,RTG_AI_UIT:'1'}});
 const browser=await pw.chromium.launch(browserOpties(pw));
 try{
  const p=await browser.newPage({viewport:{width:390,height:900},serviceWorkers:'block',reducedMotion:'reduce'}),errors=[];
  letOpFouten(p,errors);await p.addInitScript(()=>localStorage.setItem('rtg_cookieinfo_v1','1'));
  await p.goto(srv.base+loket.route);await p.locator('#wie option').first().waitFor({state:'attached'});
  assert.equal(await p.locator('#app').isVisible(),false);await weergaven(p,loket.code+'-deur');
  const roster=await fetch(srv.base+'/api/supplier/roster',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:loket.code})}).then(r=>r.json());
  const manager=roster.staff.find(x=>x.role==='manager');assert.ok(manager);
  await p.locator('#wie').selectOption(String(manager.id));await p.locator('#pin').fill('1234');
  await p.locator('#loginGo').click();await p.locator('#tabs .tab').first().waitFor();
  assert.equal(await p.locator('#tabs .tab').count(),loket.aantal);
  await weergaven(p,loket.code+'-werk');
  for(const tab of await p.locator('#tabs .tab').all()){
   if(await tab.getAttribute('data-t')==='stem'){
    const [response]=await Promise.all([p.waitForResponse(r=>r.url().endsWith('/api/overheid/regie')&&r.request().method()==='POST'),tab.click()]);
    assert.equal(response.status(),200);const bron=await response.json();
    if(bron.stemming)await p.locator('#stemToggle').waitFor();
    else {await p.locator('#p-stem').getByText('Er is geen stemming.',{exact:true}).waitFor();assert.equal(await p.locator('#stemToggle').count(),0);}
   }else await tab.click();
   await geenOverloop(p);
   assert.equal(await p.locator('.paneel.aan').count(),1);
  }
  await p.locator('#tabs [data-t="bek"]').click();
  let writes=0;p.on('request',r=>{if(r.url().endsWith('/api/'+loket.api+'/bekendmaking'))writes++;});
  await openActie(p,'Bekendmaking voorbereiden');assert.equal(await p.locator('#bekTitel').evaluate(e=>e===document.activeElement),true);assert.equal(writes,0);
  await weergaven(p,loket.code+'-bekendmaking');
  await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
  const titel='Openingstijden testloket';await p.locator('#bekTitel').fill(titel);await p.locator('#bekTekst').fill('Het testloket opent morgen om negen uur.');
  const opgeslagen=p.waitForResponse(r=>r.url().endsWith('/api/'+loket.api+'/bekendmaking'));await p.locator('#bekGo').click();assert.equal((await opgeslagen).status(),200);
  await p.locator('#bekLijst').getByRole('heading',{name:titel,exact:true}).waitFor();assert.equal(writes,1);
  await p.reload();await p.locator('#tabs [data-t="bek"]').click();await p.locator('#bekLijst').getByRole('heading',{name:titel,exact:true}).waitFor();assert.equal(writes,1);
  await p.locator('#wissel').click();assert.equal(await p.locator('#app').isVisible(),false);await p.reload();assert.equal(await p.locator('#app').isVisible(),false);
  assert.deepEqual(errors,[]);
 }finally{await browser.close();await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
