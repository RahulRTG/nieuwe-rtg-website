'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,startBrowser,geenBrowser,letOpFouten,maakBetaaldRtgTestaccount}=require('./helper');
const {edgeKeuze}=require('./edge-weergave-helper');
const pw=laadPlaywright();
test('Vijfendertig persoonlijke widgets behouden eigen context en app-ingang op mobiel',{skip:geenBrowser(pw),timeout:90000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-edge-home-')),srv=await startServer({env:{RTG_AI_UIT:'1',RTG_DATA_DIR:dir}});let browser;
 async function post(url,body,token){const r=await fetch(srv.base+url,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});const j=await r.json();assert.equal(r.status,200,JSON.stringify(j));return j;}
 try {
  const email='wonen'+Date.now()+'@test.example',member=await post('/api/auth/register',{name:'Widget eigenaar',email,phone:'0612345678',password:'geheim123',geboortedatum:'1980-05-05',tier:'rtg'});
  maakBetaaldRtgTestaccount(dir,email);
  for(const name of ["Memo's",'Scans','Woningdossier']){
   const map=await post('/api/bestanden/map',{naam:name},member.token);
   await post('/api/bestanden/upload',{naam:name+' document',map:map.id,dataUrl:'data:text/plain;base64,ZWlnZW4='},member.token);
  }
  await post('/api/home/onderhoud/meld',{titel:'Lekkende kraan',plek:'Keuken',notitie:'PRIVATE-NOTITIE'},member.token);
  await post('/api/gewoonten/maak',{naam:'Even wandelen',waarom:'PRIVATE-NOTITIE'},member.token);
  await post('/api/veiligheid/rust/aan',{stand:'werk',notitie:'PRIVATE-NOTITIE',minuten:60},member.token);
  await post('/api/meet/maak',{titel:'Eigen overleg'},member.token);
  browser=await startBrowser(pw);const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block'});
  await ctx.addInitScript(token=>{localStorage.setItem('rtg_member_token',token);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},member.token);
  const page=await ctx.newPage(),errors=letOpFouten(page,[]);page.setDefaultTimeout(15000);
  await page.goto(srv.base+'/apps/rtg.html');await page.getByRole('button',{name:'Open Edge',exact:true}).click();
  await edgeKeuze(page,'Edge stand','werkruimte');await page.getByRole('button',{name:'Toon Widgets',exact:true}).click();
  await page.getByRole('button',{name:'Wijzig widgets',exact:true}).click();
  assert.equal(await page.locator('[data-widget-keuze="foundation-gevoel"]').count(),0,'gezinsgegevens gebruiken de gezinswerkruimte');
  for(const id of ['memo','scanner','woningdossier','wonen','theater','commerce','life','veilig-rust','home','connect','boardroom','navigatie','klankwerk','clips','browser','foundation-geven','foundation-buurtruil','foundation-klimaatfonds','geld-bank','gereedschap','meet','service-bel','ik','foundation-kwesties','spelen','genootschap','concern','mijn-neigingen','foundation-winkel','reisuitnodiging','mijn-gegevens','werkplek','residentie','krant','stad'])await page.locator('[data-widget-keuze="'+id+'"]').check();
  await page.getByRole('button',{name:'Wijzig widgets',exact:true}).click();
  for(const [id,value,state] of [['memo',"Memo's document",'ready'],['scanner','Scans document','ready'],['woningdossier','Woningdossier document','ready'],['wonen','Lekkende kraan','ready'],['theater','Kijkopdrachten van uw werk','empty'],['commerce','Uw retouraanvragen','empty'],['life','Even wandelen','ready'],['veilig-rust','Diep werk','ready'],['home','Uw opgeslagen scenes','empty'],['connect','Uw persoonlijke leerdossier','empty'],['boardroom','Uw opgeslagen functievoorkeuren','empty'],['navigatie','Uw gekozen kaartgebieden','empty'],['klankwerk','Uw eigen muziekprojecten','empty'],['clips','Uw eigen clips','empty'],['browser','Gepubliceerde RTG-sites','empty'],['foundation-geven','Uw periodieke giftplannen','empty'],['foundation-buurtruil','Uw buurtaanbod','empty'],['foundation-klimaatfonds','Actieve duurzaamheidsprojecten','empty'],['geld-bank','Uw rekeningmetadata','empty'],['gereedschap','Uw timers en wekkers','empty'],['meet','Eigen overleg','ready'],['service-bel','Uw servicegesprekken','empty'],['ik','Uw gekozen aanspreekvoorkeuren','empty'],['foundation-kwesties','Uw ingebrachte en gevolgde kwesties','empty'],['spelen','Uw partijen en uitnodigingen','empty'],['genootschap','Uw genootschappen','empty'],['concern','Uw bedrijfsentiteiten','empty'],['mijn-neigingen','Uw opgeslagen neigingen','empty'],['foundation-winkel','Uw bestellingen','empty'],['reisuitnodiging','Uw uitgegeven reisuitnodigingen','empty'],['mijn-gegevens','Niet vast te stellen','ready'],['werkplek','Uw toegankelijke werkplekken','empty'],['residentie','Uw bewaarde suite','empty'],['krant','Gepubliceerde kranten','empty'],['stad','Uw meldingen in de stad','empty']]){
   const card=page.locator('.ds-edgewerk__widgets [data-widget="'+id+'"]');await card.scrollIntoViewIfNeeded();
   await card.locator(state==='empty'?'[data-state="ready"][data-content-state="empty"]':'[data-state="ready"]').waitFor();const text=await card.innerText();assert.ok(text.includes(value),text);
   assert.equal(text.includes('PRIVATE-NOTITIE'),false);
   if(id==='memo')assert.equal(text.includes('Scans document'),false);
   assert.ok(await card.getByRole('button',{name:'Open de app',exact:true}).count(),'volledige eigenaar blijft bereikbaar');
  }
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.deepEqual(errors,[]);
  if(process.env.RTG_WIDGET_SCREENSHOT){await page.locator('.ds-edgewerk__widgets [data-widget="woningdossier"]').scrollIntoViewIfNeeded();await page.screenshot({path:process.env.RTG_WIDGET_SCREENSHOT});}
  await ctx.close();
 }finally{if(browser)await browser.close();await stop(srv);fs.rmSync(dir,{recursive:true,force:true});}
});
