/* Gezinsritme, verjaardagen en een Foundation-reis: echte domeinketens en DS. */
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
const schermen={ochtend:'/apps/foundation/ochtend.html',verjaardagen:'/apps/foundation/verjaardagen.html'};
let srv,tmp,browser,sessie,ouder;
test.before(async()=>{
 if(skip)return;
 tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-gezinsschermen-ds-'));
 srv=await startServer({env:{RTG_DATA_DIR:tmp,RTG_DEMO:'1',RTG_KLOK:'2026-10-31T12:00:00Z',SMTP_URL:'',RTG_EXTERNE_AI_UIT:'1',RTG_AI_UIT:'1',LOCAL_AI_URL:''}});
 const a=await registreerGratis(srv.base);await keurLidGoed(srv.base,a.token,a.codenaam,'1985-05-05');
 await post(srv.base,'/api/rtf/eigen-gezin/maak',{gezinsnaam:'Leerproef',naam:'Ouder',bevoegdGezin:true,privacyAkkoord:true},a.token);
 ouder=await post(srv.base,'/api/rtf/eigen-gezin/sessie',{},a.token);
 const k=await post(srv.base,'/api/rtf/eigen-gezin/kind',{naam:'Leerling',geboortedatum:'2011-01-01'},a.token);
 sessie=await post(srv.base,'/api/rtf/eigen-gezin/sessie',{profielId:k.profiel.id},a.token);
 browser=await pw.chromium.launch(browserOpties(pw));
});
test.after(async()=>{if(browser)await browser.close();if(srv)await stop(srv.child);if(tmp)fs.rmSync(tmp,{recursive:true,force:true});});
async function bezoek(naam,werk){const ctx=await context(browser,sessie);try{const p=await ctx.newPage();await land(p,schermen[naam].split('/').at(-1).replace('.html',''),srv.base);await werk(p);}finally{await ctx.close();}}
async function antwoord(p,pad,werk){const r=p.waitForResponse(r=>r.url().endsWith(pad)&&r.request().method()==='POST');await werk();const res=await r;assert.equal(res.status(),200);return res.json();}

test('Ochtend DS: stap via Edge, afvinken, teruglezen en oudergrens',{skip,timeout:90000},async()=>bezoek('ochtend',async p=>{
 await p.locator('#sWat').fill('Mijn tas rustig inpakken');
 await antwoord(p,'/api/foundation/gezin/ochtend/stap',()=>openActie(p,'Ochtendstap toevoegen'));
 await p.getByRole('checkbox',{name:'Afgerond: Mijn tas rustig inpakken',exact:true}).waitFor();
 await antwoord(p,'/api/foundation/gezin/ochtend/vink',()=>p.getByRole('checkbox',{name:'Afgerond: Mijn tas rustig inpakken',exact:true}).check());
 await p.locator('.stap.af').waitFor();await weergaven(p,'foundation-ochtend');
 await land(p,'ochtend',srv.base);
 assert.equal(await p.getByRole('checkbox',{name:'Afgerond: Mijn tas rustig inpakken',exact:true}).isChecked(),true);
 assert.equal(await p.locator('#kinderenBlok').isVisible(),false);
 await antwoord(p,'/api/foundation/gezin/ochtend/stap/verwijder',()=>p.getByRole('button',{name:'Verwijder: Mijn tas rustig inpakken',exact:true}).click());
 await p.waitForFunction(()=>!document.querySelector('#mijnStappen .stap'));
}));
test('Verjaardagen DS: gekoppelde jarige, wens en verborgen cadeaureservering',{skip,timeout:90000},async()=>{
 const ctx=await context(browser,ouder);try{
 const p=await ctx.newPage();await land(p,'verjaardagen',srv.base);
 await paneel(p,'#koppelbaar','Iemand toevoegen');
 await p.locator('#koppelbaar').getByRole('button',{name:'+ Leerling',exact:true}).click();
 await p.locator('#nDag').fill('1');await p.locator('#nMaand').fill('1');
 await antwoord(p,'/api/foundation/gezin/verjaardag/persoon',()=>openActie(p,'Verjaardag toevoegen'));
 await p.locator('.wIn').waitFor({state:'attached'});
 await paneel(p,'.wIn','Verjaardagen & wensen');
 await p.getByRole('textbox',{name:'Wens voor Leerling',exact:true}).fill('Een mooi leesboek');
 await antwoord(p,'/api/foundation/gezin/verjaardag/wens',()=>p.getByRole('button',{name:'Wens toevoegen voor Leerling',exact:true}).click());
 await antwoord(p,'/api/foundation/gezin/verjaardag/wens/claim',()=>p.locator('[data-claim]').click());
 await p.locator('.badge.mine').waitFor();await weergaven(p,'foundation-verjaardagen');
 await land(p,'verjaardagen',srv.base);await p.locator('.badge.mine').waitFor({state:'attached'});
 }finally{await ctx.close();}
 await bezoek('verjaardagen',async p=>{
 await p.locator('.wens').waitFor({state:'attached'});
 assert.match(await p.locator('#mensen').textContent(),/Een mooi leesboek/);
 assert.equal(await p.locator('[data-claim],[data-unclaim],.badge,.pot').count(),0,'jarige ontvangt geen reservering of potje');
 });
});
test('Foundation-reis DS: validatie, voordracht en echte ontvangst',{skip,timeout:90000},async()=>{
 const ctx=await context(browser,sessie);try{
 const p=await ctx.newPage();await p.goto(srv.base+'/apps/foundation/reis.html');
 await openActie(p,'Versturen naar de foundation');assert.match(await p.locator('#fout').textContent(),/Vul je naam/);
 await p.getByRole('button',{name:'Een gezin voordragen',exact:true}).click();
 assert.equal(await p.getByRole('button',{name:'Een gezin voordragen',exact:true}).getAttribute('aria-pressed'),'true');
 await p.locator('#fNaam').fill('Voorbeeldpersoon');await p.locator('#fContact').fill('voorbeeld@example.test');
 await p.locator('#fGezin').fill('Twee volwassenen');await p.locator('#fWaarom').fill('Na een zwaar jaar zou even weg veel betekenen.');
 await weergaven(p,'foundation-reis');
 await p.route('**/api/foundation/reis/aanvraag',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Ontvangst tijdelijk niet beschikbaar.'})}));
 await openActie(p,'Versturen naar de foundation');
 await p.waitForFunction(()=>document.querySelector('#fout').textContent==='Ontvangst tijdelijk niet beschikbaar.');
 assert.equal(await p.getByRole('heading',{name:'Verstuurd, dankjewel.',exact:true}).count(),0);
 assert.equal(await p.locator('#verstuur').isEnabled(),true);
 await p.unroute('**/api/foundation/reis/aanvraag');
 const d=await antwoord(p,'/api/foundation/reis/aanvraag',()=>openActie(p,'Versturen naar de foundation'));
 assert.equal(d.ok,true);await p.getByRole('heading',{name:'Verstuurd, dankjewel.',exact:true}).waitFor();
 assert.equal(await p.locator('#verstuur').count(),0);
 }finally{await ctx.close();}
});
