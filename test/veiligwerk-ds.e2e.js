/* Veilig en isolatie: contextuele voorbereiding zonder ongemerkte uitvoering. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {registreerGratis}=require('../scripts/lib/gratisaccount');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop}=require('./lib/ds-toets');
const pw=laadPlaywright();
test('Veiligwerk: Edge kijkt en bereidt voor, cockpitproef verandert geen stand',{skip:geenBrowser(pw),timeout:120000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-veiligwerk-'));
 const owner='veiligwerk@x.nl',srv=await startServer({env:{RTG_DATA_DIR:dir,SMTP_URL:'',RTG_OWNER_EMAIL:owner}});
 const browser=await pw.chromium.launch(browserOpties(pw));
 try{
  const lid=await registreerGratis(srv.base);assert.ok(lid.token);
  const login=await fetch(srv.base+'/api/techniek/inloggen',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({login:owner,wachtwoord:'Imran'})}).then(r=>r.json());assert.ok(login.token);
  const ctx=await browser.newContext({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
  await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t.lid);localStorage.setItem('rtg_cookieinfo_v1','1');sessionStorage.setItem('techToken',t.tech);},{lid:lid.token,tech:login.token});
  const p=await ctx.newPage(),fouten=[];letOpFouten(p,fouten);
  const writes=[];p.on('request',r=>{if(r.method()==='POST'&&/\/api\/(veiligheid|techniek\/isolatie)/.test(r.url())){const pad=new URL(r.url()).pathname;if(!['/api/veiligheid','/api/veiligheid/kring','/api/veiligheid/wacht'].includes(pad))writes.push(pad);}});
  await p.goto(srv.base+'/apps/veilig.html');await p.locator('#veiligVandaag .veilig-statussen').waitFor();
  await openActie(p,'Thuiswacht voorbereiden');assert.equal(await p.locator('body').getAttribute('data-veilig-stand'),'wacht');
  await openActie(p,'Kring bekijken');assert.equal(await p.locator('#kring').evaluate(e=>e===document.activeElement),true);
  await openActie(p,'Veiligheid bekijken');assert.equal(await p.locator('body').getAttribute('data-veilig-stand'),'vandaag');assert.deepEqual(writes,[]);
  await weergaven(p,'veilig-overzicht');
  await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='32px');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
  assert.match(await p.locator('#grens').innerText(),/geen alarmcentrale/);
  await p.reload();await p.locator('#veiligVandaag .veilig-statussen').waitFor();assert.deepEqual(writes,[]);
  await p.route('**/api/veiligheid',r=>r.abort());await p.reload();await p.waitForFunction(()=>document.querySelector('#veiligVandaag').textContent.includes('Geen verbinding'));
  assert.doesNotMatch(await p.locator('#veiligVandaag').innerText(),/Alles rustig|Meld u aan/);await p.unroute('**/api/veiligheid');
  await p.goto(srv.base+'/apps/isolatie.html');await p.waitForFunction(()=>document.querySelectorAll('#rail .cel').length===5);
  await openActie(p,'Maatregel voorbereiden');assert.equal(await p.locator('#d-sleutel').evaluate(e=>e===document.activeElement),true);
  await openActie(p,'Effectieve stand bekijken');assert.equal(await p.locator('#rail').evaluate(e=>e===document.activeElement),true);
  await openActie(p,'Uitvoeringsspoor bekijken');assert.equal(await p.locator('#spoorkaart').evaluate(e=>e===document.activeElement),true);assert.deepEqual(writes,[]);
  await weergaven(p,'isolatie-overzicht');
  await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='32px');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
  await openActie(p,'Maatregel voorbereiden');await p.locator('#d-sleutel').fill('cn-veiligwerk-proef');await p.locator('#btn-proef').click();
  await p.waitForFunction(()=>document.querySelector('#melding').textContent.includes('Proef gedraaid'));
  assert.ok(await p.locator('#proefuit tbody tr,#proefuit table tr').count()>0);assert.deepEqual(writes,['/api/techniek/isolatie/proef']);await geenOverloop(p);
  await p.reload();await p.waitForFunction(()=>document.querySelectorAll('#rail .cel').length===5);assert.doesNotMatch(await p.locator('#dragerkaart').innerText(),/cn-veiligwerk-proef/);
  const gast=await browser.newContext({serviceWorkers:'block'}),g=await gast.newPage();letOpFouten(g,fouten);
  await g.goto(srv.base+'/apps/isolatie.html');await g.waitForFunction(()=>!document.querySelector('#melding').hidden);
  assert.match(await g.locator('#melding').innerText(),/toegang|inlog|log in|token/i);assert.equal(await g.locator('#rail .cel').count(),0);await gast.close();
  assert.deepEqual(fouten,[]);await ctx.close();
 }finally{await browser.close();await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
