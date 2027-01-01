/* Elf bestaande werkdelen delen de DS-Edge; uitvoerings- en mandaatgrenzen blijven bij de server. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,elevateTier,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop,beeld}=require('./lib/ds-toets');
const pw=laadPlaywright();
test('Privékantoor: elf werkdelen, veilige voorbereiding, echte zaken, fout en laat antwoord',{skip:geenBrowser(pw),timeout:180000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-private-office-'));
 const srv=await startServer({env:{SMTP_URL:'',RTG_DATA_DIR:dir,RTG_AI_UIT:'1'}}),browser=await pw.chromium.launch(browserOpties(pw));let vrij;
 try{
 const api=async(p,b,t)=>(await fetch(srv.base+'/api/'+p,{method:'POST',headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:JSON.stringify(b||{})})).json();
 const lid=await api('auth/register',{name:'Private DS',email:'private-ds@example.test',password:'geheim123',geboortedatum:'1980-03-03'});assert.ok(lid.token);
 const office=await api('office/login',{code:'RTG-OFFICE'});await elevateTier(srv.base,lid.token,'lifestyle',office.token);
 const ctx=await browser.newContext({viewport:{width:390,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
 await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_cookieinfo_v1','1');localStorage.setItem('rtg_lang','nl');},lid.token);
 const p=await ctx.newPage(),errors=[];p.setDefaultTimeout(10000);letOpFouten(p,errors);
 await p.goto(srv.base+'/apps/lifestyle.html');await p.locator('#aiFeiten').waitFor();
 const voor=await api('member/bureau/zaken',{},lid.token),mandaat=await api('member/bureau/delegatie',{},lid.token);
 for(const [tab,label] of [['nu','Nu'],['vooruit','Vooruit'],['zaken','Zaken'],['kantoor','Kantoor'],['woning','Woning'],['kring','Kring'],['bezit','Bezit'],['reis','Reis'],['veilig','Veilig'],['mandaat','Mandaat'],['graaf','Overzicht']]){
  await openActie(p,'Bekijk '+label);await p.locator('#paneel .kaart, #paneel .kop').first().waitFor();
  assert.equal(await p.locator('[data-t="'+tab+'"]').getAttribute('aria-pressed'),'true');
  await weergaven(p,'private-office-'+tab);await p.locator('#paneel').scrollIntoViewIfNeeded();await beeld(p,'private-office-'+tab+'-inhoud');
 }
 assert.deepEqual(await api('member/bureau/zaken',{},lid.token),voor);
 assert.deepEqual(await api('member/bureau/delegatie',{},lid.token),mandaat);
 await openActie(p,'Bekijk Zaken');await p.locator('#zT').waitFor();await openActie(p,'Bereid een verzoek voor');
 assert.equal(await p.locator('#zT').evaluate(e=>e===document.activeElement),true);
 assert.deepEqual(await api('member/bureau/zaken',{},lid.token),voor);
 await p.locator('#zT').fill('Mijn zorgvuldig voorbereide verzoek');await p.locator('#zS').selectOption('bijzonder');await p.locator('#zK').click();
 await p.locator('#paneel .item').filter({hasText:'Mijn zorgvuldig voorbereide verzoek'}).waitFor();
 const na=await api('member/bureau/zaken',{},lid.token);assert.equal(na.zaken.filter(z=>z.titel==='Mijn zorgvuldig voorbereide verzoek').length,1);
 await p.reload();await openActie(p,'Bekijk Zaken');await p.locator('#paneel .item').filter({hasText:'Mijn zorgvuldig voorbereide verzoek'}).waitFor();
 await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
 await p.route('**/api/member/bureau/zaken',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Zaken tijdelijk niet bereikbaar.'})}));
 await openActie(p,'Bekijk Zaken');await p.locator('#paneel [role="status"]').filter({hasText:'Zaken tijdelijk niet bereikbaar.'}).waitFor();
 assert.equal(await p.locator('#paneel .item').count(),0);assert.equal(await p.evaluate(()=>UIT),null);
 await p.unroute('**/api/member/bureau/zaken');await openActie(p,'Bekijk Zaken');await p.locator('#zT').waitFor();
 let ontvangen;const klaar=new Promise(r=>ontvangen=r),wacht=new Promise(r=>vrij=r);
 await p.route('**/api/member/bureau/tower',async r=>{const response=await r.fetch();ontvangen();await wacht;await r.fulfill({response});});
 await openActie(p,'Bekijk Vooruit');await klaar;await openActie(p,'Bekijk Zaken');await p.locator('#zT').waitFor();
 const oud=p.waitForResponse(r=>r.url().endsWith('/bureau/tower'));vrij();await oud;await p.evaluate(()=>new Promise(r=>setTimeout(r,100)));
 assert.equal(await p.locator('#zT').isVisible(),true);assert.equal(await p.evaluate(()=>UIT.naam),'Zaken');
 assert.deepEqual(errors,[]);
 // No account or an ordinary member cannot open privileged controls or prepare a case.
 const gast=await browser.newPage({serviceWorkers:'block'});await gast.goto(srv.base+'/apps/lifestyle.html');await gast.getByText('Log eerst in',{exact:true}).waitFor();assert.equal(await gast.locator('#zK').count(),0);await gast.close();
 const gewoon=await api('auth/register',{name:'Gewoon lid',email:'gewoon-ds@example.test',password:'geheim123',geboortedatum:'1980-03-03'});
 const geweigerd=await browser.newPage({serviceWorkers:'block'});await geweigerd.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_cookieinfo_v1','1');localStorage.setItem('rtg_lang','nl');},gewoon.token);await geweigerd.goto(srv.base+'/apps/lifestyle.html');await geweigerd.locator('#main').filter({hasText:'Lifestyle'}).waitFor();assert.equal(await geweigerd.locator('#chips').count(),0);assert.equal(await geweigerd.locator('#zK').count(),0);await geweigerd.close();
 await ctx.close();
 }finally{if(vrij)vrij();await browser.close();await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
