/* Drie persoonlijke overzichten: DS en Edge veranderen geen voorkeuren of sessies. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten,keurLidGoed}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const {geenOverloop}=require('./lib/ds-toets');
const pw=laadPlaywright();
test('Persoonlijk inzicht: drie overzichten, eerlijke uitval en Edge zonder mutaties',{skip:geenBrowser(pw),timeout:120000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-inzicht-'));
 const srv=await startServer({env:{RTG_DATA_DIR:dir,SMTP_URL:''}});
 const browser=await pw.chromium.launch(browserOpties(pw));
 const post=async(p,b,t)=>{const r=await fetch(srv.base+p,{method:'POST',headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:JSON.stringify(b)});assert.equal(r.status,200,p);return r.json();};
 try{
  const lid=await post('/api/auth/register',{name:'Inzicht Lid',email:'inzicht@x.nl',phone:'0612345837',password:'geheim123',geboortedatum:'1990-01-01',tier:'rtg',pasApp:'rtg'});
  await keurLidGoed(srv.base,lid.token,lid.state.user.codename,'1990-01-01');
  await post('/api/auth/login',{login:'inzicht@x.nl',password:'geheim123'});
  const ctx=await browser.newContext({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
  await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_cookieinfo_v1','1');},lid.token);
  const p=await ctx.newPage(),fouten=[],writes=[];letOpFouten(p,fouten);
  const lees=['/api/neiging/intake','/api/neiging/geheugen','/api/mijn/gegevens','/api/mijn/gegevens/opnieuw','/api/mijn/sessies','/api/mijn/tweefactor'];
  p.on('request',r=>{const u=new URL(r.url()).pathname;if(r.method()==='POST'&&/^\/api\/(neiging|mijn)\//.test(u)&&!lees.includes(u))writes.push(u);});
  for(const [naam,klaar,acties,pad] of [
   ['/apps/mijn-neigingen.html','#intake .vraagkaart',[['Voorkeuren bekijken','intake'],['Geheugen bekijken','geheugen'],['Grenzen bekijken','grenzen']],'/api/neiging/intake'],
   ['/apps/mijn-gegevens.html','#lijst .gegevensrij',[['Gegevenssoorten bekijken','lijst'],['Bewaarregels bekijken','opheffen'],['Grenzen bekijken','grenzen']],'/api/mijn/gegevens'],
   ['/apps/mijn-sessies.html','#lijst .sessie',[['Sessies bekijken','lijst'],['Uitleg over intrekken','overigeBlok']],'/api/mijn/sessies']
  ]){
   await p.goto(srv.base+naam);await p.locator(klaar).first().waitFor();
   const voor=writes.length;
   for(const [label,id] of acties){await openActie(p,label);assert.equal(await p.locator('#'+id).evaluate(e=>e===document.activeElement),true);}
   assert.equal(writes.length,voor,'Edge verandert geen gegevens');
   await weergaven(p,'inzicht-'+path.basename(naam,'.html'));
   await p.setViewportSize({width:390,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='32px');await geenOverloop(p);await p.evaluate(()=>document.documentElement.style.fontSize='');
   if(naam.endsWith('mijn-neigingen.html')){
    await p.locator('.keuze').first().click();await p.route('**/api/neiging/antwoord',r=>r.abort());await p.locator('.door').click();
    await p.waitForFunction(()=>document.querySelector('#uitleg').textContent.includes('niet bevestigd'));
    assert.equal(await p.locator('.keuze').first().getAttribute('aria-pressed'),'true');assert.equal(await p.locator('.door').isDisabled(),false);
    await p.unroute('**/api/neiging/antwoord');
   }
   await p.route('**'+pad,r=>r.abort());await p.reload();await p.getByText('Geen verbinding. De actuele uitkomst is niet bevestigd. Controleer dit overzicht voordat u opnieuw uitvoert.',{exact:true}).first().waitFor();
   assert.equal(await p.locator(klaar).count(),0);await p.unroute('**'+pad);
  }
  assert.deepEqual(writes,['/api/neiging/antwoord'],'alleen de bewust geweigerde antwoordpoging; geen verborgen mutaties');
  const gast=await browser.newContext({serviceWorkers:'block'}),g=await gast.newPage();letOpFouten(g,fouten);
  for(const naam of ['neigingen','gegevens','sessies']){await g.goto(srv.base+'/apps/mijn-'+naam+'.html');await g.getByText(/Log in om/).first().waitFor();assert.equal(await g.locator('.sessie,.gegevensrij,.vraagkaart').count(),0);}
  assert.deepEqual(fouten,[]);await gast.close();await ctx.close();
 }finally{await browser.close();await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
