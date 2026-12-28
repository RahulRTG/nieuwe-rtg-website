/* Twee afzonderlijke redacties: bronrechten en expliciete publicatie blijven intact. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop}=require('./lib/ds-toets');
const pw=laadPlaywright();
test('Redactiewerk: Edge bereidt voor, concept blijft intern en drukkerij bewaart zijn editie',{skip:geenBrowser(pw),timeout:120000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-redactiewerk-'));
 const srv=await startServer({env:{RTG_DATA_DIR:dir,SMTP_URL:'',OFFICE_CODE:'REDACTIEWERK'}});
 const browser=await pw.chromium.launch(browserOpties(pw));
 const post=async(p,b,t)=>{const r=await fetch(srv.base+p,{method:'POST',headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:JSON.stringify(b)});assert.equal(r.status,200,p);return r.json();};
 try{
  const roster=await post('/api/supplier/roster',{code:'BODE'}),manager=roster.staff.find(s=>s.role==='manager');
  const zaak=await post('/api/supplier/login',{code:'BODE',staffId:manager.id,pin:'1234'});
  const office=await post('/api/office/login',{code:'REDACTIEWERK'});
  const ctx=await browser.newContext({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
  await ctx.addInitScript(t=>{localStorage.setItem('rtg_sup_token',t);localStorage.setItem('rtg_cookieinfo_v1','1');},zaak.token);
  const p=await ctx.newPage(),fouten=[],writes=[];letOpFouten(p,fouten);
  p.on('request',r=>{const u=new URL(r.url()).pathname;if(r.method()==='POST'&&/\/api\/(supplier|office)\/redactie/.test(u)&&!['/api/supplier/redactie/staat','/api/office/redactie','/api/office/redactie/nieuwstips'].includes(u))writes.push(u);});
  await p.goto(srv.base+'/apps/redactie-pda.html');await p.locator('#titel').waitFor();
  await openActie(p,'Verslag voorbereiden');assert.equal(await p.locator('#titel').evaluate(e=>e===document.activeElement),true);
  await openActie(p,'Recente stukken bekijken');assert.equal(await p.locator('#recent').evaluate(e=>e===document.activeElement),true);assert.deepEqual(writes,[]);
  await weergaven(p,'verslaggever');
  await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='32px');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
  await p.getByLabel('Kop',{exact:true}).fill('Een gecontroleerd verslag');await p.getByLabel('Tekst',{exact:true}).fill('Dit verslag blijft als concept binnen de eigen redactie.');
  await p.locator('#concept').click();await p.locator('#recent').getByText('Een gecontroleerd verslag').waitFor();
  await p.reload();await p.locator('#recent').getByText('Een gecontroleerd verslag').waitFor();assert.match(await p.locator('#recent').innerText(),/Concept/);
  assert.deepEqual(writes,['/api/supplier/redactie/artikel/bewaar']);
  const staat=await post('/api/supplier/redactie/staat',{},zaak.token);assert.equal(staat.tellers.live,0);
  await p.route('**/api/supplier/redactie/artikel/bewaar',r=>r.abort());await p.locator('#titel').fill('Onbevestigd verslag');await p.locator('#concept').click();
  await p.waitForFunction(()=>document.querySelector('#melding').textContent.includes('niet bevestigd'));assert.equal(await p.locator('#titel').inputValue(),'Onbevestigd verslag');
  await p.unroute('**/api/supplier/redactie/artikel/bewaar');
  await p.evaluate(t=>localStorage.setItem('rtg_office_token',t),office.token);
  await p.goto(srv.base+'/apps/redactiekantoor.html');await p.locator('#nOnd').waitFor();
  const voor=writes.length;
  for(const [naam,id] of [['Drukkerij bekijken','p-druk'],['Nieuwstips bekijken','p-tips'],['Schrijftafel bekijken','p-schrijf']]){
   await openActie(p,naam);await p.waitForFunction(id=>document.activeElement?.id===id,id);await weergaven(p,id);
  }
  assert.equal(writes.length,voor);
  await p.locator('#nOnd').fill('Redactionele overdracht');await p.locator('#nLeeg').click();await p.locator('#p-schrijf h4').filter({hasText:'Redactionele overdracht'}).waitFor();
  await p.reload();await p.locator('#p-schrijf h4').filter({hasText:'Redactionele overdracht'}).waitFor();
  await openActie(p,'Drukkerij bekijken');await p.locator('#eT').fill('Proefeditie');await p.locator('.kies').first().check();await p.locator('#eMaak').click();
  await p.locator('#p-druk h4').filter({hasText:'Proefeditie'}).waitFor();assert.match(await p.locator('#p-druk').innerText(),/samenstellen/);
  await p.reload();await openActie(p,'Drukkerij bekijken');await p.locator('#p-druk h4').filter({hasText:'Proefeditie'}).waitFor();
  assert.equal(writes.filter(p=>p.endsWith('/editie/maak')).length,1);assert.equal(writes.some(p=>p.endsWith('/artikel/status')||p.endsWith('/editie/status')),false);
  await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='32px');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
  await p.route('**/api/office/redactie',r=>r.abort());await p.reload();await p.getByText('Kon de redactie niet laden.',{exact:true}).waitFor();assert.equal(await p.locator('#eMaak').count(),0);
  const gast=await browser.newContext({serviceWorkers:'block'}),g=await gast.newPage();letOpFouten(g,fouten);
  await g.goto(srv.base+'/apps/redactie-pda.html');await g.getByText('Log in op de zaak-app',{exact:true}).waitFor();assert.equal(await g.locator('#pub').count(),0);
  await g.goto(srv.base+'/apps/redactiekantoor.html');await g.locator('#lGesprek').waitFor();assert.equal(await g.locator('#nLeeg').count(),0);
  assert.deepEqual(fouten,[]);await gast.close();await ctx.close();
 }finally{await browser.close();await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
