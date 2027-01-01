/* Negen werkstanden: gedeelde vorm, eigen bevoegdheden en bronregistratie. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop}=require('./lib/ds-toets');
const pw=laadPlaywright();
test('Overheidswerk DS: vier rollen, vijf kantoorbladen, bronregistratie en late antwoorden',{skip:geenBrowser(pw),timeout:180000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-overheidswerk-ds-'));
 const srv=await startServer({env:{RTG_DATA_DIR:dir,SMTP_URL:'',RTG_AI_UIT:'1'}});let browser,vrij=()=>{};
 const post=async(p,b,t)=>{const r=await fetch(srv.base+p,{method:'POST',headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:JSON.stringify(b||{})});assert.equal(r.status,200,p);return r.json();};
 try{
 const roster=await post('/api/supplier/roster',{code:'RIJK'}),m=roster.staff.find(x=>x.role==='manager');
 const {token}=await post('/api/supplier/login',{code:'RIJK',staffId:m.id,pin:'1234'});
 const overview=await post('/api/overheid/pda/overzicht',{locatie:'rechtbank'},token);
 browser=await pw.chromium.launch(browserOpties(pw));const p=await browser.newPage({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'}),errors=[];
 letOpFouten(p,errors);await p.addInitScript(t=>{localStorage.setItem('rtg_werk_rijk',t);localStorage.setItem('rtg_cookieinfo_v1','1');localStorage.setItem('rtg_lang','nl');},token);
 let writes=0;p.on('request',r=>{if(/\/api\/overheid\/(pda\/(bezoeker\/in|bezoeker\/uit|incident|ronde|taak\/extra|taak\/klaar|klaarzet)|bd\/(naheffing\/[^/]+|herinnering|regeling|kwijt\/[^/]+)|uitgifte\/(start|teken|bundel))$/.test(r.url()))writes++;});
 const zoom=async()=>{await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');};
 await p.goto(srv.base+'/apps/overheidspda.html');await p.locator('[data-rol="receptie"]').waitFor();await weergaven(p,'overheidswerk-keuze');await zoom();
 for(const locatie of overview.locaties){await p.locator('[data-loc="'+locatie.id+'"]').click();await p.waitForFunction(label=>document.querySelector('#kop').textContent===label,locatie.label);assert.equal(await p.locator('[data-rol="bode"]').count(),locatie.id==='rechtbank'?1:0);await geenOverloop(p);}
 await p.locator('[data-loc="rechtbank"]').click();await p.locator('[data-rol="bode"]').waitFor();
 const role=async id=>{if(await p.locator('#terug').isVisible())await openActie(p,'Locatie en rol kiezen');await p.locator('[data-rol="'+id+'"]').waitFor();await openActie(p,overview.rollen.find(x=>x.id===id).label);};
 for(const [id,prep,field] of [['receptie','Bezoek voorbereiden','bNaam'],['security','Incident voorbereiden','iTekst'],['schoonmaak','Extra werk voorbereiden','tTekst'],['bode','Zittingsrol bekijken','zLijst']]){
  await role(id);await p.locator('#'+field).waitFor();await weergaven(p,'overheidswerk-'+id);await zoom();await openActie(p,prep);assert.equal(await p.locator('#'+field).evaluate(e=>e===document.activeElement),true);
 }
 assert.equal(writes,0);await role('receptie');await openActie(p,'Bezoek voorbereiden');await p.locator('#bNaam').fill('Testbezoek balie');await p.locator('#bVoor').fill('Afspraak griffie');
 const reply=p.waitForResponse(r=>r.url().endsWith('/api/overheid/pda/bezoeker/in'));await p.locator('#bIn').click();const saved=await (await reply).json();assert.ok(saved.bezoeker.badge);
 await p.locator('#bLijst').getByText(saved.bezoeker.badge,{exact:true}).waitFor();assert.equal(writes,1);
 assert.ok((await post('/api/overheid/pda/bezoekers',{locatie:'rechtbank'},token)).bezoekers.some(x=>x.badge===saved.bezoeker.badge));
 await p.reload();await p.locator('[data-rol="receptie"]').waitFor();await role('receptie');await p.locator('#bLijst').getByText(saved.bezoeker.badge,{exact:true}).waitFor();
 // A response for the old role must not change the newly opened role.
 let ontvangen;const onderweg=new Promise(r=>ontvangen=r),wacht=new Promise(r=>vrij=r);
 await p.route('**/api/overheid/pda/ai',async route=>{const response=await route.fetch();ontvangen();await wacht;await route.fulfill({response});},{times:1});
 await p.locator('#aiV').fill('Hoe ontvang ik een bezoeker?');await p.locator('#aiK').click();await onderweg;await role('security');await p.locator('#aiV').fill('Mijn nieuwe vraag');
 const laat=p.waitForResponse(r=>r.url().endsWith('/api/overheid/pda/ai'));vrij();await (await laat).finished();await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));assert.equal(await p.locator('#aiV').inputValue(),'Mijn nieuwe vraag');assert.match(await p.locator('#aiA').textContent(),/Vraag om hulp/);
 await p.route('**/api/overheid/pda/bezoekers',r=>r.fulfill({status:200,contentType:'application/json',body:'{}'}));await role('receptie');await p.waitForFunction(()=>document.querySelector('#bLijst').textContent.includes('niet worden gecontroleerd'));assert.doesNotMatch(await p.locator('#bLijst').textContent(),/Nog geen bezoekers/);await p.unroute('**/api/overheid/pda/bezoekers');

 // Logout also invalidates a response still in flight.
 let gezien;const bezig=new Promise(r=>gezien=r),wachter=new Promise(r=>vrij=r);
 await p.route('**/api/overheid/pda/ai',async route=>{const response=await route.fetch();gezien();await wachter;await route.fulfill({response});},{times:1});
 await p.locator('#aiV').fill('Wat is mijn werk?');await p.locator('#aiK').click();await bezig;await p.locator('#wissel').click();await p.locator('#login').waitFor();
 const naUit=p.waitForResponse(r=>r.url().endsWith('/api/overheid/pda/ai'));vrij();await (await naUit).finished();await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));assert.equal(await p.locator('#app').isVisible(),false);assert.equal(await p.locator('#aiA').textContent(),'Een ogenblik…');
 await p.goto(srv.base+'/apps/belastingkantoor.html');await p.locator('#tabs .tab').first().waitFor();
 for(const [id,label,prep,field] of [['sig','Signalen'],['aan','Aanslagen','Aanslagen selecteren','stand'],['btw','Btw-beeld'],['aansl','Aansluiting','Aansluiting voorbereiden','aanslPer'],['nh','Naheffingen','Naheffing voorbereiden','nhPer']]){
  const before=writes;await openActie(p,label);assert.equal(await p.locator('#tabs [data-t="'+id+'"]').evaluate(e=>{const r=e.getBoundingClientRect(),p=e.parentElement.getBoundingClientRect();return r.left>=p.left-1&&r.right<=p.right+1;}),true,'Actieve tab blijft zichtbaar');await weergaven(p,'belastingkantoor-'+id);await zoom();assert.equal(await p.locator('#tabs [data-t="'+id+'"]').getAttribute('aria-pressed'),'true');
  if(prep){await openActie(p,prep);assert.equal(await p.locator('#'+field).evaluate(e=>e===document.activeElement),true);}assert.equal(writes,before);
 }
 await p.getByText('Werkoverzicht',{exact:true}).click();await weergaven(p,'belastingkantoor-overzicht');
 await p.locator('#wissel').click();await p.locator('#login').waitFor();await weergaven(p,'belastingkantoor-toegang');assert.equal(await p.locator('[data-burgerrecht-doel="nhPer"]').isVisible(),false);
 const guest=await browser.newPage({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});letOpFouten(guest,errors);await guest.goto(srv.base+'/apps/overheidspda.html');await guest.locator('#login').waitFor();await weergaven(guest,'overheidswerk-toegang');assert.equal(await guest.locator('[data-rol]').count(),0);await guest.close();assert.deepEqual(errors,[]);
 }finally{vrij();if(browser)await browser.close();await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
