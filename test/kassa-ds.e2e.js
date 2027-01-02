/* De shell mag geen bon boeken: Edge opent uitsluitend de bestaande voorbereiding. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {weergaven,openActie}=require('./lib/persoonlijk-ds');
const {studioweergaven}=require('./lib/opname-ds');
const pw=laadPlaywright(),skip=geenBrowser(pw);let srv,tmp,browser,token;
async function api(pad,body={},tok=token){const r=await fetch(srv.base+'/api/supplier/'+pad,{method:'POST',headers:{'Content-Type':'application/json',...(tok?{Authorization:'Bearer '+tok}:{})},body:JSON.stringify(body)});const d=await r.json();assert.equal(r.status,200,JSON.stringify(d));return d;}
test.before(async()=>{if(skip)return;tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-kassa-ds-'));srv=await startServer({env:{RTG_DATA_DIR:tmp,SMTP_URL:'',RTG_DEMO:'1'}});const r=await api('roster',{code:'KIKUNOI'},null);token=(await api('login',{code:'KIKUNOI',staffId:r.staff.find(x=>x.role==='manager').id,pin:'1234'},null)).token;assert.ok(token);browser=await pw.chromium.launch(browserOpties(pw));});
test.after(async()=>{if(browser)await browser.close();if(srv)await stop(srv);if(tmp)fs.rmSync(tmp,{recursive:true,force:true});});
async function pagina(tok){const ctx=await browser.newContext({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});await ctx.addInitScript(t=>{if(t)localStorage.setItem('rtg_sup_token',t);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},tok);const p=await ctx.newPage();p.setDefaultTimeout(15000);await p.goto(srv.base+'/apps/kassa.html');await p.waitForFunction(()=>window.RTGDs&&RTGDs.weergave);return {p,ctx};}
test('Kassa: personeelsdeur en geen uitvoerbare kassahandelingen',{skip,timeout:120000},async()=>{const {p,ctx}=await pagina(null);try{await p.locator('.ds-accountdeur').waitFor();await weergaven(p,'kassa-toegang');assert.equal(await p.locator('#modusKnop:enabled,#schermKnop:enabled,#pWacht:enabled,#pRapport:enabled,#pKas:enabled,#pParkeer:enabled').count(),0);}finally{await ctx.close();}});
test('Kassa: assortiment, parkeren, terughalen, afrekenen en duurzaam rapport',{skip,timeout:180000},async()=>{const {p,ctx}=await pagina(token),fouten=[];letOpFouten(p,fouten);try{
 await p.locator('.art').first().waitFor();await weergaven(p,'kassa-werkvlak');
 await p.locator('#nNaam').fill('DS weegartikel');await p.locator('#nPrijs').fill('4');await p.locator('#nKg').check();if(await p.locator('#nSoort').isVisible())await p.locator('#nSoort').selectOption('eten');await p.locator('#nVoeg').click();await p.locator('[data-naam="DS weegartikel"]').click();await p.locator('#dlgKg[open]').waitFor();await studioweergaven(p,'kassa-gewicht');await p.locator('#kgVeld').fill('0,750');await p.locator('#kgOk').click();assert.match(await p.locator('#totaal').innerText(),/3,00/);
 const voor=await api('kassa/dagrapport');
 for(const [knop,dlg,weg] of [['payRtg','dlgPay','payWeg'],['payKaart','dlgKaart','kaartWeg']]){await p.locator('#'+knop).click();await p.locator('#'+dlg+'[open]').waitFor();await studioweergaven(p,'kassa-'+dlg);await p.locator('#'+weg).click();}
 assert.equal((await api('kassa/dagrapport')).bonnen,voor.bonnen,'betaalvensters openen boekt niets');
 await openActie(p,'Bon parkeren');await p.locator('#vraagVeld').fill('DS raam');await p.locator('#vraagOk').click();await p.waitForFunction(()=>document.querySelector('#uitkomst').textContent.includes('Bon geparkeerd'));
 await p.reload();await p.locator('.art').first().waitFor();await openActie(p,'Wachtbonnen bekijken');await p.locator('[data-haal]').waitFor();await studioweergaven(p,'kassa-wachtbonnen');await p.locator('[data-haal]').click();await p.locator('#dlgInfo').waitFor({state:'hidden'});assert.match(await p.locator('#totaal').innerText(),/3,00/);
 await p.locator('#payContant').click();await p.waitForFunction(()=>document.querySelector('#uitkomst').textContent.startsWith('Afgerekend:'));assert.equal((await api('kassa/dagrapport')).bonnen,voor.bonnen+1);
 await p.reload();await p.locator('.art').first().waitFor();await openActie(p,'Dagrapport bekijken');await p.locator('#dlgInfo[open]').waitFor();assert.match(await p.locator('#infoIn').innerText(),/3,00/);await studioweergaven(p,'kassa-dagrapport');await p.locator('#infoDicht').click();
 await openActie(p,'Kasopmaak voorbereiden');await p.locator('#dlgVraag[open]').waitFor();await studioweergaven(p,'kassa-kasopmaak');await p.locator('#vraagWeg').click();
 await openActie(p,'Kassamodus kiezen');await p.locator('[data-modus]').first().waitFor();await studioweergaven(p,'kassa-modi');await p.locator('#modusDicht').click();
 await openActie(p,'Kassa benoemen');await p.locator('#dlgScherm[open]').waitFor();await studioweergaven(p,'kassa-toestel');await p.locator('#schermDicht').click();assert.deepEqual(fouten,[]);
}finally{await ctx.close();}});
