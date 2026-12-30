/* Echte leerlingketens: schrijven, toetsen plannen en eigen school-apps.
   Serveropslag en teruglezing; geen positieve API-stubs of AI-resultaatclaims. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,keurLidGoed}=require('./helper');
const {registreerGratis}=require('../scripts/lib/gratisaccount');
const {post,context}=require('./lib/foundation-kind-browser');
const {land}=require('./lib/foundation-coach-browser');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const pw=laadPlaywright(),skip=geenBrowser(pw);
const schermen={overhoren:'/apps/foundation/overhoren.html',schrijven:'/apps/foundation/schrijven.html',toetsen:'/apps/foundation/toetsen.html',schoolbieb:'/apps/foundation/schoolbieb.html'};
let srv,tmp,browser,sessie;
test.before(async()=>{
 if(skip)return;
 tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-leren-ds-'));
 srv=await startServer({env:{RTG_DATA_DIR:tmp,RTG_DEMO:'1',RTG_KLOK:'2026-10-31T12:00:00Z',SMTP_URL:'',RTG_EXTERNE_AI_UIT:'1',RTG_AI_UIT:'1',LOCAL_AI_URL:''}});
 const a=await registreerGratis(srv.base);await keurLidGoed(srv.base,a.token,a.codenaam,'1985-05-05');
 await post(srv.base,'/api/rtf/eigen-gezin/maak',{gezinsnaam:'Leerproef',naam:'Ouder',bevoegdGezin:true,privacyAkkoord:true},a.token);
 const k=await post(srv.base,'/api/rtf/eigen-gezin/kind',{naam:'Leerling',geboortedatum:'2011-01-01'},a.token);
 sessie=await post(srv.base,'/api/rtf/eigen-gezin/sessie',{profielId:k.profiel.id},a.token);
 browser=await pw.chromium.launch(browserOpties(pw));
});
test.after(async()=>{if(browser)await browser.close();if(srv)await stop(srv.child);if(tmp)fs.rmSync(tmp,{recursive:true,force:true});});
async function bezoek(naam,werk){const ctx=await context(browser,sessie);try{const p=await ctx.newPage();await land(p,schermen[naam].split('/').at(-1).replace('.html',''),srv.base);await werk(p);}finally{await ctx.close();}}
async function antwoord(p,pad,werk){const [res]=await Promise.all([p.waitForResponse(r=>r.url().endsWith(pad)&&r.request().method()==='POST'),werk()]);assert.equal(res.status(),200);return res.json();}
test('Schrijven DS: controle, bewust bewaren en eigen tekst opnieuw openen', {skip,timeout:120000},async()=>bezoek('schrijven',async p=>{
 await p.waitForFunction(()=>document.querySelector('#opdracht').textContent!=='…');
 const tekst='Vandaag ging ik naar buiten. Ik zag een vogel in de boom. Daarna schreef ik mijn eigen verhaal over deze wandeling.';
 await p.locator('#tekst').fill(tekst);
 await antwoord(p,'/api/rtf/leren/schrijf-feedback',()=>openActie(p,'Controleer mijn tekst'));
 await p.locator('#fb').waitFor({state:'visible'});assert.match(await p.locator('#fb').textContent(),/AI-vrije schrijfkaart/);
 await antwoord(p,'/api/rtf/leren/schrijf-bewaar',()=>openActie(p,'Bewaar mijn tekst'));
 await p.waitForFunction(()=>document.querySelector('#fout').textContent==='Bewaard!');
 await land(p,'schrijven',srv.base);await p.locator('#schrijfsels button').first().waitFor();
 await p.locator('#schrijfsels button').first().focus();await p.keyboard.press('Enter');
 assert.equal(await p.locator('#tekst').inputValue(),tekst);await weergaven(p,'foundation-schrijven');
}));
test('Toetsplanner DS: via Edge plannen, afvinken, teruglezen en bewust verwijderen', {skip,timeout:120000},async()=>bezoek('toetsen',async p=>{
 await p.locator('#nVak').fill('Frans');await p.locator('#nWat').fill('Hoofdstuk drie');await p.locator('#nDatum').fill('2026-11-07');
 await antwoord(p,'/api/rtf/tiener/toets-maak',()=>openActie(p,'Plan mijn toets'));
 const stap=p.locator('#toetsen input[type=checkbox]').first();await stap.waitFor();
 await antwoord(p,'/api/rtf/tiener/toets-stap',()=>stap.check());
 await land(p,'toetsen',srv.base);await p.waitForFunction(()=>document.querySelector('#toetsen input:checked'));
 assert.equal(await p.locator('progress').getAttribute('value'),'1');await weergaven(p,'foundation-toetsen');
 p.once('dialog',d=>d.dismiss());await p.locator('[data-weg]').click();assert.equal(await p.locator('.toets').count(),1);
 p.once('dialog',d=>d.accept());await antwoord(p,'/api/rtf/tiener/toets-weg',()=>p.locator('[data-weg]').click());
 await p.waitForFunction(()=>!document.querySelector('.toets'));const gelezen=p.waitForResponse(r=>r.url().endsWith('/api/rtf/tiener/toetsen'));
 await land(p,'toetsen',srv.base);assert.deepEqual((await (await gelezen).json()).toetsen,[]);assert.equal(await p.locator('.toets').count(),0);
}));
test('School-Bibliotheek DS: specifieke les via Edge bewaren, teruglezen en niet meer bewaren', {skip,timeout:120000},async()=>bezoek('schoolbieb',async p=>{
 await p.locator('#sbGrid .sin').first().waitFor();const naam=await p.locator('#sbGrid .app b').first().textContent();
 await antwoord(p,'/api/rtf/school/installeer',()=>openActie(p,'Bewaar les: '+naam));
 await p.locator('#sbGrid .sweg').first().waitFor();await land(p,'schoolbieb',srv.base);
 await openActie(p,'Mijn bewaarde lessen');await p.locator('#sbGrid .sweg').first().waitFor();
 assert.equal(await p.locator('#sbGrid .app b').first().textContent(),naam);await weergaven(p,'foundation-schoolbieb');
 await antwoord(p,'/api/rtf/school/weg',()=>openActie(p,'Niet meer bewaren: '+naam));
 await p.waitForFunction(()=>!document.querySelector('#sbGrid .app'));
}));

test('Overhoren DS: eigen lijst via Edge bewaren, oefenen en heropenen', {skip,timeout:120000},async()=>bezoek('overhoren',async p=>{
 await p.locator('#mNaam').fill('Mijn woorden');await p.locator('#mParen').fill('kat = cat\nhond = dog');
 await antwoord(p,'/api/rtf/leren/lijst-maak',()=>openActie(p,'Mijn lijst maken'));
 await p.locator('[data-oefen]').first().waitFor({state:'attached'});await land(p,'overhoren',srv.base);
 await p.locator('.rtgdeel-balk').getByRole('button',{name:'Jouw lijsten',exact:true}).click();
 await p.locator('[data-oefen]').first().waitFor({state:'attached'});await openActie(p,'Overhoor Mijn woorden');
 await p.locator('#vOverhoor').waitFor({state:'visible'});
 for(let i=0;i<2;i++){
  await p.waitForFunction(n=>document.querySelector('#oTeller').textContent.startsWith(n+' van'),i+1);
  const vraag=await p.locator('#oVraag').textContent();await p.locator('#oAntwoord').fill(vraag==='kat'?'cat':'dog');
  await openActie(p,'Antwoord controleren');
 }
 await p.locator('#oKlaar').waitFor({state:'visible'});assert.match(await p.locator('#oScore').textContent(),/2 van 2 goed/);
 await weergaven(p,'foundation-overhoren');await openActie(p,'Terug naar mijn lijsten');
 await p.locator('#vLijsten').waitFor({state:'visible'});assert.equal(await p.locator('#lijsten [data-oefen]').count(),1);
}));
