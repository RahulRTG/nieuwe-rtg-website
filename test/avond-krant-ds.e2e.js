/* Bronstatus, delen en lezen blijven domeinhandelingen; Edge opent het passende scherm. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop}=require('./lib/ds-toets');
const pw=laadPlaywright();
async function omgeving(run){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-avond-krant-'));
 const srv=await startServer({env:{SMTP_URL:'',RTG_DATA_DIR:dir,RTG_EXTERNE_AI_UIT:'1'}});
 const browser=await pw.chromium.launch(browserOpties(pw));
 const post=async(p,b,t)=>{const r=await fetch(srv.base+p,{method:'POST',headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:JSON.stringify(b||{})});assert.equal(r.status,200,p);return r.json();};
 try{
 const lid=await post('/api/auth/register',{name:'Lezer',email:'lezer@ds.test',password:'geheim123',geboortedatum:'1990-01-01',tier:'rtg',phone:'0612345678'});
 const ctx=await browser.newContext({viewport:{width:390,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
 await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_cookieinfo_v1','1');},lid.token);
 const p=await ctx.newPage(),errors=[];p.setDefaultTimeout(10000);letOpFouten(p,errors);
 await run({p,post,token:lid.token,base:srv.base,browser,errors});assert.deepEqual(errors,[]);
 }finally{await browser.close();await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
}
async function vergroot(p){await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');}
test('Een avond DS: Edge leest zonder aanvraag, oude voorstellen verdwijnen en deelinvoer blijft bij uitval',{skip:geenBrowser(pw),timeout:120000},()=>omgeving(async({p,post,token,base})=>{
 let requests=0;p.on('request',r=>{if(r.url().endsWith('/api/avond/aanvragen'))requests++;});
 await p.goto(base+'/apps/avond.html');await openActie(p,'Bekijk mijn avonden');await p.getByText('Er staat nog geen avond gepland.',{exact:true}).waitFor();
 await openActie(p,'Open de avondplanner');assert.equal(requests,0);
 await p.locator('#budget').fill('120');await p.locator('#bPlan').click();await p.locator('#planVak').waitFor();
 await weergaven(p,'avond');await vergroot(p);
 assert.notEqual(await p.locator('#balk').evaluate(e=>getComputedStyle(e).position),'fixed');
 await p.locator('#thuis').fill('19:30');await p.locator('#bPlan').click();await p.waitForFunction(()=>document.querySelector('#melding').textContent.includes('minuten te laat'));
 assert.equal(await p.locator('#planVak').isVisible(),false);assert.equal(await p.locator('#bVraag').isVisible(),false);assert.equal(requests,0);
 await openActie(p,'Bekijk mijn deelvoorkeuren');await p.locator('#v_drank').fill('Water zonder ijs');await p.locator('#d_drank').selectOption('gevraagd');
 await p.route('**/api/avond/voorkeuren',r=>r.request().postDataJSON().zet?r.abort('failed'):r.continue());
 await p.locator('#bDna').click();await p.getByText(/Opslaan is niet bevestigd/).waitFor();assert.equal(await p.locator('#v_drank').inputValue(),'Water zonder ijs');
 await p.unroute('**/api/avond/voorkeuren');await p.locator('#bDna').click();await p.getByText(/^Opgeslagen\./).waitFor();
 await p.reload();await openActie(p,'Bekijk mijn deelvoorkeuren');await p.waitForFunction(()=>document.querySelector('#v_drank')?.value==='Water zonder ijs');assert.equal(await p.locator('#d_drank').inputValue(),'gevraagd');
 await p.route('**/api/avond/voorkeuren',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Voorkeuren tijdelijk niet bereikbaar.'})}));
 await openActie(p,'Open de avondplanner');await openActie(p,'Bekijk mijn deelvoorkeuren');await p.getByText('Voorkeuren tijdelijk niet bereikbaar.',{exact:true}).waitFor();assert.equal(await p.locator('#bDna').isDisabled(),true);assert.equal(await p.locator('#v_drank').count(),0);
}));
test('Krant DS: bronpublicatie, toetsenbordlezen, heropenen, gastinlog en ingetrokken artikelen',{skip:geenBrowser(pw),timeout:120000},()=>omgeving(async({p,post,base,browser,errors})=>{
 const rooster=await post('/api/supplier/roster',{code:'BODE'});
 const zaak=await post('/api/supplier/login',{code:'BODE',staffId:rooster.staff.find(x=>x.role==='manager').id,pin:'1234'});
 const red=(pad,b)=>post('/api/supplier/redactie/'+pad,b,zaak.token);
 const a=await red('snel',{titel:'De haven krijgt ruimte',chapo:'Een lokale afspraak.',inhoud:'Dit is het artikel van de uitgever.\nEen tweede alinea.'});
 await red('artikel/bewaar',{titel:'Nog een intern concept',inhoud:'Niet openbaar.'});
 await red('site/bewaar',{design:{blokken:[{id:'kop',type:'kop',tekst:'De krant van het eiland'}]}});
 let mutations=0;p.on('request',r=>{if(r.url().includes('/api/supplier/'))mutations++;});
 await p.goto(base+'/apps/krant.html');await p.getByRole('button',{name:/De Ibiza Bode/}).click();await p.getByRole('button',{name:'De haven krijgt ruimte',exact:true}).waitFor();
 assert.equal(await p.getByText('Nog een intern concept',{exact:true}).count(),0);
 await weergaven(p,'krant');await vergroot(p);
 await p.getByRole('button',{name:'De haven krijgt ruimte',exact:true}).focus();await p.keyboard.press('Enter');await p.locator('.lezen').waitFor();assert.match(await p.locator('.inhoud').innerText(),/Een tweede alinea/);
 await p.reload();await p.locator('.lezen').waitFor();assert.match(p.url(),/#/);await geenOverloop(p);
 await openActie(p,'Bekijk de krantengids');await p.getByRole('button',{name:/De Ibiza Bode/}).waitFor();assert.equal(mutations,0);
 const guest=await browser.newPage({viewport:{width:390,height:900}});letOpFouten(guest,errors);await guest.goto(base+'/apps/krant.html');await guest.getByRole('button',{name:'Ik heb al een account',exact:true}).click();await guest.locator('#rtgAdMail').fill('lezer@ds.test');await guest.locator('#rtgAdWw').fill('geheim123');await guest.getByRole('button',{name:'Inloggen en doorgaan',exact:true}).click();await guest.getByRole('button',{name:/De Ibiza Bode/}).waitFor();await guest.close();
 await red('artikel/concept',{id:a.artikel.id});await p.goto(base+'/apps/krant.html?zaak=BODE#'+a.artikel.id);await p.locator('#hoofd [role=status]').filter({hasNotText:'Artikel laden…'}).waitFor();assert.equal(await p.locator('.lezen').count(),0);
 await p.route('**/api/krant/gids',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Kranten tijdelijk niet bereikbaar.'})}));await openActie(p,'Bekijk de krantengids');await p.getByText('Kranten tijdelijk niet bereikbaar.',{exact:true}).waitFor();assert.equal(await p.locator('.krantkaart').count(),0);
}));
