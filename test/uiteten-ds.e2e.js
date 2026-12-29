/* Bronstatus, delen en lezen blijven domeinhandelingen; Edge opent het passende scherm. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten,keurLidGoed,maakBetaaldRtgTestaccount}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop}=require('./lib/ds-toets');
const pw=laadPlaywright();
async function omgeving(run){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-uiteten-'));
 const srv=await startServer({env:{SMTP_URL:'',RTG_DATA_DIR:dir,RTG_EXTERNE_AI_UIT:'1'}});
 const browser=await pw.chromium.launch(browserOpties(pw));
 const post=async(p,b,t)=>{const r=await fetch(srv.base+p,{method:'POST',headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:JSON.stringify(b||{})});assert.equal(r.status,200,p);return r.json();};
 try{
 const lid=await post('/api/auth/register',{name:'Lezer',email:'lezer@ds.test',password:'geheim123',geboortedatum:'1990-01-01',tier:'rtg',phone:'0612345678'});
 await keurLidGoed(srv.base,lid.token,lid.state.user.codename,'1990-01-01');
 const ctx=await browser.newContext({viewport:{width:390,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
 await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_cookieinfo_v1','1');},lid.token);
 const p=await ctx.newPage(),errors=[];p.setDefaultTimeout(10000);letOpFouten(p,errors);
 await run({p,post,token:lid.token,base:srv.base,browser,errors,dir});assert.deepEqual(errors,[]);
 }finally{await browser.close();await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
}
async function vergroot(p){await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');}
test('Restaurants DS: Edge zoekt, voorbereiding schrijft niet, aanvraag blijft bij restaurant',{skip:geenBrowser(pw),timeout:120000},()=>omgeving(async({p,post,token,base})=>{
 let writes=0;p.on('request',r=>{if(r.url().endsWith('/api/reserveer'))writes++;});
 await p.goto(base+'/apps/foodcourt.html');await p.locator('.resto[data-code="KIKUNOI"]').waitFor();
 await openActie(p,'Zoek een restaurant');assert.equal(await p.locator('#avondZoek').evaluate(e=>e===document.activeElement),true);
 await p.locator('#avondZoek').fill(await p.locator('.resto[data-code="KIKUNOI"] h3').innerText());await p.locator('.resto[data-code="KIKUNOI"]').waitFor();assert.equal(writes,0);

 await weergaven(p,'restaurants');await vergroot(p);
 await p.locator('.resto[data-code="KIKUNOI"]').click();
 const datum=new Date(Date.now()+4*86400000).toISOString().slice(0,10);await p.locator('#rDatum').fill(datum);await p.locator('#rDatum').dispatchEvent('change');await p.locator('.slot:not([disabled])').first().click();await p.locator('#rReview').waitFor();assert.equal(writes,0);
 await geenOverloop(p);await p.locator('#rSubmit').click();await p.getByText('Aanvraag ontvangen. Het restaurant heeft nog niet bevestigd.',{exact:true}).waitFor();assert.equal(writes,1);
 assert.equal((await post('/api/reserveringen/mijn',{},token)).reserveringen.filter(x=>x.supplierCode==='KIKUNOI'&&x.datum===datum).length,1);
 await p.locator('#bladTerug').click();await p.locator('.resto[data-code="KIKUNOI"]').click();
 await p.route('**/api/foodcourt/tijden',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Vrije tijden tijdelijk niet bereikbaar.'})}));await p.locator('#rPlus').click();await p.getByText('Vrije tijden tijdelijk niet bereikbaar.',{exact:true}).waitFor();assert.equal(await p.locator('.slot').count(),0);assert.equal(writes,1);
}));
test('Uitgaan DS: Edge herleest, gastenlijst wordt bewaard, uitval is geen lege avond',{skip:geenBrowser(pw),timeout:120000},()=>omgeving(async({p,post,token,base,browser,dir})=>{
 maakBetaaldRtgTestaccount(dir,'lezer@ds.test');
 const zaken=(await post('/api/uitgaan',{},token)).zaken;const zaak=zaken.find(z=>z.events?.some(e=>e.vrij>=2));assert.ok(zaak,'seed heeft werkelijk een beschikbare avond');const event=zaak.events.find(e=>e.vrij>=2);
 let writes=0;p.on('request',r=>{if(r.url().endsWith('/api/event/rsvp'))writes++;});
 await p.goto(base+'/apps/uitgaan.html');await p.locator('.resto').first().waitFor();await openActie(p,'Lees mijn avond opnieuw');await p.locator('.resto').first().waitFor();assert.equal(writes,0);
 await weergaven(p,'uitgaan');await vergroot(p);
 await p.locator('.resto[data-code="'+zaak.code+'"]').click();await p.locator('[data-act=rsvp][data-id="'+event.id+'"]').click();await p.locator('#mijnWrap').getByText(event.naam,{exact:true}).waitFor();assert.equal(writes,1);
 await p.reload();await p.locator('#mijnWrap').getByText(event.naam,{exact:true}).waitFor();assert.ok((await post('/api/uitgaan/mijn',{},token)).avonden.some(x=>x.eventId===event.id));
 await p.route('**/api/uitgaan/mijn',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Onbereikbaar'})}));await openActie(p,'Lees mijn avond opnieuw');await p.getByText('Uw avond is momenteel niet volledig bereikbaar.',{exact:true}).waitFor();assert.equal(await p.locator('#mijnWrap [data-ev]').count(),0);
 await p.unroute('**/api/uitgaan/mijn');await openActie(p,'Lees mijn avond opnieuw');await p.locator('#mijnWrap').getByText(event.naam,{exact:true}).waitFor();assert.equal(writes,1);
 const guest=await browser.newPage();await guest.goto(base+'/apps/uitgaan.html');await guest.getByRole('heading',{name:'Log eerst in',exact:true}).waitFor();assert.equal(await guest.locator('.resto').count(),0);await guest.close();
}));
