/* A visible document lifecycle, including mobile gestures. API reads assert
   persistence; creation, naming, opening and deletion use the actual UI. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stopHard,maakBetaaldRtgTestaccount,laadPlaywright,browserOpties,geenBrowser,veegDoor}=require('./helper');
const pw=laadPlaywright();
test('RTDocs zonder AI: kaart verplaatsen, ordenen, heropenen en weghalen blijft bewaard',{skip:geenBrowser(pw)},async()=>fixture(async({browser,base,token,api})=>{
 const page=await pageFor(browser,base,token,1440);await drive(page);
 await page.locator('#nieuwBord').click();await page.locator('#editor.aan').waitFor();
 await page.locator('#titel').fill('Modelvrij kaartenbord');
 const first=page.locator('[data-bnieuw]').first();await first.click();
 await page.locator('[data-bv="titel"]').fill('Eerste kaart');
 await first.click();await page.locator('[data-bv="titel"]').fill('Tweede kaart');
 const titles=()=>page.locator('.bordkaart > div:first-child').allTextContents();
 await page.locator('[data-bop="-1"]').click();
 assert.deepEqual(await titles(),['Tweede kaart','Eerste kaart']);
 await page.locator('[data-bop="1"]').click();
 assert.deepEqual(await titles(),['Eerste kaart','Tweede kaart']);
 await page.locator('[data-bschuif="1"]').click();
 const moved=await page.locator('[data-bpaneel]').locator('..').getAttribute('data-bkaart');
 await page.locator('[data-bschuif="-1"]').click();
 assert.notEqual(await page.locator('[data-bpaneel]').locator('..').getAttribute('data-bkaart'),moved);
 await page.locator('[data-bklaar]').click();
 assert.equal(await page.locator('[data-bklaar]').innerText(),'Heropen');
 await page.locator('[data-bklaar]').click();
 assert.equal(await page.locator('[data-bklaar]').innerText(),'✓ Klaar');
 await page.locator('[data-bweg]').click();assert.deepEqual(await titles(),['Eerste kaart']);
 await page.locator('#editTerug').click();await page.locator('#nieuwBord').waitFor();
 const doc=(await api('mijn')).docs.find(d=>d.titel==='Modelvrij kaartenbord');assert.ok(doc);
 const saved=await api('open',{id:doc.id});
 assert.deepEqual(saved.inhoud.lijsten.flatMap(l=>l.kaarten).map(k=>[k.titel,k.klaar]),[['Eerste kaart',false]]);
 await page.reload();await page.waitForFunction(()=>window.RTGOffice&&window.RTGOffice.stand());await drive(page);
 await page.locator('#mijnDocs [data-open="'+doc.id+'"]').click();await page.locator('#editor.aan').waitFor();
 assert.deepEqual(await titles(),['Eerste kaart']);await page.close();
}));
test('Office: terug wacht op wijzigingen na een vertraagde echte autosave',{skip:geenBrowser(pw),timeout:120000},async()=>fixture(async({browser,base,token,api})=>{
 const page=await pageFor(browser,base,token,1440);await drive(page);
 await page.locator('#nieuwBord').click();await page.locator('#editor.aan').waitFor();
 await page.locator('#titel').fill('Bewaren met late reactie');
 await page.locator('[data-bnieuw]').first().click();await page.locator('[data-bv="titel"]').fill('Blijft');
 await page.locator('[data-bnieuw]').first().click();await page.locator('[data-bv="titel"]').fill('Gaat weg');
 let vrij,ontvangen,gehouden=false;
 const wacht=new Promise(r=>{vrij=r}),klaar=new Promise(r=>{ontvangen=r});
 try{
  await page.route('**/api/kantoorpakket/bewaar',async route=>{
   if(gehouden)return route.continue();gehouden=true;
   const response=await route.fetch();ontvangen();await wacht;await route.fulfill({response});
  });
  await page.locator('[data-bv="titel"]').fill('Verdwijnt na deze autosave');
  await klaar;
  await page.locator('[data-bweg]').click();
  await page.locator('#editTerug').click();
  assert.equal(await page.locator('#editor.aan').isVisible(),true,'de editor blijft open zolang bewaren niet bevestigd is');
  vrij();await page.locator('#nieuwBord').waitFor();
  const doc=(await api('mijn')).docs.find(d=>d.titel==='Bewaren met late reactie');assert.ok(doc);
  const saved=await api('open',{id:doc.id});
  assert.deepEqual(saved.inhoud.lijsten.flatMap(l=>l.kaarten).map(k=>k.titel),['Blijft']);
 }finally{vrij();await page.close();}
}));
test('Office: een oud lijstantwoord brengt geen verwijderd document terug in de drive of RTDocs',{skip:geenBrowser(pw)},async()=>{
 for(const front of [false,true])await fixture(async({browser,base,token,api})=>{
  const own=await api('maak',{soort:'tekst',titel:'Moet verdwenen blijven'});
  const page=await pageFor(browser,base,token,390);
  await page.locator('[data-rtd-documentrij="'+own.id+'"]').waitFor();await drive(page);
  let releaseOld,readyOld,held=false;
  const release=new Promise(r=>{releaseOld=r}),ready=new Promise(r=>{readyOld=r});
  let deadline;
  try {
  await page.route('**/api/kantoorpakket/mijn',async route=>{
   if(held)return route.continue();held=true;
   const response=await route.fetch();readyOld();await release;await route.fulfill({response});
  });
  await page.evaluate(isFront=>{window.oldList=isFront?window.RTGDocs.vernieuw():window.RTGOffice.laad()},front);
  await Promise.race([ready,new Promise((_,reject)=>{deadline=setTimeout(()=>reject(new Error('Het vastgehouden lijstantwoord kwam niet binnen ('+(front?'RTDocs':'drive')+').')),15000)})]);
  clearTimeout(deadline);
  const row=page.locator('#mijnDocs .doc[data-open="'+own.id+'"]');await drawer(page,row);await row.locator('.gb-doe').click();await confirmGesture(page);await row.waitFor({state:'detached'});
  await page.waitForFunction(id=>!document.querySelector('[data-rtd-documentrij="'+id+'"]'),own.id);
  assert.equal((await api('mijn')).docs.length,0,'de server heeft het document verwijderd');
  releaseOld();await page.evaluate(()=>window.oldList);
  assert.equal(await row.count(),0,'een oud antwoord mag het document niet opnieuw in de lijst zetten');
  assert.equal(await page.locator('[data-rtd-documentrij="'+own.id+'"]').count(),0,'RTDocs blijft gelijk aan de bewaarde stand');
  assert.equal(await page.evaluate(()=>window.RTGOffice.stand().docs.length),0);
  } finally { clearTimeout(deadline);releaseOld();await page.close(); }
 });
});
async function fixture(doe){
 const TMP=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-office-controls-'));
 const srv=await startServer({env:{SMTP_URL:'',RTG_AI_UIT:'1',RTG_DATA_DIR:TMP}});let browser;
 try{const call=async(p,b,t)=>{const r=await fetch(srv.base+p,{method:'POST',headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:JSON.stringify(b||{})});return{status:r.status,...await r.json()}};
 const n=Date.now(),user=await call('/api/auth/register',{name:'Documentcontrole',email:'docs'+n+'@test.invalid',phone:'06'+String(n).slice(-8),password:'geheim123',geboortedatum:'1990-01-01',tier:'rtg'});
 assert.ok(user.token);maakBetaaldRtgTestaccount(TMP,'docs'+n+'@test.invalid');const api=(p,b)=>call('/api/kantoorpakket/'+p,b,user.token);
 browser=await pw.chromium.launch(browserOpties(pw));
 await doe({browser,api,call,base:srv.base,token:user.token,datamap:TMP});
 }finally{if(browser)await browser.close();await stopHard(srv.child);fs.rmSync(TMP,{recursive:true,force:true})}
}
async function pageFor(browser,base,token,width){const page=await browser.newPage({viewport:{width,height:900},isMobile:width<600,hasTouch:width<600,reducedMotion:'reduce'});
 await page.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1')},token);
 await page.goto(base+'/apps/office.html');await page.waitForFunction(()=>window.RTGOffice&&window.RTGOffice.stand());return page}
