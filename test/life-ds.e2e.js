/* Life: de context bereidt voor, eigen gegevens veranderen alleen via hun bronknop. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {haalSessies}=require('../scripts/lib/proefsessies');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop}=require('./lib/ds-toets');
const pw=laadPlaywright(),skip=geenBrowser(pw);let srv,tmp,browser,sessie;
test.before(async()=>{if(skip)return;tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-life-ds-'));srv=await startServer({env:{RTG_DATA_DIR:tmp,SMTP_URL:'',RTG_AI_UIT:'1'}});const r=await haalSessies(srv.base,['lid'],{betaaldeTestDatamap:tmp});assert.deepEqual(r.overgeslagen,[]);sessie=r.sessies.lid;browser=await pw.chromium.launch(browserOpties(pw,{headless:true}));});
test.after(async()=>{if(browser)await browser.close();if(srv)await stop(srv);if(tmp)fs.rmSync(tmp,{recursive:true,force:true});});
async function open(login=true,storing=false,dag=null){const ctx=await browser.newContext({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});await ctx.addInitScript(({s,login})=>{localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');if(login)localStorage.setItem(s.sleutel,s.waarde);},{s:sessie,login});const p=await ctx.newPage(),fouten=[];p.setDefaultTimeout(15000);letOpFouten(p,fouten);if(storing)await p.route('**/api/life',r=>r.abort());if(dag)await p.route('**/api/dag',r=>r.fulfill({json:dag}));await p.goto(srv.base+'/apps/life.html');await p.waitForSelector('body[data-rtg-desktop-state="ready"]');return {ctx,p,fouten};}
test('Life DS: dag, metingen en noodkaart, voorbereiding zonder registratie en duurzame eigen invoer',{skip,timeout:120000},async()=>{
 const {ctx,p,fouten}=await open();let writes=0;p.on('request',r=>{if(/\/api\/(gemoed|metingen|noodkaart|toestellen)\/(zet|koppel|weg)$/.test(new URL(r.url()).pathname))writes++;});
 try{await p.locator('#gNotitie').waitFor({state:'attached'});for(const [deel,actie,id] of [['Hoe zit u erbij','Eigen notitie voorbereiden','gNotitie'],['Toestellen','Toestel bekijken','tNaam'],['Als u het zelf niet kunt vertellen','Noodkaart bekijken','nNaam']]){await openActie(p,deel);await openActie(p,actie);assert.equal(await p.locator('#'+id).evaluate(e=>e===document.activeElement),true);}assert.equal(writes,0);for(const deel of ['Uw dag','Hoe u ervoor staat','Hoe zit u erbij','Vandaag invullen','Gewoonten','Toestellen','Waar u naartoe werkt','Wat eraan komt','Rust en ritme','Vandaag in te nemen','Als u het zelf niet kunt vertellen']){await openActie(p,deel);await weergaven(p,'life-'+deel.replaceAll(' ','-'));}await openActie(p,'Vandaag invullen');await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
 const veld=p.locator('[data-mveld]').first(),onderwerp=await veld.getAttribute('data-mveld');await veld.fill('2');await Promise.all([p.waitForResponse(r=>r.url().endsWith('/api/metingen/zet')&&r.status()===200),p.locator('[data-mzet="'+onderwerp+'"]').click()]);assert.equal(writes,1);await p.reload();await p.locator('[data-mveld="'+onderwerp+'"]').waitFor();assert.equal(await p.locator('[data-mveld="'+onderwerp+'"]').inputValue(),'2');assert.deepEqual(fouten,[]);
 }finally{await ctx.close();}
});
test('Life DS: toegang en leesstoring tonen geen verzonnen lege dag',{skip,timeout:120000},async()=>{for(const login of [false,true]){const {ctx,p,fouten}=await open(login,login);try{if(login){await p.locator('#winst .storing').waitFor();assert.match(await p.locator('#dag').innerText(),/Niet geladen/);assert.equal(await p.locator('#gBewaar').count(),0);}else{await p.locator('#inhoud').filter({hasText:'Log eerst in'}).waitFor();assert.equal(await p.locator('#inhoud input').count(),0);assert.equal(await p.locator('#inhoud a[href="/apps/app.html"]').count(),1);}await weergaven(p,login?'life-storing':'life-toegang');assert.deepEqual(fouten,[]);}finally{await ctx.close();}}});

// Alleen geometrie: een verklaarde synthetische response door de echte dagrenderer.
test('Life DS: lange dagbron blijft leesbaar en aanraakbaar op smalle schermen',{skip,timeout:120000},async()=>{
 const naam='BronlabelZonderSpaties'.repeat(12),wat='LangeDagtaak'.repeat(16);
 const {ctx,p,fouten}=await open(true,false,{kop:'Synthetische geometrieproef',punten:[{tijd:'12:00',wat,uitleg:'Alleen een lay-outfixture',naam,naar:'/apps/agenda.html'}]});
 try{
  const bron=p.locator('#dag .dagrij .bron');await bron.waitFor();
  assert.equal(await bron.getAttribute('href'),'/apps/agenda.html');assert.ok((await bron.innerText()).includes(naam));
  for(const width of [320,390,768])for(const dir of ['ltr','rtl']){
   await p.setViewportSize({width,height:900});await p.evaluate(dir=>{document.documentElement.dir=dir;document.documentElement.style.fontSize='200%';},dir);
   await bron.scrollIntoViewIfNeeded();await geenOverloop(p);
   const maat=await bron.evaluate(e=>{const r=e.getBoundingClientRect();return {w:r.width,h:r.height,left:r.left,right:r.right,view:innerWidth,inhoud:e.scrollWidth,vlak:e.clientWidth,raak:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};});
   assert.ok(maat.w>=48&&maat.h>=48&&maat.left>=0&&maat.right<=maat.view+1&&maat.inhoud<=maat.vlak+1&&maat.raak,width+'/'+dir+': '+JSON.stringify(maat));
  }
  assert.deepEqual(fouten,[]);
 }finally{await ctx.close();}
});
