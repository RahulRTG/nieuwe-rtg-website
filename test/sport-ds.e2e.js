/* Sport en clubkantoor: echte bronketens en gedeelde schermcontracten. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten,keurLidGoed,maakBetaaldRtgTestaccount}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop}=require('./lib/ds-toets');
const pw=laadPlaywright();
async function omgeving(run){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-sport-ds-'));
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
test('Sport DS: Edge bereidt voor, reservering is eenmalig en toegang blijft na herladen',{skip:geenBrowser(pw),timeout:120000},()=>omgeving(async({p,post,token,base,dir,browser})=>{
 maakBetaaldRtgTestaccount(dir,'lezer@ds.test');
 let writes=0;p.on('request',r=>{if(r.url().endsWith('/api/member/sport/ticket/koop'))writes++;});
 await p.goto(base+'/apps/sport.html');await p.locator('.sport-match').first().waitFor();
 await openActie(p,'Bekijk de stand');await p.locator('.sport-table table').waitFor();
 await weergaven(p,'sport');await vergroot(p);
 await openActie(p,'Kies een wedstrijd');await p.locator('#tkGo').waitFor();assert.equal(writes,0);
 const count=(await post('/api/member/sport/tickets',{},token)).tickets.length;
 await p.locator('#tkGo').click();await p.locator('.sport-ticket-code').first().waitFor();assert.equal(writes,1);
 assert.equal((await post('/api/member/sport/tickets',{},token)).tickets.length,count+1);
 const code=await p.locator('.sport-ticket-code').first().innerText();await p.reload();await p.getByText(code,{exact:true}).waitFor();
 assert.ok(await p.locator('.sport-ticket-qr').first().evaluate(e=>e.complete&&e.naturalWidth>0));
 await p.route('**/api/member/sport/tickets',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Uw tickets zijn tijdelijk niet bereikbaar.'})}));
 await openActie(p,'Mijn toegangstickets');await p.getByText('Uw tickets zijn tijdelijk niet bereikbaar.',{exact:true}).waitFor();assert.equal(await p.locator('.sport-ticket-code').count(),0);assert.equal(writes,1);
 await p.unroute('**/api/member/sport/tickets');await openActie(p,'Mijn toegangstickets');await p.getByText(code,{exact:true}).waitFor();
 const guest=await browser.newPage();await guest.goto(base+'/apps/sport.html');await guest.getByText(/Log eerst in via de RTG-app/).waitFor();assert.equal(await guest.locator('.sport-ticket-code').count(),0);await guest.close();
}));
test('Clubkantoor DS: Edge opent werkplek, team blijft bewaard en wisselen wist het werkbeeld',{skip:geenBrowser(pw),timeout:120000},()=>omgeving(async({p,post,base})=>{
 const roster=await post('/api/supplier/roster',{code:'FCRTG'}),manager=roster.staff.find(x=>x.role==='manager');
 const login=await post('/api/supplier/login',{code:'FCRTG',staffId:manager.id,pin:'1234'});
 await p.addInitScript(t=>localStorage.setItem('rtg_werk_fcrtg',t),login.token);
 await p.goto(base+'/apps/sportclub.html');await p.locator('[data-rol="teams"]').waitFor();
 await weergaven(p,'clubkantoor');await vergroot(p);
 await openActie(p,'Teams en jeugd');await p.locator('#tNaam').waitFor();
 await openActie(p,'Lees het cluboverzicht');await p.getByText(/Automatisch zonder AI/).waitFor();
 await p.locator('#tNaam').fill('DS jeugdteam');await p.locator('#tComp').fill('Eigen programma');await p.locator('#tMaak').click();await p.getByRole('heading',{name:'DS jeugdteam',exact:true}).waitFor();
 assert.ok((await post('/api/sport/teams',{},login.token)).teams.some(x=>x.naam==='DS jeugdteam'));
 await p.reload();await openActie(p,'Teams en jeugd');await p.getByRole('heading',{name:'DS jeugdteam',exact:true}).waitFor();
 await weergaven(p,'clubteams');await vergroot(p);
 await openActie(p,'Wissel clubmedewerker');await p.locator('#login').waitFor();assert.equal(await p.locator('#app').innerText(),'');assert.equal(await p.evaluate(()=>localStorage.getItem('rtg_werk_fcrtg')),null);
}));
