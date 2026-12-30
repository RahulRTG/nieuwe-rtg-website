'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {post}=require('./lib/foundation-kind-browser');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {nativeModalTab}=require('./lib/ds-toets');
const pw=laadPlaywright(),skip=geenBrowser(pw);let srv,tmp,browser,redactie,pda;
test.before(async()=>{if(skip)return;tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-werktools-'));srv=await startServer({env:{RTG_DATA_DIR:tmp,SMTP_URL:'',RTG_AI_UIT:'1'}});
 const roster=await post(srv.base,'/api/supplier/roster',{code:'BODE'});redactie=(await post(srv.base,'/api/supplier/login',{code:'BODE',staffId:roster.staff.find(x=>x.role==='manager').id,pin:'1234'})).token;
 const personeel=await post(srv.base,'/api/supplier/roster',{code:'MKKX'});pda=(await post(srv.base,'/api/supplier/login',{code:'MKKX',staffId:personeel.staff.find(x=>x.role!=='manager').id,pin:'5678'})).token;
 browser=await pw.chromium.launch(browserOpties(pw,{headless:true}));});
test.after(async()=>{if(browser)await browser.close();if(srv)await stop(srv);if(tmp)fs.rmSync(tmp,{recursive:true,force:true});});
async function open(app,token){const ctx=await browser.newContext({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});await ctx.addInitScript(({app,token})=>{localStorage.setItem('lang','nl');if(token)localStorage.setItem(app==='redactie'?'rtg_sup_token':'rtg_pda_token',token);},{app,token});const p=await ctx.newPage(),fouten=[];letOpFouten(p,fouten);await p.goto(srv.base+({redactie:'/apps/redactie.html',oog:'/apps/oog.html'}[app]));return {ctx,p,fouten};}
test('Redactie DS: dag, artikel, huisstijl, blokdialoog en cijfers met contextuele voorbereiding',{skip,timeout:180000},async()=>{
 const {ctx,p,fouten}=await open('redactie',redactie);let writes=0;p.on('request',r=>{if(/redactie\/(snel|artikel\/bewaar|artikel\/publiceer|site\/bewaar|huisstijl)$/.test(new URL(r.url()).pathname))writes++;});
 try{await p.locator('.kpis').waitFor();await weergaven(p,'redactie-dag');await openActie(p,'Nieuws voorbereiden');await p.locator('#snelSheet[open]').waitFor();await nativeModalTab(p,p.locator('#snelSheet'));await p.keyboard.press('Escape');assert.equal(await p.locator('#snelSheet').isVisible(),false);
 await openActie(p,'Artikelen');await p.locator('#nieuwArt').waitFor();await openActie(p,'Artikel voorbereiden');await p.locator('#a_titel').waitFor();await openActie(p,'Artikeltekst voorbereiden');assert.equal(await p.locator('#a_titel').evaluate(e=>e===document.activeElement),true);await weergaven(p,'redactie-artikel');
 await openActie(p,'Huisstijl-site');await p.locator('#doek').waitFor();await openActie(p,'Huisstijl voorbereiden');assert.equal(await p.locator('#h_naam').evaluate(e=>e===document.activeElement),true);await openActie(p,'Homepageblok toevoegen');await p.locator('#blokSheet[open]').waitFor();await nativeModalTab(p,p.locator('#blokSheet'));await p.locator('#blokkies button').first().click();await p.locator('#doek .ds-webblok__blok').first().waitFor();await weergaven(p,'redactie-bouwer');
 await openActie(p,'Cijfers');await weergaven(p,'redactie-cijfers');assert.equal(writes,0);assert.deepEqual(fouten,[]);
 }finally{await ctx.close();}
});
test('Eye DS: schouw en werkvloer, camera blijft uit bij Edge; expliciete start en stop',{skip,timeout:180000},async()=>{
 const {ctx,p,fouten}=await open('oog',pda);let writes=0;p.on('request',r=>{if(/oog\/(nulmeting|schouw|leer|uitgifte)$/.test(new URL(r.url()).pathname))writes++;});
 try{await p.locator('#vOog').waitFor();assert.equal(await p.locator('#cam').evaluate(e=>e.srcObject),null);await openActie(p,'Voertuig kiezen');assert.equal(await p.locator('#voertuig').evaluate(e=>e===document.activeElement),true);await weergaven(p,'oog-schouw');await openActie(p,'Werkvloer');await openActie(p,'Item voorbereiden');assert.equal(await p.locator('#leerNaam').evaluate(e=>e===document.activeElement),true);await weergaven(p,'oog-werkvloer');assert.equal(writes,0);
 // Hardwarefixture: lokaal canvas, geen echte camera of positief zakelijk antwoord nagebootst.
 await p.evaluate(()=>{window.cameraPogingen=0;RTGMedia.camera=async()=>{cameraPogingen++;throw new Error('Camera niet toegestaan');};});await p.locator('#cameraStart').click();await p.getByText('Camera niet toegestaan',{exact:true}).waitFor();assert.equal(await p.evaluate(()=>cameraPogingen),1);
 await p.evaluate(()=>{RTGMedia.camera=async()=>{const c=document.createElement('canvas');c.width=48;c.height=48;window.proefStream=c.captureStream(0);return proefStream;};});await p.locator('#cameraStart').click();await p.locator('#cameraStop').waitFor();await p.locator('#cameraStop').click();assert.equal(await p.evaluate(()=>proefStream.getTracks().every(t=>t.readyState==='ended')),true);assert.equal(writes,0);assert.deepEqual(fouten,[]);
 }finally{await ctx.close();}
});
test('Werktools DS: toegang en leesstoring tonen geen verzonnen lege registers',{skip,timeout:120000},async()=>{
 for(const app of ['redactie','oog']){const {ctx,p,fouten}=await open(app);try{await p.getByText(app==='redactie'?'Log in op de zaak-app':/Log eerst in op de personeels-app/).waitFor();await weergaven(p,app+'-toegang');assert.deepEqual(fouten,[]);}finally{await ctx.close();}}
 const {ctx,p,fouten}=await open('oog',pda);try{await p.locator('#vOog').waitFor();await p.route('**/api/staff/oog/schouwen',r=>r.fulfill({status:503,contentType:'application/json',body:'{}'}));await p.locator('#modeSchouw').click();await p.getByText('Schouwen kunnen niet worden opgehaald. Probeer opnieuw via Schouw.',{exact:true}).waitFor();assert.deepEqual(fouten,[]);}finally{await ctx.close();}
});

