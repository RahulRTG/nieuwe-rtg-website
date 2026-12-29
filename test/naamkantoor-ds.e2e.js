/* Een stille uitgavefixture: alleen menselijke beoordeling, geen audio-opwekking. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten,maakBetaaldRtgTestaccount}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop}=require('./lib/ds-toets');
const pw=laadPlaywright();
test('Naamkantoor: Edge leest, de mens beslist, bronuitval wist oude aanvragen',{skip:geenBrowser(pw),timeout:120000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-naamkantoor-'));
 const srv=await startServer({env:{SMTP_URL:'',RTG_DATA_DIR:dir,OFFICE_CODE:'KANTOOR123',RTG_EXTERNE_AI_UIT:'1'}}),browser=await pw.chromium.launch(browserOpties(pw));
 const post=async(p,b,t)=>{const r=await fetch(srv.base+p,{method:'POST',headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:JSON.stringify(b||{})});assert.equal(r.status,200,p);return r.json();};
 try{
 const lid=await post('/api/auth/register',{name:'Naamaanvrager',email:'naam@ds.test',password:'geheim123',geboortedatum:'1990-01-01',tier:'rtg'});maakBetaaldRtgTestaccount(dir,'naam@ds.test');
 const kantoor=await post('/api/office/login',{code:'KANTOOR123'});
 const t=await post('/api/muziek/maak',{naam:'Stille beoordelingsproef'},lid.token);
 await post('/api/muziek/bewaar',{id:t.track.id,kanalen:[],klaar:true},lid.token);
 const uit=await post('/api/muziek/uitgeven',{id:t.track.id,onder:'rtg',toelichting:'Beoordeling van een lokale testuitgave.'},lid.token);
 const ctx=await browser.newContext({viewport:{width:390,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
 await ctx.addInitScript(t=>{localStorage.setItem('rtg_office_token',t);localStorage.setItem('rtg_cookieinfo_v1','1');},kantoor.token);
 const p=await ctx.newPage(),errors=[];p.setDefaultTimeout(10000);letOpFouten(p,errors);let writes=0;
 p.on('request',r=>{if(r.url().includes('/office/muziek/beslis'))writes++;});
 await p.goto(srv.base+'/apps/klankwerk-kantoor.html');await p.locator('#lijst h2').waitFor();await openActie(p,'Lees de naamaanvragen opnieuw');await p.locator('#lijst h2').waitFor();assert.equal(writes,0);
 await weergaven(p,'naamkantoor');await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
 p.once('dialog',d=>d.dismiss());await p.getByRole('button',{name:'De RTG-naam eronder',exact:true}).click();assert.equal(writes,0);
 await p.route('**/api/office/muziek',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Aanvragen tijdelijk niet bereikbaar.'})}));await openActie(p,'Lees de naamaanvragen opnieuw');await p.getByText('Aanvragen tijdelijk niet bereikbaar.',{exact:true}).waitFor();assert.equal(await p.locator('#lijst .kaart').count(),0);
 await p.unroute('**/api/office/muziek');await openActie(p,'Lees de naamaanvragen opnieuw');await p.locator('#lijst h2').waitFor();
 await p.getByLabel('Reden',{exact:true}).fill('Nog niet onder onze naam.');await p.getByRole('button',{name:'Niet onder onze naam',exact:true}).click();await p.getByText('Geen openstaande aanvragen.',{exact:false}).waitFor();
 const zaal=await post('/api/muziek/zaal',{},lid.token);assert.equal(zaal.uitgaven.find(u=>u.id===uit.uitgave.id).onder,'codenaam');assert.equal(writes,1);
 await p.reload();await p.getByText('Geen openstaande aanvragen.',{exact:false}).waitFor();assert.deepEqual(errors,[]);
 await ctx.close();const guest=await browser.newPage();await guest.goto(srv.base+'/apps/klankwerk-kantoor.html');await guest.getByText('Nog niet aangemeld',{exact:true}).waitFor();assert.equal(await guest.locator('#opnieuw').isVisible(),false);await guest.close();
 }finally{await browser.close();await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
