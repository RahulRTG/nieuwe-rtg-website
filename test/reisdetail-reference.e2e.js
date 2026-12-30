/* Een complete taak is de referentie: geen goedkeuring op basis van CSS-adoptie. */
const test = require('node:test'), assert = require('node:assert/strict');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,elevateTier}=require('./helper');
const {edgeKeuze}=require('./edge-weergave-helper');
const pw=laadPlaywright(),skip=geenBrowser(pw);let srv,browser,token;
async function post(p,x,t=token){const r=await fetch(srv.base+p,{method:'POST',headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:JSON.stringify(x)});const v=await r.json();assert.ok(r.ok,p+JSON.stringify(v));return v;}
test.before(async()=>{
 if(skip)return;srv=await startServer({env:{RTG_AI_UIT:'1',SMTP_URL:'',OFFICE_CODE:'REFERENCE-TEST'}});
 token=(await post('/api/auth/register',{name:'Referentietoets',email:'reference'+Date.now()+'@e.test',phone:'0612345678',password:'geheim123',geboortedatum:'1985-01-01',tier:'rtg'},null)).token;
 const office=await post('/api/office/login',{code:'REFERENCE-TEST'},null);await elevateTier(srv.base,token,'lifestyle',office.token);
 const r=await post('/api/member/rechterhand/reis/zet',{naam:'Côte d’Azur',bestemming:'Antibes, Frankrijk',van:'2027-01-12',tot:'2027-01-16'});
 for(const x of [{lijst:'legs',van:'Amsterdam',naar:'Nice',datum:'2027-01-12',tijd:'14:20',vervoer:'Vlucht'},{lijst:'programma',datum:'2027-01-13',tekst:'Een lange wandeling door Antibes met ruimte voor kunst, architectuur en een rustig moment aan de kust'},{lijst:'documenten',soort:'Paspoort',geldigTot:'2031-04-30'}])await post('/api/member/rechterhand/reis/item',{reisId:r.reis.id,...x});
 browser=await pw.chromium.launch(browserOpties(pw));
});
test.after(async()=>{if(browser)await browser.close();if(srv)await stop(srv.child);});
async function open(width,thema='licht'){
 const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
 await ctx.addInitScript(({token,thema})=>{localStorage.setItem('rtg_member_token',token);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');localStorage.setItem('rtg.ds.weergave',thema);localStorage.setItem('rtg.ds.dichtheid','compact');},{token,thema});
 const page=await ctx.newPage();await page.goto(srv.base+'/apps/reisboek.html');await page.locator('.ds-reisdetail__lijst').waitFor();await page.evaluate(()=>document.fonts.ready);return {ctx,page};
}
for(const width of [320,390,720,1440])for(const thema of ['licht','donker','bordeaux'])test('detailreferentie '+width+' '+thema+': reflow, materiaal, paneel en blijvend concept',{skip},async()=>{
 const {ctx,page}=await open(width,thema);try{
  assert.equal(await page.locator('#rbTitel').textContent(),'Côte d’Azur');
  assert.equal(await page.locator('.ds-reisdetail__lijst > li').count(),2);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.equal(await page.locator('h1:visible').count(),1);
  if(width<=640){assert.equal(await page.locator('.ds-reisdetail__hoofdnavigatie').isVisible(),false);assert.equal(await page.getByRole('link',{name:'Terug naar overzicht reizen',exact:true}).isVisible(),true);assert.ok(await page.locator('.ds-reisdetail__merk').evaluate(e=>{const r=e.getBoundingClientRect();return Math.abs(r.x+r.width/2-innerWidth/2)<2;}),'merk staat werkelijk in het midden');assert.ok(await page.locator('.ds-reisdetail__merk').evaluate(e=>{const a=e.getBoundingClientRect(),b=document.querySelector('.ds-reisdetail__terugknop').getBoundingClientRect();const range=document.createRange();range.selectNodeContents(e);const tekst=range.getBoundingClientRect();return Math.abs(a.y+a.height/2-b.y-b.height/2)<2&&Math.abs(tekst.y+tekst.height/2-b.y-b.height/2)<2;}),'merk en terugknop delen de middenlijn');}
  const kleuren=await page.locator('body').evaluate(e=>{const s=getComputedStyle(e);return {grond:s.backgroundColor,inkt:s.color};});
  assert.equal(kleuren.grond,{licht:'rgb(250, 247, 242)',donker:'rgb(12, 12, 11)',bordeaux:'rgb(74, 15, 31)'}[thema]);
  assert.equal(kleuren.inkt,thema==='licht'?'rgb(12, 12, 11)':'rgb(250, 247, 242)');
  assert.match(await page.locator('.ds-reisdetail__volgend').textContent(),/Amsterdam.*Nice/);
  if(width<=640)assert.ok(await page.evaluate(()=>document.querySelector('#main').getBoundingClientRect().bottom<=document.querySelector('.ds-edge').getBoundingClientRect().top),'Edge heeft eigen ruimte buiten de scroller');
  if(width<=640){const deur=page.getByRole('button',{name:'Open Edge',exact:true});assert.equal(await deur.evaluate(e=>getComputedStyle(e,'::after').content),'none');assert.equal(await page.locator('.ds-edge').evaluate(e=>getComputedStyle(e).borderTopWidth),'0px');assert.ok(await deur.evaluate(e=>e.getBoundingClientRect().height>=44),'beeldmerk houdt een ruime aanraakzone');}
  await page.getByRole('button',{name:'Open Edge',exact:true}).click();
  await edgeKeuze(page,'Edge stand',width>=1120?'paneel':'werkruimte');
  await page.locator('.ds-edgewerk__widget .wd-widget-content').first().waitFor({state:'attached'});
  await page.waitForFunction(()=>[...document.querySelectorAll('.ds-edgewerk__widget .wd-widget-content')].every(e=>e.dataset.state&&e.dataset.state!=='loading'));
  if(width<1120){assert.equal(await page.getByRole('button',{name:'Toon Widgets',exact:true}).getAttribute('aria-pressed'),'true');await page.getByRole('button',{name:'Toon Rahul & contacten',exact:true}).click();}
  const veld=page.getByRole('textbox',{name:'Vraag Rahul',exact:true});await veld.fill('Mijn onopgeslagen reisvraag');
  const stuur=page.getByRole('button',{name:'Verstuur naar Rahul',exact:true});
  assert.ok(await stuur.evaluate(e=>{const r=e.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight+1&&e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}),'composer zichtbaar en niet bedekt');
  if(width>=1120)assert.ok(await page.evaluate(()=>document.querySelector('#main').getBoundingClientRect().right<=document.querySelector('.ds-edge').getBoundingClientRect().left),'Edge bedekt de reis niet');
  await page.getByRole('button',{name:'Klap de Edge in',exact:true}).click();
  await page.getByRole('button',{name:'Open Edge',exact:true}).click();assert.equal(await veld.inputValue(),'Mijn onopgeslagen reisvraag');
  await page.getByRole('button',{name:'Klap de Edge in',exact:true}).click();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  if(width===1440){
   const compact=await page.locator('.ds-reisdetail__rij').first().evaluate(e=>e.getBoundingClientRect().height);
   await page.getByRole('button',{name:'Open Edge',exact:true}).click();await edgeKeuze(page,'Informatiedichtheid','ruim');await page.getByRole('button',{name:'Klap de Edge in',exact:true}).click();
   const ruim=await page.locator('.ds-reisdetail__rij').first().evaluate(e=>e.getBoundingClientRect().height);assert.ok(ruim>compact,'compact levert aantoonbaar ruimte op');
  }
 }finally{await ctx.close();}
});
test('programma: gerichte bewerking, fout behoudt invoer, bewaren en tabtoetsen',{skip},async()=>{
 const {ctx,page}=await open(390);try{
  await page.getByLabel('Reisopties',{exact:true}).click();await page.getByRole('button',{name:'Reis bewerken',exact:true}).click();await page.locator('#rbBeheer').waitFor({state:'visible'});await page.getByRole('button',{name:'Sluiten',exact:true}).click();
  await page.getByRole('button',{name:'Activiteit toevoegen',exact:true}).click();
  const formulier=page.locator('form[data-lijst="programma"]');assert.equal(await formulier.locator('[name="datum"]').evaluate(e=>document.activeElement===e),true);
  await formulier.locator('[name="tekst"]').fill('Atelierbezoek voorbereiden');
  await page.route('**/api/member/rechterhand/reis/item',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Opslaan tijdelijk niet beschikbaar'})}));
  await formulier.getByRole('button',{name:'+ Toevoegen',exact:true}).click();
  await page.getByText('Opslaan tijdelijk niet beschikbaar',{exact:true}).waitFor();
  assert.equal(await formulier.locator('[name="tekst"]').inputValue(),'Atelierbezoek voorbereiden');
  await page.unroute('**/api/member/rechterhand/reis/item');await formulier.getByRole('button',{name:'+ Toevoegen',exact:true}).click();
  await formulier.locator('.ds-lijst').getByText('Atelierbezoek voorbereiden',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Sluiten',exact:true}).click();await page.reload();await page.locator('.ds-reisdetail__lijst').getByText('Atelierbezoek voorbereiden',{exact:true}).waitFor();
  const tab=page.getByRole('tab',{name:'Reisprogramma',exact:true});await tab.focus();await page.keyboard.press('ArrowRight');
  assert.equal(await page.getByRole('tab',{name:'Documenten',exact:true}).getAttribute('aria-selected'),'true');
  assert.match(await page.locator('#inhoud').textContent(),/Paspoort/);
 }finally{await ctx.close();}
});

test('verstreken reis verzint geen volgend moment',{skip},async()=>{const {ctx,page}=await open(390,'bordeaux');try{await page.clock.install({time:new Date('2027-01-20T12:00:00')});await page.reload();await page.getByText('Geen volgend reismoment gepland.',{exact:false}).waitFor();assert.equal(await page.locator('.ds-reisdetail__volgend').count(),0);assert.equal(await page.locator('.ds-reisdetail__lijst > li').count()>0,true);}finally{await ctx.close();}});
