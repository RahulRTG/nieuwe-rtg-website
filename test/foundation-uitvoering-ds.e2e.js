/* Echte Foundation-domeinserver; Edge opent en bereidt voor, de eigenaar voert uit. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,kantoorAlsPersoon,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {post}=require('./lib/foundation-kind-browser');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {alleenDs,geenOverloop,beeld}=require('./lib/ds-toets');
const pw=laadPlaywright(),skip=geenBrowser(pw);let srv,browser,tmp,token,stad;
const routes={os:'/apps/foundation/os.html','os-bestuur':'/apps/foundation/os-bestuur.html'};
const api=(p,b={})=>post(srv.base,'/api/rtfos/'+p,b,token);
test.before(async()=>{
 if(skip)return;tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-uitvoering-ds-'));
 srv=await startServer({env:{SMTP_URL:'',RTG_DATA_DIR:tmp,OFFICE_CODE:'UITVOERING-DS'}});
 token=await kantoorAlsPersoon(srv.base);stad=(await api('stad/maak',{naam:'Duinwijk'})).stad.id;
 await api('stad/status',{id:stad,status:'actief'});
 for(const vlag of ['youth_programs','individual_cases','municipal_reporting','donations'])await api('stad/module',{id:stad,vlag,aan:true});
 browser=await pw.chromium.launch(browserOpties(pw));
});
test.after(async()=>{if(browser)await browser.close();if(srv)await stop(srv.child);if(tmp)fs.rmSync(tmp,{recursive:true,force:true});});
async function bezoek(naam,werk,sessie=true){
 const c=await browser.newContext({viewport:{width:390,height:900},locale:'nl-NL',reducedMotion:'reduce',serviceWorkers:'block'});
 await c.addInitScript(t=>{localStorage.setItem('rtg_cookieinfo_v1','1');localStorage.setItem('rtg_lang','nl');if(t)localStorage.setItem('rtg_office_token',t);},sessie?token:'');
 try{const p=await c.newPage(),fouten=[];letOpFouten(p,fouten);await p.goto(srv.base+routes[naam]);await p.locator('.ds-edge__balk').waitFor({state:'attached'});await alleenDs(p);await werk(p);assert.deepEqual(fouten,[]);}finally{await c.close();}
}
async function maten(p,naam){await weergaven(p,'foundation-uitvoering-'+naam);await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='32px');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');}
async function tab(p,k,container){
 const oud=await p.locator(container).innerHTML();await p.locator('[data-tab="'+k+'"]').click();
 await p.waitForFunction(({container,oud})=>document.querySelector(container).innerHTML!==oud,{container,oud});
 assert.equal(await p.locator('[data-tab="'+k+'"]').getAttribute('aria-current'),'page');
 assert.equal(await p.locator(container+' .melder.fout').count(),0);
}
async function openStad(p){await p.locator('[data-stad="'+stad+'"]').focus();await p.keyboard.press('Enter');await p.locator('#tabIn .stat').first().waitFor();}
async function antwoord(p,pad,klik){const wacht=p.waitForResponse(r=>r.url().endsWith('/api/rtfos/'+pad));await klik();const r=await wacht;assert.equal(r.status(),200);return r.json();}

test('Foundation uitvoering DS: vijftien stadsdelen, toetsenbord, drie modi, RTL en grote tekst',{skip,timeout:180000},()=>bezoek('os',async p=>{
 await p.locator('[data-stad]').waitFor();await maten(p,'steden');await openStad(p);
 for(const k of ['overzicht','projecten','partners','vrijwilligers','geld','casussen','meldingen','gemeente','ondernemers','subsidies','voorraad','activiteiten','berichten','netwerk','bestuur']){
  if(k!=='overzicht')await tab(p,k,'#tabIn');await maten(p,k);
  await p.locator('#tabIn').scrollIntoViewIfNeeded();await beeld(p,'foundation-uitvoering-'+k+'-inhoud-390');
 }
 await openActie(p,'Alle stadsafdelingen');assert.equal(await p.locator('#stadPaneel').isVisible(),false);assert.equal(await p.locator('[data-stad="'+stad+'"]').evaluate(e=>e===document.activeElement),true);
}));
test('Foundation uitvoering DS: Edge bereidt alleen voor; expliciet project blijft na heropenen bestaan',{skip,timeout:90000},()=>bezoek('os',async p=>{
 await openStad(p);await openActie(p,'Projecten bekijken');await p.locator('#pMaak').waitFor();let mutaties=0;p.on('request',r=>{if(r.url().endsWith('/project/maak'))mutaties++;});
 await openActie(p,'Project voorbereiden');assert.equal(await p.locator('#pNaam').evaluate(e=>e===document.activeElement),true);assert.equal(mutaties,0);
 await p.locator('#pNaam').fill('Leesruimte aan zee');await p.locator('#pBudget').fill('500');await p.locator('#pDoelgroep').fill('Buurtbewoners');
 await antwoord(p,'project/maak',()=>p.locator('#pMaak').click());await p.waitForFunction(()=>document.querySelector('#tabIn').textContent.includes('Leesruimte aan zee'));assert.equal(mutaties,1);
 assert.ok((await api('projecten',{stad})).projecten.some(x=>x.naam==='Leesruimte aan zee'));
 await p.reload();await openStad(p);await openActie(p,'Projecten bekijken');await p.waitForFunction(()=>document.querySelector('#tabIn').textContent.includes('Leesruimte aan zee'));await beeld(p,'foundation-uitvoering-project-opgeslagen');
}));
test('Foundation governance DS: zes onderdelen, juiste Edge en zichtbare beleidsversie',{skip,timeout:120000},()=>bezoek('os-bestuur',async p=>{
 await p.locator('#vgMaak').waitFor();let wijzigingen=0;p.on('request',r=>{if(/\/(vergadering|beleid)\/maak$/.test(r.url()))wijzigingen++;});
 await openActie(p,'Vergadering voorbereiden');assert.equal(await p.locator('#vgSoort').evaluate(e=>e===document.activeElement),true);assert.equal(wijzigingen,0);await maten(p,'vergaderingen');
 for(const k of ['beleid','jaarverslag','risicos','herkomst','meldcode']){await tab(p,k,'#uit');await maten(p,k);}
 await openActie(p,'Beleid bekijken');await p.locator('#blMaak').waitFor();await openActie(p,'Beleidsregel voorbereiden');assert.equal(await p.locator('#blTitel').evaluate(e=>e===document.activeElement),true);assert.equal(wijzigingen,0);
 await p.locator('#blTitel').fill('Zorgvuldige testregistratie');await p.locator('#blTekst').fill('Deze fictieve beleidsregel wordt uitsluitend in deze testdatabase vastgelegd.');
 await antwoord(p,'beleid/maak',()=>p.locator('#blMaak').click());await p.locator('[data-herz]').first().waitFor();assert.equal(wijzigingen,1);
 await p.reload();await p.locator('#vgMaak').waitFor();await openActie(p,'Beleid bekijken');await p.locator('[data-herz]').first().waitFor();assert.match(await p.locator('#uit').textContent(),/Zorgvuldige testregistratie/);await beeld(p,'foundation-uitvoering-beleid-opgeslagen');
}));
test('Foundation governance DS: ontbrekende sessie biedt geen besluitacties',{skip,timeout:60000},()=>bezoek('os-bestuur',async p=>{
 await p.waitForFunction(()=>document.querySelector('#uit').textContent.includes('Niet ingelogd'));assert.equal(await p.locator('#vgMaak,#blMaak,[data-ds-actie]').count(),0);await maten(p,'geen-sessie');
},false));
test('Foundation governance DS: onbereikbare registratie toont fout, geen succes',{skip,timeout:60000},()=>bezoek('os-bestuur',async p=>{
 await p.locator('#vgMaak').waitFor();await p.route('**/api/rtfos/beleid',r=>r.fulfill({status:503,json:{error:'Registratie tijdelijk onbereikbaar'}}));
 await openActie(p,'Beleid bekijken');await p.locator('.melder.fout').waitFor();assert.match(await p.locator('.melder.fout').textContent(),/onbereikbaar/);assert.equal(await p.locator('#blMaak,#vgMaak').count(),0);await maten(p,'registratie-onbereikbaar');
}));
