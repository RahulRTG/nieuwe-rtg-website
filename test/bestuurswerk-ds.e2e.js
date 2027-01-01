/* De bestuurswerkruimte behoudt bronrechten en mutaties; Edge bereidt alleen voor. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten,kantoorAlsPersoon}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop}=require('./lib/ds-toets');
const pw=laadPlaywright();
const zoom=async p=>{await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');};
test('Kostprijs DS: vier voorbereidingen, echte tariefopslag en actuele maand bij vertraagde antwoorden',{skip:geenBrowser(pw),timeout:180000},async()=>{
 const srv=await startServer();let browser,release;
 try{
 const token=await kantoorAlsPersoon(srv.base);browser=await pw.chromium.launch(browserOpties(pw));const p=await browser.newPage({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'}),errors=[];
 p.setDefaultTimeout(15000);letOpFouten(p,errors);await p.addInitScript(t=>{localStorage.setItem('rtg_office_token',t);localStorage.setItem('rtg_cookieinfo_v1','1');localStorage.setItem('rtg_lang','nl');},token);
 const writes=[];p.on('request',r=>{if(/\/api\/office\/.*\/(zet|sluit|heropen|verklaar|vrijgeven)$/.test(new URL(r.url()).pathname))writes.push(r.url());});
 await p.goto(srv.base+'/apps/kosten.html');await p.locator('#tSoort').waitFor();await weergaven(p,'kosten-overzicht');await zoom(p);
 for(const [label,id] of [['Tarief voorbereiden','tSoort'],['Nota voorbereiden','nSoort'],['Factuur voorbereiden','fLev'],['Relatie voorbereiden','rVan']]){
  await openActie(p,label);assert.equal(await p.locator('#'+id).evaluate(e=>e===document.activeElement),true);await geenOverloop(p);
 }
 assert.deepEqual(writes,[],'Voorbereiden legt niets vast');
 await p.locator('#tSoort').selectOption('ai-uitvoer');await p.locator('#tBedrag').fill('1500');await p.locator('#tBron').fill('DS browserproef: prijslijst');
 await p.locator('#tZet').click();await p.locator('td',{hasText:'DS browserproef: prijslijst'}).waitFor();
 const tariffs=await fetch(srv.base+'/api/office/kosten/tarieven',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:'{}'}).then(r=>r.json());
 assert.equal(tariffs.tarieven.find(x=>x.soort==='ai-uitvoer').perEenheid,1500);assert.equal(writes.length,1);
 let captured;const ready=new Promise(r=>captured=r),gate=new Promise(r=>release=r);
 await p.route('**/api/office/kosten/overzicht',async route=>{
  if(route.request().postDataJSON().periode!=='2026-10')return route.continue();
  const response=await route.fetch();captured();await gate;await route.fulfill({response});
 });
 await p.locator('#maand').fill('2026-10');await p.locator('#maand').dispatchEvent('change');await ready;
 assert.equal(await p.locator('#tZet').count(),0,'Geen oude formulieren tijdens maandwissel');
 await p.locator('#maand').fill('2026-11');await p.locator('#maand').dispatchEvent('change');await p.getByRole('heading',{name:'De maand 2026-11',exact:true}).waitFor();
 const late=p.waitForResponse(r=>r.url().endsWith('/api/office/kosten/voorstel')&&r.request().postDataJSON().periode==='2026-10');release();const response=await late;await response.finished();await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 await p.waitForFunction(()=>document.querySelector('#maand').value==='2026-11'&&document.querySelector('#main').textContent.includes('De maand 2026-11'));
 assert.equal(await p.getByRole('heading',{name:'De maand 2026-10',exact:true}).count(),0);
 const guest=await browser.newPage({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});letOpFouten(guest,errors);await guest.addInitScript(()=>{localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');});await guest.goto(srv.base+'/apps/kosten.html');await guest.getByRole('heading',{name:'Kantoor-inlog',exact:true}).waitFor();await weergaven(guest,'kosten-toegang');assert.equal(await guest.locator('[data-burgerrecht-doel]').count(),0);assert.deepEqual(errors,[]);
 }finally{if(release)release();if(browser)await browser.close();await stop(srv.child);}
});
test('Boardroom DS: drie werkstanden en Edge behouden de eigenaarspoort',{skip:geenBrowser(pw),timeout:180000},async()=>{
 const srv=await startServer();let browser;
 const post=async(path,data,token)=>{const r=await fetch(srv.base+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(data)});assert.equal(r.status,200,path);return r.json();};
 try{
 const token=(await post('/api/auth/login',{login:'roellie.i@gmail.com',password:'Imran',pasApp:'business'})).token;assert.ok(token);browser=await pw.chromium.launch(browserOpties(pw));const p=await browser.newPage({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'}),errors=[];
 p.setDefaultTimeout(15000);letOpFouten(p,errors);await p.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_cookieinfo_v1','1');localStorage.setItem('rtg_lang','nl');},token);
 const writes=[];p.on('request',r=>{if(/\/api\/.*\/(leg|zet|intrek|sleutel|uitnodiging|schakel|groep|herstel)$/.test(new URL(r.url()).pathname))writes.push(r.url());});
 await p.goto(srv.base+'/apps/boardroom.html');await p.locator('#boTabs').waitFor();await p.locator('.ds-eigenaarszetel').waitFor();await weergaven(p,'boardroom-bestuur');await zoom(p);
 await openActie(p,'Leden');await p.locator('#tabLeden').waitFor();await weergaven(p,'boardroom-leden');await zoom(p);await openActie(p,'Leden filteren');assert.equal(await p.locator('#lrPas').evaluate(e=>e===document.activeElement),true);
 await openActie(p,'Besluiten');await p.locator('#bgTekst').waitFor();await weergaven(p,'boardroom-besluiten');await zoom(p);await openActie(p,'Besluit voorbereiden');assert.equal(await p.locator('#bgTekst').evaluate(e=>e===document.activeElement),true);assert.equal(await p.locator('#bgTekst').inputValue(),'');assert.deepEqual(writes,[]);
 await p.locator('#bgTekst').fill('De prijs blijft in deze lokale browserproef gelijk.');await p.locator('#bgVerwacht select').first().selectOption('omzet.leden-ontvangen');await p.getByRole('button',{name:'Leg vast, op mijn naam',exact:true}).click();await p.locator('#bgLijst [data-besluit]',{hasText:'lokale browserproef'}).waitFor();
 const list=await post('/api/office/beslisgeheugen',{},token);assert.equal(list.besluiten.length,1);assert.ok(list.besluiten[0].wie);
 await openActie(p,'Boardroom');await p.locator('#tabBoardKnop').focus();await p.keyboard.press('ArrowRight');assert.equal(await p.locator('#tabLedenKnop').getAttribute('aria-selected'),'true');await p.keyboard.press('Home');assert.equal(await p.locator('#tabBoardKnop').getAttribute('aria-selected'),'true');assert.equal(await p.locator('[data-burgerrecht-doel="bgTekst"]').isVisible(),false);
 await p.evaluate(()=>RTGi18n.apply('en'));await openActie(p,'Members');await openActie(p,'Filter members');assert.equal(await p.locator('#lrPas').evaluate(e=>e===document.activeElement),true);assert.equal(await p.locator('#bzCode').getAttribute('aria-label'),'Member codename');await openActie(p,'Decisions');await openActie(p,'Prepare decision');assert.equal(await p.locator('#bgTekst').evaluate(e=>e===document.activeElement),true);
 await p.evaluate(()=>RTGi18n.apply('nl'));
 const guest=await browser.newPage({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});letOpFouten(guest,errors);await guest.addInitScript(()=>{localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');});await guest.goto(srv.base+'/apps/boardroom.html');await guest.getByText('Log in als lid om je boardroom te zien.',{exact:true}).waitFor();await weergaven(guest,'boardroom-toegang');assert.equal(await guest.locator('#boTabs').isVisible(),false);assert.equal(await guest.locator('#boKostprijs').isVisible(),false);assert.equal(await guest.locator('#bgTekst').count(),0);
 const member=await post('/api/auth/register',{name:'Boardroom lid',email:'boardroom-ds@example.test',phone:'0612345678',password:'geheim123',geboortedatum:'1990-01-01',tier:'rtg',pasApp:'rtg'});assert.ok(member.token);
 await guest.addInitScript(t=>localStorage.setItem('rtg_member_token',t),member.token);await guest.reload();await guest.locator('#bord .rtg-sw').first().waitFor();await weergaven(guest,'boardroom-lid');await zoom(guest);
 assert.equal(await guest.locator('#boTabs').isVisible(),false);assert.equal(await guest.locator('#boKostprijs').isVisible(),false);assert.equal(await guest.locator('#bgTekst').count(),0);assert.deepEqual(errors,[]);
 }finally{if(browser)await browser.close();await stop(srv.child);}
});
