/* De Foundation-ingang behoudt de echte gezinssessie, rolgrenzen en toestemming. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {gezinAanAccount}=require('./gezinaccount');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop,beeld}=require('./lib/ds-toets');
const pw=laadPlaywright();
test('Foundation: voorbereiding, gezinssessie, drie werkdelen, appkeuze en leesfout',{skip:geenBrowser(pw),timeout:180000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-foundation-home-'));
 const srv=await startServer({env:{SMTP_URL:'',RTG_DATA_DIR:dir,RTG_AI_UIT:'1',RTG_MAGNAAT_TEST:'1',RTF_GEZIN_ACCOUNTPLICHT:'1'}}),browser=await pw.chromium.launch(browserOpties(pw));
 try{
 const ctx=await browser.newContext({viewport:{width:390,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
 await ctx.addInitScript(()=>{localStorage.setItem('rtg_cookieinfo_v1','1');localStorage.setItem('rtg_lang','nl');});
 const p=await ctx.newPage(),errors=[];letOpFouten(p,errors);
 await p.goto(srv.base+'/apps/foundation/index.html');await p.locator('#vWelkom').waitFor();
 await weergaven(p,'foundation-welkom');
 let mutaties=0;p.on('request',r=>{if(/eigen-gezin\/(maak|kind)|gezin\/maak/.test(r.url()))mutaties++;});
 await openActie(p,'Open mijn gezin via RTG');await p.locator('#dlgAccount[open]').waitFor();assert.match(await p.locator('#aTitel').innerText(),/inloggen/);
 await p.keyboard.press('Escape');assert.equal(mutaties,0);
 await openActie(p,'Open gezinslogin');await p.locator('#dlgLogin[open]').waitFor();
 await p.locator('#gCode').fill('GC.NIETBESTAAND');await p.locator('#gPin').fill('1234');await p.locator('#gDoe').click();await p.locator('#gFout').filter({hasText:/./}).waitFor();
 for(const width of [390,820,1440]){await p.setViewportSize({width,height:900});for(const m of ['licht','donker','bordeaux']){await p.evaluate(m=>RTGDs.weergave.zet(m),m);await geenOverloop(p);}}await beeld(p,'foundation-login');await p.keyboard.press('Escape');
 const g=await gezinAanAccount(srv.base,{gezinsnaam:'Gezin DS',naam:'Ouder DS',kind:{naam:'Kind DS',geboortedatum:'2015-04-04'}});
 await p.evaluate(g=>{localStorage.setItem('rtg_member_token',g.ouder.token);localStorage.setItem('rtf_sessie',JSON.stringify({code:g.code,token:g.token,gezin:g.gezin,profiel:g.profiel}));},g);
 await p.reload();await p.locator('#vVoorzijde').waitFor();
 // The existing contract remains a separate source-owned gate if not complete.
 await p.locator('#rtfOnb').waitFor();
 for(const field of await p.locator('#rtfOnbVelden input').all()){const type=await field.getAttribute('type');await field.fill(type==='email'?'ouder-ds@example.test':type==='date'?'1980-03-03':type==='tel'?'0612345678':'Ouder DS');}
 await p.locator('#rtfOnbNaam').fill('Ouder DS');await p.locator('#rtfOnbAkk').check();await beeld(p,'foundation-overeenkomst');
 await p.locator('#rtfOnbDoe').click();await p.locator('#rtfOnb').waitFor({state:'hidden'});
 for(const [a,id] of [['Bekijk vandaag','vandaag'],['Bekijk ontwikkeling','groei'],['Bekijk mijn kring','kring']]){await openActie(p,a);await p.locator('[data-rtf-paneel="'+id+'"]:visible').waitFor();await weergaven(p,'foundation-'+id);}
 await openActie(p,'Bekijk alle onderdelen');await p.locator('#vHub').waitFor();await p.locator('#rtfZoek').fill('agenda');assert.ok(await p.locator('.tile:visible').count()>0);await p.locator('#rtfZoek').fill('zzzzonbestaand');assert.equal(await p.locator('.tile:visible').count(),0);await p.locator('#rtfZoek').fill('');await weergaven(p,'foundation-onderdelen');
 await openActie(p,'Bekijk vandaag');
 await p.route('**/api/rtf/leven/kring',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Tijdelijk niet bereikbaar'})}));
 await openActie(p,'Bekijk mijn kring');await p.locator('#rtfKringLijst').filter({hasText:'konden niet worden opgehaald'}).waitFor();assert.doesNotMatch(await p.locator('#rtfKringLijst').innerText(),/geen persoonlijke banden/);
 await p.unroute('**/api/rtf/leven/kring');await openActie(p,'Bekijk mijn kring');await p.locator('#rtfKringLijst').filter({hasText:'geen persoonlijke banden'}).waitFor();
 await p.reload();await p.locator('#rtfVoorNaam').filter({hasText:'Ouder DS'}).waitFor();assert.equal(mutaties,0);
 await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);
 await p.evaluate(()=>document.documentElement.style.fontSize='');
 await openActie(p,'Open gezin en berichten');await p.locator('#sbProf').waitFor({state:'visible'});
 assert.deepEqual(errors,[]);await ctx.close();
 const kc=await browser.newContext({viewport:{width:390,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
 await kc.addInitScript(g=>{localStorage.setItem('rtg_cookieinfo_v1','1');localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtf_sessie',JSON.stringify({code:g.code,token:g.kind.token,profiel:g.kind.profiel}));},g);
 const k=await kc.newPage();letOpFouten(k,errors);await k.goto(srv.base+'/apps/foundation/index.html');await k.locator('#rtfVoorNaam').filter({hasText:'Kind DS'}).waitFor();
 await k.route('**/api/rtf/leerling/paspoort',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Niet bereikbaar'})}));
 await openActie(k,'Bekijk ontwikkeling');await k.locator('#rtfGroeiVolgende').filter({hasText:'konden niet worden opgehaald'}).waitFor();assert.equal(await k.locator('.rtf-groei-doel').count(),0);
 await k.unroute('**/api/rtf/leerling/paspoort');await openActie(k,'Bekijk ontwikkeling');await k.locator('.rtf-groei-doel').first().waitFor();await beeld(k,'foundation-kind-ontwikkeling');
 await openActie(k,'Bekijk alle onderdelen');assert.equal(await k.locator('#secOuder').isVisible(),false);assert.equal(await k.locator('#secKind').isVisible(),true);await weergaven(k,'foundation-kind-onderdelen');assert.deepEqual(errors,[]);await kc.close();
 }finally{await browser.close();await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
