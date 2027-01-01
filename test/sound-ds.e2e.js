/* Sound: echte bronacties, stille bestandsfixture, geen externe muziek. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stopHard,maakBetaaldRtgTestaccount,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop,beeld}=require('./lib/ds-toets');
const pw=laadPlaywright();
function stilte(){const b=Buffer.alloc(16044);b.write('RIFF');b.writeUInt32LE(16036,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(8000,24);b.writeUInt32LE(16000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(16000,40);return b;}
test('Sound DS: collectie, delen, herstel en Edge behouden bronbediening', {skip:geenBrowser(pw),timeout:180000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-sound-ds-'));const srv=await startServer({env:{RTG_DATA_DIR:dir,SMTP_URL:'',RTG_AI_UIT:'1'}});let browser;
 try{
 const r=await fetch(srv.base+'/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Sound proef',email:'sound-ds@e.test',phone:'0612345678',password:'geheim123',geboortedatum:'1990-02-02',tier:'rtg'})});assert.equal(r.status,200);const {token}=await r.json();maakBetaaldRtgTestaccount(dir,'sound-ds@e.test');
 browser=await pw.chromium.launch(browserOpties(pw));const page=await browser.newPage({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});const errors=[];letOpFouten(page,errors);
 await page.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},token);
 let writes=0;page.on('request',r=>{if(new URL(r.url()).pathname==='/api/muziek/bestand')writes++;});
 await page.goto(srv.base+'/apps/muziek.html',{waitUntil:'domcontentloaded'});await page.locator('#muziekLijst').getByText(/U kunt de eerste zijn/).waitFor();await page.waitForFunction(()=>window.RTGDs?.weergave);
 await weergaven(page,'sound-collectie');assert.equal(writes,0);
 await page.locator('#zoek').fill('jazz');assert.equal(await page.locator('.station:visible').count(),1);await page.locator('#zoek').fill('');assert.equal(await page.locator('.station:visible').count(),6);
 const choosing=page.waitForEvent('filechooser');await openActie(page,'Deel uw muziek');await (await choosing).setFiles({name:'Stille-proef.wav',mimeType:'audio/wav',buffer:stilte()});
 await page.locator('#muziekTitel').fill('Stille vormproef');await page.locator('#muziekBeschrijving').fill('Een stille fixture voor de schermcontrole.');await weergaven(page,'sound-delen');assert.equal(writes,0,'voorbereiding uploadt niets');
 await openActie(page,'Publiceer voor anderen');assert.match(await page.locator('#muziekStatus').textContent(),/Bevestig dat dit uw eigen/);assert.equal(writes,0);
 await page.locator('#muziekEigenwerk').check();
 await page.route('**/api/muziek/bestand',r=>r.fulfill({status:200,contentType:'application/json',body:'{}'}),{times:1});
 await openActie(page,'Publiceer voor anderen');await page.locator('#muziekStatus').getByText(/Publicatie is nog niet bevestigd/).waitFor();assert.equal(await page.locator('#muziekTitel').inputValue(),'Stille vormproef');assert.equal(await page.locator('#muziekDeelvel').isVisible(),true);assert.equal(writes,1);
 // De volgende expliciete poging bewaart echt, maar het antwoord gaat verloren.
 await page.route('**/api/muziek/bestand',async r=>{assert.equal((await r.fetch()).status(),200);await r.abort('failed');},{times:1});
 await openActie(page,'Publiceer voor anderen');await page.waitForFunction(()=>!document.querySelector('#muziekPubliceer').disabled);assert.match(await page.locator('#muziekStatus').textContent(),/Publicatie is nog niet bevestigd/);assert.equal(writes,2);
 await page.reload();await page.locator('.eigen-nummer__naam').getByText('Stille vormproef',{exact:true}).waitFor();assert.equal(await page.locator('.eigen-nummer').count(),1);assert.equal(writes,2,'herladen herhaalt geen upload');
 await page.setViewportSize({width:390,height:900});await page.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(page);await page.evaluate(()=>document.documentElement.style.fontSize='');
 await page.locator('.eigen-nummer').scrollIntoViewIfNeeded();await beeld(page,'sound-eigenwerk');
 // Ingelogd zijn is geen vervanging van serverautorisatie.
 await page.route('**/api/muziek/bestand-ticket',r=>r.fulfill({status:403,contentType:'application/json',body:JSON.stringify({error:'Luisteren is niet toegestaan'})}),{times:1});
 await page.locator('.eigen-nummer__speel').click();await page.locator('#muziekStatus').getByText('Luisteren is niet toegestaan',{exact:true}).waitFor();assert.equal(await page.locator('#eigenAudio').getAttribute('src'),null);
 const guest=await browser.newPage({viewport:{width:390,height:900}});await guest.goto(srv.base+'/apps/muziek.html');await guest.locator('#muziekLijst').getByText(/Log in om/).waitFor();assert.equal(await guest.locator('#muziekKies').isDisabled(),true);assert.equal(await guest.locator('#samenMaak').isDisabled(),true);
 assert.deepEqual(errors,[]);
 }finally{if(browser)await browser.close();await stopHard(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
