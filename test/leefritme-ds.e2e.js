/* Eigen trainingen en uitgaven: bestaande bronnen, geen muziek gegenereerd. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten,maakBetaaldRtgTestaccount}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop}=require('./lib/ds-toets');
const pw=laadPlaywright();
async function omgeving(run){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-leefritme-'));
 const srv=await startServer({env:{SMTP_URL:'',RTG_DATA_DIR:dir,RTG_EXTERNE_AI_UIT:'1'}});
 const browser=await pw.chromium.launch(browserOpties(pw));
 const post=async(p,b,t)=>{const r=await fetch(srv.base+p,{method:'POST',headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:JSON.stringify(b||{})});assert.equal(r.status,200,p);return r.json();};
 try{
 const lid=await post('/api/auth/register',{name:'Eigen ritme',email:'ritme@ds.test',password:'geheim123',geboortedatum:'1990-01-01',tier:'rtg'});maakBetaaldRtgTestaccount(dir,'ritme@ds.test');
 const ctx=await browser.newContext({viewport:{width:390,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
 await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_cookieinfo_v1','1');},lid.token);
 const p=await ctx.newPage(),errors=[];p.setDefaultTimeout(10000);letOpFouten(p,errors);
 await run({p,post,token:lid.token,base:srv.base,browser});assert.deepEqual(errors,[]);
 }finally{await browser.close();await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
}
async function vergroot(p){await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');}
test('Training DS: Edge opent invoer, aftekenen bewaart de bron, uitval wist oude stand',{skip:geenBrowser(pw),timeout:120000},()=>omgeving(async({p,post,token,base,browser})=>{
 let writes=0;p.on('request',r=>{if(/\/api\/training\/(zet|deed|weg)/.test(r.url()))writes++;});
 await p.goto(base+'/apps/training.html');await p.getByText('Er staat vandaag niets in uw schema.',{exact:true}).waitFor();
 await openActie(p,'Open een eigen training');assert.equal(await p.locator('#tNaam').evaluate(e=>e===document.activeElement),true);assert.equal(writes,0);
 await p.locator('#tNaam').fill('Mijn wandeling');await p.locator('#tWat').fill('Eigen route, eigen tempo');await p.locator('#tDagen').fill('1,2,3,4,5,6,7');await p.locator('#tDuur').fill('25');await p.locator('#tVanWie').fill('Mijzelf');await p.locator('#tMaak').click();await openActie(p,'Mijn schema');await p.locator('#schema h3').waitFor();
 await weergaven(p,'training');await vergroot(p);
 await openActie(p,'Vandaag op schema');await p.locator('[data-deed]').click();await p.getByText(/minuten.*afgetekend/).waitFor();
 assert.equal((await post('/api/metingen',{},token)).beeld.beweging.vandaag,25);
 await p.reload();await openActie(p,'Mijn schema');await p.locator('#schema h3').waitFor();assert.match(await p.locator('#log').innerText(),/Mijn wandeling/);
 const before=writes;p.once('dialog',d=>d.dismiss());await p.locator('[data-weg]').click();assert.equal(writes,before);
 await p.route('**/api/training',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Uw schema is tijdelijk niet bereikbaar.'})}));
 await openActie(p,'Vandaag op schema');await openActie(p,'Lees mijn trainingen opnieuw');await p.getByText('Uw schema is tijdelijk niet bereikbaar.',{exact:true}).waitFor();assert.equal(await p.locator('#schema .tr').count(),0);assert.equal(await p.locator('#log .log').count(),0);assert.equal(writes,before);
 await p.unroute('**/api/training');await openActie(p,'Lees mijn trainingen opnieuw');await openActie(p,'Mijn schema');await p.locator('#schema h3').waitFor();
 const guest=await browser.newPage();await guest.goto(base+'/apps/training.html');await guest.waitForFunction(()=>!document.querySelector('#vandaag').textContent.includes('Laden'));assert.equal(await guest.locator('#schema .tr').count(),0);await guest.close();
}));
test('De Zaal DS: Edge filtert zonder mutatie, reacties blijven bronhandelingen en mislukken zichtbaar',{skip:geenBrowser(pw),timeout:120000},()=>omgeving(async({p,post,token,base,browser})=>{
 const track=await post('/api/muziek/maak',{naam:'Stille uitgaveproef'},token);await post('/api/muziek/bewaar',{id:track.track.id,kanalen:[],klaar:true},token);await post('/api/muziek/uitgeven',{id:track.track.id,onder:'codenaam',toelichting:'Alleen metadata voor deze schermproef.'},token);
 let writes=0,plays=0;p.on('request',r=>{if(/\/uitgave\/(mooi|reageer)/.test(r.url()))writes++;if(r.url().endsWith('/api/muziek/uitgave'))plays++;});
 await p.goto(base+'/apps/zaal.html');await p.getByRole('heading',{name:'Stille uitgaveproef',exact:true}).waitFor();
 await openActie(p,'Bekijk uitgaven onder de RTG-naam');await p.waitForFunction(()=>!document.querySelector('#zaal').textContent.includes('Stille uitgaveproef')); assert.equal(await p.locator('#fRtg').getAttribute('aria-pressed'),'true');
 await openActie(p,'Bekijk mijn uitgaven');await p.getByRole('heading',{name:'Stille uitgaveproef',exact:true}).waitFor();assert.equal(writes,0);assert.equal(plays,0);
 await weergaven(p,'zaal');await vergroot(p);
 await p.getByRole('button',{name:'Reacties · 0',exact:true}).click();await p.getByLabel('Uw reactie op Stille uitgaveproef').fill('Zichtbare testreactie');
 await p.route('**/api/muziek/uitgave/reageer',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Reactie niet bevestigd.'})}));await p.getByRole('button',{name:'Plaatsen',exact:true}).click();await p.getByText('Reactie niet bevestigd.',{exact:true}).waitFor();assert.equal(await p.locator('.reactie').count(),0);assert.equal(await p.getByLabel('Uw reactie op Stille uitgaveproef').inputValue(),'Zichtbare testreactie');
 await p.unroute('**/api/muziek/uitgave/reageer');await p.getByRole('button',{name:'Plaatsen',exact:true}).click();await p.locator('.reactie').filter({hasText:'Zichtbare testreactie'}).waitFor();
 await p.reload();await p.getByRole('button',{name:'Reacties · 1',exact:true}).click();await p.locator('.reactie').filter({hasText:'Zichtbare testreactie'}).waitFor();
 await p.route('**/api/muziek/zaal',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Uitgaven tijdelijk niet bereikbaar.'})}));await openActie(p,'Bekijk alle uitgaven');await p.getByText('Uitgaven tijdelijk niet bereikbaar.',{exact:true}).waitFor();assert.equal(await p.locator('#zaal .kaart').count(),0);
 await p.unroute('**/api/muziek/zaal');await openActie(p,'Bekijk alle uitgaven');await p.getByRole('heading',{name:'Stille uitgaveproef',exact:true}).waitFor();assert.equal(plays,0);
 const guest=await browser.newPage();await guest.goto(base+'/apps/zaal.html');await guest.getByText('Log eerst in',{exact:true}).waitFor();assert.equal(await guest.locator('#fAlles').isDisabled(),true);assert.equal(await guest.locator('#stopKnop').isDisabled(),true);await guest.close();
}));
