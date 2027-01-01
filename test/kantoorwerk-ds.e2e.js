/* Campusafdelingen en RTG AI-kantoor: echte gegevens, context en beperkte uitvoering. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop}=require('./lib/ds-toets');
const pw=laadPlaywright();
test('Kantoorwerk: zestien kantoren, duurzame taak en Edge zonder uitvoeringssprong',{skip:geenBrowser(pw),timeout:120000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-kantoorwerk-'));
 const owner='kantoorwerk@x.nl',srv=await startServer({env:{RTG_DATA_DIR:dir,SMTP_URL:'',RTG_OWNER_EMAIL:owner,OFFICE_CODE:'KANTOORWERK',RTGAI_MS:'0'}});
 const browser=await pw.chromium.launch(browserOpties(pw));
 const post=async(p,b,t)=>{const r=await fetch(srv.base+p,{method:'POST',headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:JSON.stringify(b)});assert.equal(r.status,200,p);return r.json();};
 try{
  const lid=await post('/api/auth/login',{login:owner,password:'Imran'}),office=await post('/api/office/login',{code:'KANTOORWERK'});
  const ctx=await browser.newContext({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
  await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t.lid);localStorage.setItem('rtg_cookieinfo_v1','1');},{lid:lid.token});
  const p=await ctx.newPage(),fouten=[];letOpFouten(p,fouten);
  const writes=[];p.on('request',r=>{const u=new URL(r.url()).pathname;if(r.method()==='POST'&&/^\/api\/(werkplek|office)\//.test(u)&&!['/api/werkplek/mijn','/api/werkplek/overzicht','/api/office/rtgai','/api/office/onderzoeker'].includes(u))writes.push(u);});
  await p.goto(srv.base+'/apps/werkplek.html');await p.locator('[data-huis="rtg"]').waitFor();await p.locator('[data-huis="rtg"]').click();
  await p.locator('[data-open-kantoor="operations"]').waitFor();assert.equal(await p.locator('[data-open-kantoor]').count(),16);
  await weergaven(p,'campus-overzicht');
  const ids=await p.locator('[data-open-kantoor]').evaluateAll(es=>es.map(e=>e.dataset.openKantoor));
  for(const id of ids){await p.locator('.campus-menu summary').click();await p.locator('[data-kantoor="'+id+'"]').click();await p.locator('#campusTaak').waitFor();await geenOverloop(p);assert.ok((await p.locator('.tool-card').count())>=3);}
  await p.locator('.campus-menu summary').click();await p.locator('[data-kantoor="operations"]').click();await openActie(p,'Werkpunt voorbereiden');assert.equal(await p.locator('#campusTaak').evaluate(e=>e===document.activeElement),true);
  await openActie(p,'Bezetting bekijken');assert.equal(await p.locator('#campusMensen').evaluate(e=>e===document.activeElement),true);assert.deepEqual(writes,[]);
  await weergaven(p,'campus-werktafel');
  await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='32px');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
  await openActie(p,'Werkpunt voorbereiden');await p.locator('#campusTaak').fill('Controleer de ontvangen overdracht');await p.locator('#campusTaakForm button[type="submit"]').click();await p.waitForFunction(()=>document.querySelector('#campusTaken').textContent.includes('ontvangen overdracht'));
  await p.reload();await p.waitForFunction(()=>document.querySelector('#campusTaken')?.textContent.includes('ontvangen overdracht'));assert.deepEqual(writes,['/api/werkplek/taak']);
  await p.evaluate(t=>localStorage.setItem('rtg_office_token',t),office.token);
  await p.goto(srv.base+'/apps/rtgkantoor.html');await p.waitForFunction(()=>document.querySelector('#pct').textContent.includes('%'));
  const voor=writes.length;
  await openActie(p,'Gereedheid bekijken');assert.equal(await p.locator('#fase').evaluate(e=>e===document.activeElement),true);
  await openActie(p,'Journaal bekijken');assert.equal(await p.locator('#journaal').evaluate(e=>e===document.activeElement),true);
  await openActie(p,'Onderzoek voorbereiden');assert.equal(await p.locator('#oVraag').evaluate(e=>e===document.activeElement),true);assert.equal(writes.length,voor);
  await weergaven(p,'rtgkantoor-onderzoek');
  await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='32px');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
  await p.route('**/api/office/rtgai',r=>r.abort());await p.reload();await p.waitForFunction(()=>document.querySelector('#kantoorMelding').textContent.includes('niet bevestigd'));
  assert.match(await p.locator('#kantoorMelding').innerText(),/Geen verbinding/);assert.equal(await p.locator('#kRoer').isDisabled(),true);
  const gast=await browser.newContext({serviceWorkers:'block'}),g=await gast.newPage();letOpFouten(g,fouten);
  await g.goto(srv.base+'/apps/werkplek.html');await g.waitForFunction(()=>document.querySelector('#kiezer').textContent.includes('gesloten'));assert.equal(await g.locator('#huis').isVisible(),false);await gast.close();
  assert.deepEqual(fouten,[]);await ctx.close();
 }finally{await browser.close();await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
