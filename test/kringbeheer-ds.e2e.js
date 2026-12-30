/* Eigen gegevens, broncontroles en passengrens blijven onder de bestaande server. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten,elevateTier}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop}=require('./lib/ds-toets');
const pw=laadPlaywright();
async function deel(p,naam){await p.getByRole('navigation',{name:'Delen van deze app'}).getByRole('button',{name:naam,exact:true}).click();}
test('Kringbeheer: duurzame personen en clubs, broncontrole, gastpassen en toegangsgrens',{skip:geenBrowser(pw),timeout:120000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-kringbeheer-'));
 const srv=await startServer({env:{RTG_DATA_DIR:dir,SMTP_URL:''}});
 const browser=await pw.chromium.launch(browserOpties(pw));
 const api=async(p,b,t)=>{const r=await fetch(srv.base+p,{method:'POST',headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:JSON.stringify(b||{})});assert.equal(r.status,200,p);return r.json();};
 try{
  const lid=await api('/api/auth/register',{name:'Kring Lid',email:'kring-ds@x.nl',password:'geheim123',geboortedatum:'1990-01-01',tier:'rtg',pasApp:'rtg'});await elevateTier(srv.base,lid.token,'lifestyle');
  const ctx=await browser.newContext({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
  await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_cookieinfo_v1','1');},lid.token);
  const p=await ctx.newPage(),fouten=[],verzoeken=[];p.setDefaultTimeout(10000);letOpFouten(p,fouten);
  p.on('request',r=>{if(r.method()==='POST'&&/\/api\/member\/rechterhand\//.test(r.url()))verzoeken.push(new URL(r.url()).pathname);});
  const rh=(pad,b)=>api('/api/member/rechterhand/'+pad,b,lid.token);
  await p.goto(srv.base+'/apps/entourage.html');await p.locator('#pAdd').waitFor();
  let voor=verzoeken.length;await deel(p,'Uw gezelschap (0)');await openActie(p,'Persoon voorbereiden');await p.locator('#pN').waitFor();assert.equal(verzoeken.length,voor);
  await p.locator('#pN').fill('Reiziger DS');await p.locator('#pB').selectOption('vriend');await p.locator('#pT').fill('0612345678');await p.locator('#pDi').fill('vegetarisch');await p.locator('#pP').fill('2020-01-01');await p.locator('#pAdd').click();await p.locator('[data-pbewerk]').waitFor({state:'attached'});await deel(p,'Uw gezelschap (1)');
  let ent=await rh('entourage');assert.equal(ent.gezelschap.length,1);const id=ent.gezelschap[0].id;assert.equal(ent.attenties[0].verlopen,true);
  await p.locator('[data-mee]').check();await deel(p,'Gezelschap samenstellen');await openActie(p,'Controleer de gekozen reizigers');await p.locator('#gU b').waitFor();const bron=await rh('entourage/gezelschap',{ids:[id]});assert.equal(await p.locator('#gU b').innerText(),bron.tekst);
  await deel(p,'Uw gezelschap (1)');await p.locator('[data-pbewerk]').click();await p.locator('#pV').fill('Rustige kamer');await p.locator('#pAdd').click();await p.waitForFunction(()=>document.querySelector('.item').textContent.includes('Rustige kamer'));
  await deel(p,'Uw gezelschap (1)');
  // De documentdialoog blijft de bronhandeling; Edge bewaart niets stilzwijgend.
  const antwoorden=['visum','2031-04-01','PROEF-123','Alleen lokale proef'];const prompt=d=>d.accept(antwoorden.shift());p.on('dialog',prompt);await p.locator('[data-doc]').click();await p.waitForFunction(()=>document.querySelector('.documenten').textContent.includes('PROEF-123'));p.off('dialog',prompt);assert.equal(antwoorden.length,0);
  await weergaven(p,'entourage');await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
  await p.route('**/api/member/rechterhand/entourage',r=>r.abort());await openActie(p,'Lees het overzicht opnieuw');await p.getByText('Kon het gezelschap niet laden.',{exact:true}).waitFor();assert.equal(await p.locator('[data-pbewerk]').count(),0);await p.unroute('**/api/member/rechterhand/entourage');await openActie(p,'Lees het overzicht opnieuw');await p.locator('[data-pbewerk]').waitFor({state:'attached'});await deel(p,'Uw gezelschap (1)');
  await p.goto(srv.base+'/apps/cercle.html');await p.locator('#cAdd').waitFor();voor=verzoeken.length;await deel(p,'Uw clubs');await openActie(p,'Club voorbereiden');await p.locator('#cN').waitFor();assert.equal(verzoeken.length,voor);
  for(const [veld,waarde] of Object.entries({cN:'Club DS',cS:'Haarlem',cL:'DS-12',cSi:'2024',cG:'2',cD:'Informeel',cR:'Voorbeeldclub Parijs'}))await p.locator('#'+veld).fill(waarde);
  await p.locator('#cAdd').click();await p.locator('[data-bewerk]').waitFor({state:'attached'});await deel(p,'Uw clubs');await p.locator('[data-bewerk]').click();assert.equal(await p.locator('#cN').evaluate(e=>e===document.activeElement),true);await p.locator('#cD').fill('Nette kleding');await p.locator('#cAdd').click();await p.waitForFunction(()=>document.querySelector('.club').textContent.includes('Nette kleding'));await deel(p,'Waar kan ik terecht?');await p.locator('#cW').fill('Haarlem');await openActie(p,'Zoek in uw clubgegevens');await p.locator('#cWu .club').waitFor();const waar=await rh('cercle/waarheen',{stad:'Haarlem'});assert.ok((await p.locator('#cWu').innerText()).includes(waar.bron));
  await deel(p,'Uw clubs');const gastAntwoorden=['Reiziger DS','Haarlem','Lokale test'];const gastPrompt=d=>d.accept(gastAntwoorden.shift());p.on('dialog',gastPrompt);await p.locator('[data-gast]').click();await p.locator('[data-gast-terug]').waitFor();p.off('dialog',gastPrompt);assert.equal((await rh('cercle')).gastpassen,1);
  p.once('dialog',d=>d.accept());await p.locator('[data-gast-terug]').click();await p.waitForFunction(()=>!document.querySelector('[data-gast-terug]'));assert.equal((await rh('cercle')).gastpassen,2);
  await weergaven(p,'cercle');await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
  await p.reload();await p.locator('[data-bewerk]').waitFor({state:'attached'});await deel(p,'Uw clubs');assert.equal(await p.locator('.stat .n').first().innerText(),'1');
  await p.route('**/api/member/rechterhand/cercle',r=>r.fulfill({status:200,contentType:'application/json',body:'{}'}));await openActie(p,'Lees het overzicht opnieuw');await p.getByText('Kon uw Cercle niet laden.',{exact:true}).waitFor();assert.equal(await p.locator('.stat').count(),0);await p.unroute('**/api/member/rechterhand/cercle');await openActie(p,'Lees het overzicht opnieuw');await p.locator('[data-bewerk]').waitFor({state:'attached'});await deel(p,'Uw clubs');
  p.once('dialog',d=>d.dismiss());await p.locator('[data-weg]').click();assert.equal((await rh('cercle')).aantal,1);
  const gast=await browser.newContext({serviceWorkers:'block'}),g=await gast.newPage();letOpFouten(g,fouten);
  await g.goto(srv.base+'/apps/entourage.html');await g.getByRole('heading',{name:'Log eerst in',exact:true}).waitFor();assert.equal(await g.locator('#pAdd').count(),0);await g.goto(srv.base+'/apps/cercle.html');await g.getByRole('heading',{name:'Log eerst in',exact:true}).waitFor();assert.equal(await g.locator('#cAdd').count(),0);
  assert.deepEqual(fouten,[]);await gast.close();await ctx.close();
 }finally{await browser.close();await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
