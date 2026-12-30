/* Meldkamer en Defensie: gedeelde DS-werkplek met begrensde Edge-bediening. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop}=require('./lib/ds-toets');
const pw=laadPlaywright();
const routes={defensie:'/apps/defensie.html',meldkamer:'/apps/meldkamer.html'};
for(const app of ['defensie','meldkamer'])test(app+' DS: Edge bereidt alleen voor en rolgebonden werkplek blijft na herladen beschikbaar',{skip:geenBrowser(pw),timeout:180000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-dienst-ds-'));
 const srv=await startServer({env:{SMTP_URL:'',RTG_DATA_DIR:dir,RTG_AI_UIT:'1'}});
 let browser;
 try{
 browser=await pw.chromium.launch(browserOpties(pw));
 const post=async(p,b,t)=>{const r=await fetch(srv.base+'/api/supplier/'+p,{method:'POST',headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:JSON.stringify(b||{})});assert.equal(r.status,200,p);return r.json();};
 const code=app==='defensie'?'GARNIZOEN':'GUARDIA',roster=await post('roster',{code});
 const manager=roster.staff.find(x=>x.role==='manager'),login=await post('login',{code,staffId:manager.id,pin:'1234'});
 const p=await browser.newPage({viewport:{width:390,height:900},serviceWorkers:'block',reducedMotion:'reduce'}),errors=[];
 p.setDefaultTimeout(15000);letOpFouten(p,errors);
 await p.addInitScript(({app,token})=>{sessionStorage.setItem('rtg_'+(app==='defensie'?'def':app)+'_token',token);localStorage.setItem('rtg_cookieinfo_v1','1');localStorage.setItem('rtg_lang','nl');},{app,token:login.token});
 const endpoint=app==='defensie'?'def/overzicht':'hulp/overzicht';
 const before=await post(endpoint,{},login.token);
 await p.goto(srv.base+routes[app]);await p.locator('#eenheden').getByText(/./).first().waitFor();
 await weergaven(p,app);
 await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
 if(app==='defensie')await p.getByRole('navigation',{name:'Delen van deze app'}).getByRole('button',{name:'Materieel',exact:true}).click();
 const action=app==='defensie'?'Materieel voorbereiden':'Eenheid voorbereiden',field=app==='defensie'?'mNaam':'eNaam';
 await openActie(p,action);assert.equal(await p.evaluate(()=>document.activeElement.id),field);
 assert.deepEqual(await post(endpoint,{},login.token),before,'Edge veroorzaakt geen zakelijke mutatie');
 if(app==='meldkamer'){
  assert.equal(await p.locator('#kZiekenhuis').isVisible(),false);
  await openActie(p,'Lees het korpsoverzicht');await p.getByText(/Automatisch zonder AI/).waitFor();
 }
 await weergaven(p,app+'-werkplek');
 await p.reload();await p.locator('#'+field).waitFor();assert.deepEqual(await post(endpoint,{},login.token),before);
 const guest=await browser.newPage({viewport:{width:390,height:900},serviceWorkers:'block'});
 await guest.goto(srv.base+routes[app]);const guestInput=guest.locator(app==='meldkamer'?'.rp-rij input':'#lCode');await guestInput.waitFor();assert.equal(await guest.locator('#vBord').isVisible(),false);
 await openActie(guest,'Organisatie aanmelden');assert.equal(await guestInput.evaluate(e=>document.activeElement===e),true);await guest.close();
 assert.deepEqual(errors,[]);
 }finally{if(browser)await browser.close();await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
