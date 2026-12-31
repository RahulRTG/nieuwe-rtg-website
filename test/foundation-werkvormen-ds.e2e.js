/* Echte werkvormen: lokaal presenteren, duurzame projecten en live klasdeelname. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,keurLidGoed}=require('./helper');
const {registreerGratis}=require('../scripts/lib/gratisaccount');
const {post,context}=require('./lib/foundation-kind-browser');
const {paneel}=require('./lib/foundation-kind-browser');
const {land}=require('./lib/foundation-coach-browser');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const pw=laadPlaywright(),skip=geenBrowser(pw);
const schermen={presenteren:'/apps/foundation/presenteren.html',projecten:'/apps/foundation/projecten.html'};
let srv,tmp,browser,sessie;
test.before(async()=>{
 if(skip)return;
 tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-werkvormen-ds-'));
 srv=await startServer({env:{RTG_DATA_DIR:tmp,RTG_DEMO:'1',RTG_KLOK:'2026-10-31T12:00:00Z',SMTP_URL:'',RTG_EXTERNE_AI_UIT:'1',RTG_AI_UIT:'1',LOCAL_AI_URL:''}});
 const a=await registreerGratis(srv.base);await keurLidGoed(srv.base,a.token,a.codenaam,'1985-05-05');
 await post(srv.base,'/api/rtf/eigen-gezin/maak',{gezinsnaam:'Leerproef',naam:'Ouder',bevoegdGezin:true,privacyAkkoord:true},a.token);
 const k=await post(srv.base,'/api/rtf/eigen-gezin/kind',{naam:'Leerling',geboortedatum:'2011-01-01'},a.token);
 sessie=await post(srv.base,'/api/rtf/eigen-gezin/sessie',{profielId:k.profiel.id},a.token);
 browser=await pw.chromium.launch(browserOpties(pw));
});
test.after(async()=>{if(browser)await browser.close();if(srv)await stop(srv.child);if(tmp)fs.rmSync(tmp,{recursive:true,force:true});});
async function bezoek(naam,werk){const ctx=await context(browser,sessie);try{const p=await ctx.newPage();await land(p,schermen[naam].split('/').at(-1).replace('.html',''),srv.base);await werk(p);}finally{await ctx.close();}}
async function antwoord(p,pad,werk){const r=p.waitForResponse(r=>r.url().endsWith(pad)&&r.request().method()==='POST');await werk();const res=await r;assert.equal(res.status(),200);return res.json();}
test('Presenteren DS: eigen opbouw, contextuele oefenklok en lokaal spiekbriefje',{skip,timeout:90000},async()=>bezoek('presenteren',async p=>{
 await p.locator('#onderwerp').fill('Onze buurt');await p.locator('#minuten').fill('3');
 await paneel(p,'#delen','Je opbouw');await p.getByRole('textbox',{name:'Opening',exact:true}).fill('Een tuin voor iedereen');
 await paneel(p,'#startknop','Hardop oefenen');await openActie(p,'Start');
 await p.waitForFunction(()=>document.querySelector('#klok').textContent!=='00:00');
 await openActie(p,'Pauze');assert.equal(await p.locator('#startknop').textContent(),'Verder');
 await openActie(p,'Oefenklok op nul');assert.equal(await p.locator('#klok').textContent(),'00:00');
 await paneel(p,'#maakknop','Je spiekbriefje');await openActie(p,'Spiekbriefje maken');
 assert.match(await p.locator('#uitvoer').textContent(),/ONZE BUURT\n3 minuten/);
 assert.match(await p.locator('#uitvoer').textContent(),/Een tuin voor iedereen/);
 await weergaven(p,'foundation-presenteren');await land(p,'presenteren',srv.base);
 assert.equal(await p.locator('#onderwerp').inputValue(),'Onze buurt','opbouw wordt voor het eigen profiel hersteld');
 assert.match(await p.locator('.intro').innerText(),/op dit toestel bewaard/);
}));
test('Projecten DS: maken, taak oppakken en loslaten, afronden en teruglezen',{skip,timeout:90000},async()=>bezoek('projecten',async p=>{
 await p.locator('#nTitel').fill('Onze buurttuin');
 await antwoord(p,'/api/rtf/leren/project-maak',()=>openActie(p,'Project starten'));
 await p.locator('#vProject').waitFor({state:'visible'});await p.locator('#tNieuw').fill('Een plek kiezen');
 await antwoord(p,'/api/rtf/leren/taak-maak',()=>openActie(p,'Taak toevoegen'));
 const claim=p.locator('#pTaken [data-claim]').first();await claim.waitFor();
 await antwoord(p,'/api/rtf/leren/taak-zet',()=>p.getByRole('button',{name:'Oppakken: Een plek kiezen',exact:true}).click());
 await p.getByRole('button',{name:'Loslaten: Een plek kiezen',exact:true}).waitFor();
 await antwoord(p,'/api/rtf/leren/taak-zet',()=>p.getByRole('button',{name:'Loslaten: Een plek kiezen',exact:true}).click());
 await p.getByRole('button',{name:'Oppakken: Een plek kiezen',exact:true}).waitFor();
 await antwoord(p,'/api/rtf/leren/taak-zet',()=>p.getByRole('checkbox',{name:'Afgerond: Een plek kiezen',exact:true}).check());
 await paneel(p,'#pTaken','Taken');await p.locator('#pTaken .taak.af').waitFor();
 await paneel(p,'#nNotitie','Notities en vondsten');await p.locator('#nNotitie').fill('Eerst toestemming van de eigenaar vragen.');
 await antwoord(p,'/api/rtf/leren/notitie',()=>openActie(p,'Notitie toevoegen'));
 await weergaven(p,'foundation-projecten');await land(p,'projecten',srv.base);
 const project=p.locator('#projecten [data-open]').filter({hasText:'Onze buurttuin'});
 await paneel(p,'#projecten','Jullie projecten');await project.focus();await p.keyboard.press('Enter');
 await paneel(p,'#pTaken','Taken');await p.locator('#pTaken .taak.af').waitFor();
 assert.equal(await p.getByRole('checkbox',{name:'Afgerond: Een plek kiezen',exact:true}).isChecked(),true);
 await paneel(p,'#pNotities','Notities en vondsten');assert.match(await p.locator('#pNotities').textContent(),/Eerst toestemming/);
}));
test('Klas DS: echte deelname, antwoord en afsluiting zonder ranglijst',{skip,timeout:90000},async()=>{
 const les=await post(srv.base,'/api/les/maak',{onderwerp:'veilig internet',niveau:'kind'});
 const ctx=await context(browser,sessie);try{
  const p=await ctx.newPage();await p.goto(srv.base+'/apps/foundation/klas.html');
  await p.locator('#cCode').fill(les.code);await p.locator('#cNaam').fill('Leerling');
  const mee=await antwoord(p,'/api/les/mee',()=>openActie(p,'Deelnemen aan deze les'));
  await p.locator('#vLes').waitFor({state:'visible'});assert.equal(mee.les.fase,'lobby');
  await post(srv.base,'/api/les/volgende',{code:les.code,leraarToken:les.leraarToken});
  await p.locator('#kOpties [data-k]').first().waitFor();
  const r=await antwoord(p,'/api/les/antwoord',()=>p.locator('#kOpties [data-k]').first().click());
  assert.equal(typeof r.goed,'boolean');await p.waitForFunction(()=>!document.querySelector('#kOpties button'));
  await post(srv.base,'/api/les/sluit',{code:les.code,leraarToken:les.leraarToken});
  await p.getByRole('heading',{name:'De les is klaar!'}).waitFor();
  assert.match(await p.locator('#kInhoud').textContent(),/leren is geen wedstrijd/);
  await weergaven(p,'foundation-klas');
 }finally{await ctx.close();}
});
