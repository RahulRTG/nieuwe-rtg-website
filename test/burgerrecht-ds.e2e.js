/* Acht eigen werkbladen; Edge bereidt voor, een gebruiker dient bewust in. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten,maakBetaaldRtgTestaccount}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop}=require('./lib/ds-toets');
const pw=laadPlaywright();
test('Burgerrecht DS: acht werkbladen, veilige voorbereiding en bevestigde melding',{skip:geenBrowser(pw),timeout:180000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-burgerrecht-ds-'));
 const srv=await startServer({env:{RTG_DATA_DIR:dir,SMTP_URL:'',RTG_AI_UIT:'1'}});let browser;
 const post=async(p,b,t)=>{const r=await fetch(srv.base+p,{method:'POST',headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:JSON.stringify(b||{})});assert.equal(r.status,200,p);return r.json();};
 try{
 const email='burgerrecht@example.test';const lid=await post('/api/auth/register',{name:'Inwoner',email,phone:'0612345678',password:'geheim123',geboortedatum:'1990-01-01',tier:'rtg',pasApp:'rtg'});maakBetaaldRtgTestaccount(dir,email);
 const roster=await post('/api/supplier/roster',{code:'RIJK'}),m=roster.staff.find(x=>x.role==='manager');
 const {token}=await post('/api/supplier/login',{code:'RIJK',staffId:m.id,pin:'1234'});
 browser=await pw.chromium.launch(browserOpties(pw));const p=await browser.newPage({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'}),errors=[];
 letOpFouten(p,errors);await p.addInitScript(t=>{localStorage.setItem('rtg_member_token',t.lid);localStorage.setItem('rtg_werk_rijk',t.werk);localStorage.setItem('rtg_cookieinfo_v1','1');localStorage.setItem('rtg_lang','nl');},{lid:lid.token,werk:token});
 let writes=0;p.on('request',r=>{if(/\/api\/(gemeente\/(meld|afspraak|verhuizing|vergunning|grofvuil)|overheid\/rb\/(zaak|zitting|uitspraak))$/.test(r.url()))writes++;});
 await p.goto(srv.base+'/apps/gemeente.html');await p.locator('#tabs .tab').first().waitFor();
 for(const [tab,actie,prep,id] of [['melden','Melden','Melding voorbereiden','meldTekst'],['burger','Burgerzaken','Afspraak voorbereiden','bzDatum'],['verg','Vergunningen','Vergunning voorbereiden','vgOms'],['info','Afval & meer','Afvalkalender bekijken','afPost']]){
  await openActie(p,actie);await weergaven(p,'gemeente-'+tab);await openActie(p,prep);assert.equal(await p.locator('#'+id).evaluate(e=>e===document.activeElement),true);
  assert.equal(await p.locator('#tabs [data-t="'+tab+'"]').getAttribute('aria-pressed'),'true');
  await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
 }
 assert.equal(writes,0);await openActie(p,'Melden');await openActie(p,'Melding voorbereiden');await p.locator('#meldTekst').fill('Lantaarn bij het gemeenteplein is defect');await p.locator('#meldLoc').fill('Gemeenteplein');
 const reply=p.waitForResponse(r=>r.url().endsWith('/api/gemeente/meld'));await p.locator('#meldGo').click();const saved=await (await reply).json();assert.ok(saved.melding.ref);
 await p.locator('#meldMijn').getByText('Lantaarn bij het gemeenteplein is defect · Gemeenteplein',{exact:true}).waitFor();assert.equal(writes,1);
 assert.ok((await post('/api/gemeente/meldingen/mijn',{},lid.token)).meldingen.some(x=>x.ref===saved.melding.ref));
 await p.reload();await p.locator('#meldMijn').getByText('Lantaarn bij het gemeenteplein is defect · Gemeenteplein',{exact:true}).waitFor();
 await p.route('**/api/gemeente/meld',r=>r.fulfill({status:200,contentType:'application/json',body:'{}'}));await p.locator('#meldTekst').fill('Deze ontvangst is onzeker');await p.locator('#meldGo').click();await p.waitForFunction(()=>document.querySelector('#melding').textContent.includes('nog niet bevestigd'));assert.equal(await p.locator('#meldTekst').inputValue(),'Deze ontvangst is onzeker');await p.unroute('**/api/gemeente/meld');
 await p.route('**/api/gemeente/meldingen/mijn',r=>r.fulfill({status:200,contentType:'application/json',body:'{}'}));await openActie(p,'Melden');await p.waitForFunction(()=>document.querySelector('#meldMijn').textContent.includes('niet worden gecontroleerd'));assert.doesNotMatch(await p.locator('#meldMijn').textContent(),/Nog geen meldingen/);
 await p.goto(srv.base+'/apps/rechtbank.html');await p.locator('#tabs .tab').first().waitFor();
 await p.getByText('Werkoverzicht',{exact:true}).click();await weergaven(p,'rechtbank-overzicht');await p.getByText('Werkoverzicht',{exact:true}).click();await p.getByText('Griffie-hulp',{exact:true}).click();await weergaven(p,'rechtbank-hulp');await p.getByText('Griffie-hulp',{exact:true}).click();
 for(const [tab,actie] of [['rol','Zittingsrol'],['zaken','Zaken'],['beroep','Beroepen'],['sig','Signalen']]){
  await openActie(p,actie);await weergaven(p,'rechtbank-'+tab);
  await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
 }
 const before=writes;await openActie(p,'Zittingsrol');await openActie(p,'Rolcontrole voorbereiden');assert.equal(await p.locator('#rolDatum').evaluate(e=>e===document.activeElement),true);
 await openActie(p,'Zaken');await openActie(p,'Zaak voorbereiden');assert.equal(await p.locator('#zTitel').evaluate(e=>e===document.activeElement),true);assert.equal(writes,before);
 await p.locator('#wissel').click();await p.locator('#login').waitFor();await weergaven(p,'rechtbank-toegang');assert.equal(await p.locator('[data-burgerrecht-doel="zTitel"]').isVisible(),false);
 assert.deepEqual(errors,[]);
 const guest=await browser.newPage({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});await guest.goto(srv.base+'/apps/gemeente.html');await guest.getByRole('heading',{name:'Log eerst in',exact:true}).waitFor();await weergaven(guest,'gemeente-toegang');assert.equal(await guest.locator('#rahulFab').isVisible(),false);await guest.close();
 }finally{if(browser)await browser.close();await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