test('Redactie DS: huisstijl en homepage worden uitsluitend via bronknoppen bewaard en na herladen teruggelezen',{skip,timeout:90000},async()=>{
 const {ctx,p,fouten}=await open('redactie',redactie);try{
 await p.locator('.kpis').waitFor();await openActie(p,'Huisstijl-site');await p.locator('#h_naam').fill('De Werkplaats');await p.locator('#h_payoff').fill('Nieuws met aandacht');
 await Promise.all([p.waitForResponse(r=>r.url().endsWith('/redactie/huisstijl')&&r.status()===200),p.locator('#h_bewaar').click()]);
 await openActie(p,'Homepageblok toevoegen');await p.locator('#blokkies button').first().click();const aantal=await p.locator('#doek .ds-webblok__blok').count();
 await Promise.all([p.waitForResponse(r=>r.url().endsWith('/redactie/site/bewaar')&&r.status()===200),p.locator('#b_bewaar').click()]);
 await p.reload();await p.locator('.kpis').waitFor();await openActie(p,'Huisstijl-site');assert.equal(await p.locator('#h_naam').inputValue(),'De Werkplaats');assert.equal(await p.locator('#h_payoff').inputValue(),'Nieuws met aandacht');assert.equal(await p.locator('#doek .ds-webblok__blok').count(),aantal);
 await p.locator('#apparaten [data-a="telefoon"]').click();await p.locator('#doek .bwbalk').first().getByRole('button',{name:'Verbergen op telefoon',exact:true}).click();await p.locator('#b_voorbeeld').click();assert.equal(await p.locator('#doek .ds-webblok__blok').first().isVisible(),false);assert.equal(await p.locator('#doek .bwbalk').count(),0);await p.locator('#b_voorbeeld').click();assert.ok(await p.locator('#doek .bwbalk').count()>0);assert.deepEqual(fouten,[]);
 }finally{await ctx.close();}
});
test('Eye DS: vertrek tijdens cameratoestemming sluit een later teruggegeven stream',{skip,timeout:90000},async()=>{
 const {ctx,p,fouten}=await open('oog',pda);try{await p.locator('#vOog').waitFor();await p.evaluate(()=>{RTGMedia.camera=()=>new Promise(r=>window.cameraAntwoord=r);});await p.locator('#cameraStart').click();
 await p.evaluate(()=>{dispatchEvent(new PageTransitionEvent('pagehide'));const c=document.createElement('canvas');c.width=48;c.height=48;window.lateStream=c.captureStream(0);cameraAntwoord(lateStream);});
 await p.waitForFunction(()=>lateStream.getTracks().every(t=>t.readyState==='ended'));assert.equal(await p.locator('#cam').evaluate(e=>e.srcObject),null);assert.equal(await p.locator('#cameraStart').isEnabled(),true);assert.deepEqual(fouten,[]);
 }finally{await ctx.close();}
});
