/* Negen echte festivalwerkbladen; voorbereiding verandert geen domeintoestand. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop,beeld}=require('./lib/ds-toets');
const pw=laadPlaywright();
test('Festival DS: negen werkbladen, drie modi, Edge voorbereiding en bronbevestiging',{skip:geenBrowser(pw),timeout:180000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-festival-ds-'));
 const srv=await startServer({env:{RTG_DATA_DIR:dir,SMTP_URL:'',RTG_AI_UIT:'1'}});let browser;
 const post=async(p,b,t)=>{const r=await fetch(srv.base+p,{method:'POST',headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:JSON.stringify(b)});assert.equal(r.status,200,p);return r.json();};
 try{
 const roster=await post('/api/supplier/roster',{code:'ESVEDRA'}),m=roster.staff.find(x=>x.role==='manager');
 const {token}=await post('/api/supplier/login',{code:'ESVEDRA',staffId:m.id,pin:'1234'});
 const f=(await post('/api/festival/nieuw',{naam:'Duinlicht'},token)).festival;
 const e=(await post('/api/festival/editie',{festival:f.id,jaar:2026},token)).editie;
 const base={festival:f.id,editie:e.id};
 await post('/api/festival/dag',{...base,datum:new Date().toISOString().slice(0,10),open:'00:00',sluit:'23:59'},token);
 const terrein=(await post('/api/festival/plek',{...base,naam:'Duinterrein',soort:'terrein',capaciteit:800},token)).plek;
 await post('/api/festival/plek',{...base,naam:'Noordpoort',soort:'ingang',ouder:terrein.id},token);
 browser=await pw.chromium.launch(browserOpties(pw));const p=await browser.newPage({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'}),errors=[];
 letOpFouten(p,errors);await p.addInitScript(t=>{localStorage.setItem('rtg_sup_token',t);localStorage.setItem('rtg_cookieinfo_v1','1');localStorage.setItem('rtg_lang','nl');},token);
 await p.goto(srv.base+'/apps/festival.html');await p.waitForFunction(()=>document.querySelector('#dienstKop').textContent.includes('niet ingeroosterd'));
 await weergaven(p,'festival-dienst');
 for(const [blad,actie] of [['poort','Toegang controleren'],['beeld','Festivalbeeld bekijken'],['terrein','Terrein bekijken'],['podium','Podium bekijken'],['vooruit','Vooruitkijken'],['gereed','Gereedheid bekijken'],['kassa','Kassa openen'],['inrichten','Inrichting bekijken']]){
  await openActie(p,actie);await p.locator('#blad'+blad[0].toUpperCase()+blad.slice(1)).waitFor();
  assert.equal(await p.locator('.rv-bank [data-blad="'+blad+'"]').getAttribute('aria-pressed'),'true');
  await weergaven(p,'festival-'+blad);await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
 }
 let writes=0;p.on('request',r=>{if(/\/api\/festival\/(plek|scan|reserveer|verkoop|norm)$/.test(r.url()))writes++;});
 for(const [actie,prep,id] of [['Toegang controleren','Pascontrole voorbereiden','code'],['Kassa openen','Verkoop voorbereiden','kassaKoper'],['Vooruitkijken','Norm voorbereiden','vuPlek'],['Inrichting bekijken','Plek voorbereiden','plekNaam']]){
  await openActie(p,actie);await openActie(p,prep);assert.equal(await p.locator('#'+id).evaluate(e=>e===document.activeElement),true);
 }
 assert.equal(writes,0);await p.locator('#plekNaam').fill('Waterpunt duin');await p.locator('#plekSoort').selectOption('waterpunt');await p.locator('#plekOuder').selectOption(terrein.id);
 const antwoord=p.waitForResponse(r=>r.url().endsWith('/api/festival/plek'));await p.locator('#plekZet').click();assert.equal((await antwoord).status(),200);
 await p.locator('#plekLijst').getByText('Waterpunt duin · waterpunt',{exact:true}).waitFor();assert.equal(writes,1);
 await p.reload();await p.waitForFunction(()=>RTGFestival.staat.plekken.some(x=>x.naam==='Waterpunt duin'));await openActie(p,'Terrein bekijken');assert.match(await p.locator('#terreinLijst').textContent(),/Waterpunt duin/);
 await p.route('**/api/festival/dienst/mijn',r=>r.fulfill({status:200,contentType:'application/json',body:'{}'}));await openActie(p,'Mijn dienst');await p.waitForFunction(()=>document.querySelector('#dienstKop').textContent.includes('niet worden gecontroleerd'));assert.doesNotMatch(await p.locator('#dienstKop').textContent(),/niet ingeroosterd/);await p.unroute('**/api/festival/dienst/mijn');
 await p.route('**/api/festival/mijn',r=>r.fulfill({status:503,contentType:'application/json',body:'{}'}));await p.reload();await p.waitForFunction(()=>document.querySelector('#fpWie').textContent.includes('niet beschikbaar'));assert.doesNotMatch(await p.locator('#fpWie').textContent(),/Nog geen festival/);await beeld(p,'festival-onbekend');
 assert.deepEqual(errors.filter(x=>!/Failed to load resource.*503/.test(x)),[]);
 const guest=await browser.newPage({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});await guest.goto(srv.base+'/apps/festival.html');await guest.getByRole('heading',{name:'Open uw zaaksessie.'}).waitFor();await weergaven(guest,'festival-toegang');await openActie(guest,'Inrichting bekijken');assert.equal(await guest.locator('[data-festival-doel="plekNaam"]').isVisible(),false);await guest.close();
 }finally{if(browser)await browser.close();await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
