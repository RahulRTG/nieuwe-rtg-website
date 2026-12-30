/* De echte catalogus blijft eigenaar; Edge vraagt alleen expliciet advies. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop}=require('./lib/ds-toets');
const pw=laadPlaywright();
test('Bedrijfspakketten: catalogus, Edge, ontbrekend advies en mislukte bronlezing',{skip:geenBrowser(pw),timeout:90000},async()=>{
 const srv=await startServer({env:{SMTP_URL:'',ANTHROPIC_API_KEY:'',RTG_EXTERNE_AI_UIT:'1'}}),browser=await pw.chromium.launch(browserOpties(pw));
 try{
 const r=await fetch(srv.base+'/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Ondernemer DS',email:'pakket-ds@x.nl',password:'geheim123',geboortedatum:'1985-05-05',tier:'rtg',pasApp:'rtg'})});assert.equal(r.status,200);const {token}=await r.json();
 const ctx=await browser.newContext({viewport:{width:390,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
 await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_cookieinfo_v1','1');},token);
 const p=await ctx.newPage(),errors=[];p.setDefaultTimeout(10000);letOpFouten(p,errors);
 await p.goto(srv.base+'/apps/pakketten.html');await p.locator('.type[data-id=horeca]').click();await p.locator('#situatie').waitFor();
 assert.equal(await p.locator('.type[data-id=horeca]').getAttribute('aria-pressed'),'true');
 assert.ok(await p.locator('.kamer').count()>0);assert.ok(await p.locator('.tk img').count()>0);
 const bron=await fetch(srv.base+'/api/pakket/advies',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({type:'horeca'})}).then(x=>x.json());
 assert.equal(await p.locator('.kaart h3').first().innerText(),bron.advies.naam);
 await p.locator('#situatie').fill('40 couverts, twee bars');await openActie(p,'Vraag advies over uw situatie');await p.getByText('Er is geen persoonlijk advies beschikbaar.',{exact:false}).waitFor();assert.equal(await p.locator('#maatGo').isEnabled(),true);
 await weergaven(p,'bedrijfspakketten');await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
 // Een nieuwe selectie wist eerst het oude exportmodel en oude adviesbediening.
 await p.route('**/api/pakket/advies',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Pakket tijdelijk niet beschikbaar.'})}));
 await p.locator('.type[data-id=tech]').click();await p.getByText('Pakket tijdelijk niet beschikbaar.',{exact:true}).waitFor();assert.equal(await p.locator('#situatie').count(),0);assert.equal(await p.locator('.kamer').count(),0);
 await p.unroute('**/api/pakket/advies');await p.locator('.type[data-id=tech]').click();await p.locator('#situatie').waitFor();
 await p.reload();await p.locator('.type').first().waitFor();assert.equal(await p.locator('#pakket').isVisible(),false);
 assert.deepEqual(errors,[]);await ctx.close();
 const g=await browser.newPage();await g.goto(srv.base+'/apps/pakketten.html');await g.getByText('Meld je eerst aan bij Rahul; dan zet ik de pakketten voor je klaar.').waitFor();assert.equal(await g.locator('.type').count(),0);await g.close();
 }finally{await browser.close();await stop(srv.child);}
});