async function drive(page){const first=page.locator('#rtdVoorzijde [data-rtd-diep="lijst"]').first();if(await first.isVisible())await first.click();await page.waitForSelector('#nieuwTekst');await page.locator('.ds-edge__balk').waitFor({state:'attached'});
 const last=page.locator('#mijnDocs .doc,#nieuwBord').filter({visible:true}).last();
 await last.scrollIntoViewIfNeeded();await last.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));
 const visible=await last.evaluate(e=>{const r=e.getBoundingClientRect(),edge=[...document.querySelectorAll('.ds-edge__mond,.ds-edge__balk,.ds-edge__ontvouw')].find(x=>x.getClientRects().length&&getComputedStyle(x).visibility!=='hidden').getBoundingClientRect();return r.bottom<=edge.top&&e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))});
 assert.equal(visible,true,'de laatste documentactie kan boven de Edge worden gebracht en ontvangt de aanraking');}
async function drawer(page,row){await row.scrollIntoViewIfNeeded();await row.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));await veegDoor(page,await row.boundingBox(),{afstand:-145,stappen:16});await row.locator('.gb-lade').waitFor();}
async function confirmGesture(page){const b=page.locator('dialog.gb-blad .gb-borg');await b.waitFor();await b.focus();await page.keyboard.press('Enter');await page.keyboard.press('Enter')}
for(const width of [390,1440])test('Office '+width+': alle zes documentsoorten maken, herladen en verwijderen via echte bediening',{skip:geenBrowser(pw)},async()=>fixture(async({browser,base,token,api})=>{
 const page=await pageFor(browser,base,token,width);let requestDeletes=0;page.on('request',r=>{if(r.url().endsWith('/kantoorpakket/weg'))requestDeletes++});
 await drive(page);
 const created=[];
 for(const [button,kind]of [['nieuwTekst','tekst'],['nieuwBlad','blad'],['nieuwPres','presentatie'],['nieuwFormulier','formulier'],['nieuwSchets','schets'],['nieuwBord','bord']]){
  await page.locator('#'+button).click();await page.locator('#editor.aan').waitFor();await page.locator('#titel').fill('Controle '+kind);
  if(kind==='tekst')await page.locator('#tekst').fill('Deze inhoud moet na het herladen blijven bestaan.');
  await page.locator('#editTerug').click();await page.locator('#nieuwTekst').waitFor();
  const doc=(await api('mijn')).docs.find(d=>d.titel==='Controle '+kind);assert.ok(doc,'opgeslagen '+kind);created.push(doc.id);
 }
 await page.reload();await page.waitForFunction(()=>window.RTGOffice&&window.RTGOffice.stand());await drive(page);
 assert.equal(await page.locator('#mijnDocs .doc').count(),6);
 const favorite=page.locator('#mijnDocs .doc[data-open="'+created[0]+'"]');
 await favorite.click({button:'right'});
 await page.locator('dialog.gb-blad').getByRole('button',{name:'Als favoriet bewaren',exact:true}).click();
 await page.waitForFunction(id=>window.RTGOffice.stand().docs.find(x=>x.id===id).ster,created[0]);
 await page.reload();await page.waitForFunction(()=>window.RTGOffice&&window.RTGOffice.stand());await drive(page);
 assert.equal((await api('mijn')).docs.find(d=>d.id===created[0]).ster,true,'favoriet blijft na herladen bewaard');
 await favorite.click({button:'right'});
 await page.locator('dialog.gb-blad').getByRole('button',{name:'Uit favorieten verwijderen',exact:true}).click();
 await page.waitForFunction(id=>!window.RTGOffice.stand().docs.find(x=>x.id===id).ster,created[0]);
 assert.equal((await api('mijn')).docs.length,6,'favoriet verwijderen verwijdert geen document');
 await page.locator('#mijnDocs .doc').filter({hasText:'Controle tekst'}).click();
 await page.locator('#editor.aan').waitFor();
 assert.match(await page.locator('#tekst').innerText(),/na het herladen/);await page.locator('#editTerug').click();
 const first=page.locator('#mijnDocs .doc').first();await drawer(page,first);
 await first.locator('.gb-doe').click();assert.equal(requestDeletes,0,'een veeg en tik verwijderen nog niets');
 await page.keyboard.press('Escape');assert.equal((await api('mijn')).docs.length,6,'annuleren behoudt elk document');
 for(const id of created){const row=page.locator('#mijnDocs .doc[data-open="'+id+'"]');await row.waitFor();await drawer(page,row);await row.locator('.gb-doe').click();await confirmGesture(page);await row.waitFor({state:'detached'});}
 await page.reload();await page.waitForFunction(()=>window.RTGOffice&&window.RTGOffice.stand());assert.equal((await api('mijn')).docs.length,0);
 assert.equal(requestDeletes,6,'precies één verwijderaanvraag per document');await page.close();
}));
test('RTDocs: een geweigerde verwijdering blijft zichtbaar en gedeelde documenten bieden geen verwijderactie',{skip:geenBrowser(pw)},async()=>fixture(async({browser,base,token,api,call,datamap})=>{
 const own=await api('maak',{soort:'tekst',titel:'Mijn proefdocument'});assert.ok(own.id);
 const n=Date.now(),other=await call('/api/auth/register',{name:'Andere eigenaar',email:'other'+n+'@test.invalid',phone:'07'+String(n).slice(-8),password:'geheim123',geboortedatum:'1990-01-01',tier:'rtg'});
 maakBetaaldRtgTestaccount(datamap,'other'+n+'@test.invalid');
 const shared=await call('/api/kantoorpakket/maak',{soort:'tekst',titel:'Alleen gedeeld'},other.token);
 const state=await call('/api/state',{},token);await call('/api/kantoorpakket/deel',{id:shared.id,codenaam:state.state.user.codename,rechten:'bewerken'},other.token);
 const page=await pageFor(browser,base,token,390);
 const ownRow=page.locator('[data-rtd-documentrij="'+own.id+'"]');await ownRow.waitFor();await drawer(page,ownRow);await ownRow.locator('.gb-doe').click();
 await page.route('**/api/kantoorpakket/weg',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'De opslag is tijdelijk niet bereikbaar.'})}));
 await confirmGesture(page);await page.locator('#melding.zien').filter({hasText:'niet bereikbaar'}).waitFor();
 assert.ok((await api('mijn')).docs.some(d=>d.id===own.id));assert.equal(await ownRow.isVisible(),true);
 await page.unroute('**/api/kantoorpakket/weg');
 const sharedRow=page.locator('[data-rtd-documentrij="'+shared.id+'"]');await sharedRow.scrollIntoViewIfNeeded();await sharedRow.click({button:'right'});
 assert.equal(await page.locator('dialog.gb-blad .gb-borg').count(),0,'meeschrijven verleent geen verwijderrecht');await page.keyboard.press('Escape');
 assert.equal((await api('weg',{id:shared.id})).status,403,'de server bewaakt dezelfde eigenaarsgrens');
 await drawer(page,ownRow);await ownRow.locator('.gb-doe').click();await confirmGesture(page);await page.waitForFunction(id=>!document.querySelector('[data-rtd-documentrij="'+id+'"]'),own.id);
 await page.reload();await page.waitForFunction(()=>window.RTGOffice&&window.RTGOffice.stand());assert.equal((await api('mijn')).docs.length,0);assert.equal((await api('mijn')).gedeeld.length,1);await page.close();
}));
