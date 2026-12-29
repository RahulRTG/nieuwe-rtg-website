/* Alle kantoorwerkplekken gebruiken dezelfde shell; Edge leest zonder bestuursmutatie. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop}=require('./lib/ds-toets');
const pw=laadPlaywright();
test('Commandkantoor: alle werkplekken, Edge-lezen, thema’s en inlogdeur',{skip:geenBrowser(pw),timeout:120000},async()=>{
 const srv=await startServer({env:{SMTP_URL:'',OFFICE_CODE:'COMMAND-DS-PROEF',RTG_EXTERNE_AI_UIT:'1'}}),browser=await pw.chromium.launch(browserOpties(pw));
 try{
 const r=await fetch(srv.base+'/api/office/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:'COMMAND-DS-PROEF'})});assert.equal(r.status,200);const {token}=await r.json();
 const ctx=await browser.newContext({viewport:{width:390,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
 await ctx.addInitScript(t=>{localStorage.setItem('rtg_office_token',t);localStorage.setItem('rtg_cookieinfo_v1','1');},token);
 const p=await ctx.newPage(),errors=[];p.setDefaultTimeout(10000);letOpFouten(p,errors);
 await p.goto(srv.base+'/apps/command.html');await p.locator('#opnieuw').waitFor();
 const plekken=await p.locator('#rail [data-w]').evaluateAll(xs=>xs.map(x=>x.dataset.w));assert.ok(plekken.length>=29);
 for(const plek of plekken){
  await p.locator('#rail [data-w="'+plek+'"]').click();
  await p.waitForFunction(()=>{const e=document.querySelector('#main');return e.querySelector('.ckop')&&!/Ophalen…|Meten…|Lezen…/.test(e.textContent);});
  assert.doesNotMatch(await p.locator('#main').innerText(),/is not defined|is not a function|Cannot read properties/);
  for(const width of [390,1440]){await p.setViewportSize({width,height:900});await geenOverloop(p);}
 }
 // Het lezen via Edge roept uitsluitend de bestaande startbron aan.
 await p.locator('#rail [data-w="puls"]').click();const aanvragen=[];const volg=r=>{if(r.url().includes('/api/command/'))aanvragen.push(new URL(r.url()).pathname);};p.on('request',volg);
 await openActie(p,'Lees de werkplek opnieuw');await p.waitForFunction(()=>document.querySelector('#main .ckop')?.textContent.includes('Global Command'));
 await openActie(p,'Zoek in het kantoor');assert.equal(await p.locator('#q').evaluate(e=>e===document.activeElement),true);assert.ok(aanvragen.every(x=>x==='/api/command/start'));p.off('request',volg);
 await p.locator('#q').fill('Haarlem');await p.locator('#q').press('Enter');await p.waitForFunction(()=>document.querySelector('#zuit').textContent.includes('treffer'));assert.match(await p.locator('#zuit').innerText(),/treffer/);
 await weergaven(p,'commandkantoor');await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
 await p.reload();await p.locator('#rail [aria-current="page"][data-w="zoek"]').waitFor();
 await p.route('**/api/command/start',r=>r.fulfill({status:401,contentType:'application/json',body:JSON.stringify({error:'Sessie verlopen.'})}));await openActie(p,'Lees de werkplek opnieuw');await p.locator('#lGesprek').waitFor();assert.equal(await p.locator('#rail button').count(),0);assert.equal(await p.locator('#opnieuw').isVisible(),false);assert.equal(await p.locator('#zoekOpen').isVisible(),false);
 assert.deepEqual(errors,[]);await ctx.close();
 const g=await browser.newPage();await g.goto(srv.base+'/apps/command.html');await g.locator('.kg-in').waitFor();assert.equal(await g.locator('#rail button').count(),0);await g.close();
 }finally{await browser.close();await stop(srv.child);}
});
