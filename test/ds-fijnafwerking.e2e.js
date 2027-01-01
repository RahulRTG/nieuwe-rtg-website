/* Fijnafwerking behoudt leesbare invoer, bruikbare koppen, echte opslag en toegangsgrenzen in drie thema's. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten,elevateTier}=require('./helper');
const pw=laadPlaywright(),skip=geenBrowser(pw);let srv,browser,token;
async function post(path,body,t){const r=await fetch(srv.base+path,{method:'POST',headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:JSON.stringify(body)});assert.ok(r.ok,path);return r.json();}
test.before(async()=>{if(skip)return;srv=await startServer({env:{RTG_AI_UIT:'1',SMTP_URL:'',OFFICE_CODE:'AFWERKING'}});const a=await post('/api/auth/register',{name:'Afwerking',email:'afwerking'+Date.now()+'@e.test',phone:'0612345678',password:'geheim123',geboortedatum:'1985-01-01',tier:'rtg'});token=a.token;const office=await post('/api/office/login',{code:'AFWERKING'});await elevateTier(srv.base,token,'lifestyle',office.token);browser=await pw.chromium.launch(browserOpties(pw));});
test.after(async()=>{if(browser)await browser.close();if(srv)await stop(srv);});
for(const theme of ['licht','donker','bordeaux'])test('Afwerking '+theme+': bruikbare kop, leesbare invoer en echte opslag',{skip,timeout:60000},async()=>{
 const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
 await ctx.addInitScript(({token,theme})=>{localStorage.setItem('rtg_member_token',token);localStorage.setItem('rtg.ds.weergave',theme);localStorage.setItem('rtg.ds.dichtheid','compact');localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},{token,theme});
 const p=await ctx.newPage(),errors=letOpFouten(p,[]);p.setDefaultTimeout(15000);
 try{
  await p.goto(srv.base+'/apps/attenties.html');await p.locator('#rN').waitFor();await p.locator('.ds-edge__ontvouw').waitFor();
  assert.equal(await p.locator('#rN').evaluate(e=>getComputedStyle(e).colorScheme),'light','native bediening volgt het ivoorkleurige materiaal');
  for(const width of [320,390,1440]){
   await p.setViewportSize({width,height:844});
   const m=await p.evaluate(()=>{const a=document.querySelector('.ds-kop__actie'),v=a.querySelector('svg').getBoundingClientRect(),r=a.getBoundingClientRect(),h=document.querySelector('.ds-kop').getBoundingClientRect(),b=document.querySelector('.ds-kop__merk').getBoundingClientRect();return {width:r.width,height:r.height,icon:v.width,center:Math.abs(b.x+b.width/2-h.x-h.width/2),overflow:document.documentElement.scrollWidth-innerWidth,fields:[...document.querySelectorAll('#main input,#main select')].filter(e=>e.getClientRects().length).map(e=>parseFloat(getComputedStyle(e).fontSize))};});
   assert.ok(m.width>=44&&m.height>=44&&m.icon>=18,JSON.stringify(m));assert.ok(m.center<3,JSON.stringify(m));assert.ok(m.overflow<=1,JSON.stringify(m));assert.ok(m.fields.every(x=>x>=16),JSON.stringify(m));
  }
  await p.setViewportSize({width:390,height:844});
  await p.evaluate(()=>document.documentElement.style.fontSize='200%');
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'200% tekst blijft binnen het scherm');
  await p.locator('#rN').focus();await p.keyboard.type('Toetsenbord');assert.equal(await p.locator('#rN').inputValue(),'Toetsenbord');
  await p.evaluate(()=>document.documentElement.style.removeProperty('font-size'));
  await p.locator('#rN').fill('Relatie '+theme);await p.locator('#rVo').fill('Architectuur en fotografie');await p.locator('#rAdd').click();
  await p.getByRole('button',{name:'Relatie '+theme,exact:false}).waitFor();await p.reload();await p.getByRole('button',{name:'Relatie '+theme,exact:false}).waitFor();
  const data=await post('/api/member/rechterhand/attenties',{},token);assert.ok(data.relaties.some(x=>x.naam==='Relatie '+theme&&x.voorkeuren==='Architectuur en fotografie'));
  await p.goto(srv.base+'/apps/hangar.html');await p.locator('#tN').waitFor();
  const sizes=[];for(const density of ['compact','ruim']){await p.evaluate(d=>document.documentElement.dataset.dsDichtheid=d,density);sizes.push(await p.locator('#tN').evaluate(e=>({font:getComputedStyle(e).fontSize,padding:parseFloat(getComputedStyle(e.closest('.ds-velden')).paddingTop)})));}
  assert.equal(sizes[0].font,sizes[1].font);assert.ok(sizes[1].padding>sizes[0].padding);
  await p.locator('#tN').fill('Concept behouden');await p.getByRole('button',{name:'Open Edge',exact:true}).click();await p.getByRole('button',{name:'Klap de Edge in',exact:true}).click();assert.equal(await p.locator('#tN').inputValue(),'Concept behouden');
  await p.goto(srv.base+'/apps/foundation/agenda.html');await p.locator('.ds-foundation-toegang').waitFor();assert.equal(await p.locator('#main').isVisible(),false,'afwerking opent geen beschermde taak');assert.ok(await p.getByRole('link',{name:'Kies een profiel',exact:false}).isVisible());
  const fond=await p.evaluate(()=>{const e=document.querySelector('[data-levendegrond]');return e?{paint:getComputedStyle(e,'::before').backgroundImage,grond:getComputedStyle(document.body).backgroundColor}:null;});
  if(fond)assert.ok(fond.paint.includes('radial-gradient'),'levende was blijft aanwezig');
  await post('/api/member/rechterhand/maison/taak',{wat:'Toetsenbordtaak '+theme,voor:'',dag:''},token);
  await p.goto(srv.base+'/apps/maison.html');await p.getByRole('button',{name:/^Taken/}).click();
  const taak=p.locator('.item').filter({hasText:'Toetsenbordtaak '+theme}),vink=taak.getByRole('checkbox');
  const maat=await vink.evaluate(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e,'::before');return {w:r.width,h:r.height,teken:parseFloat(s.width)};});
  assert.ok(maat.w>=44&&maat.h>=44&&maat.teken<=20,JSON.stringify(maat));
  await vink.focus();await p.keyboard.press('Space');
  await p.waitForFunction(t=>[...document.querySelectorAll('.item')].some(e=>e.textContent.includes(t)&&e.querySelector('input')?.checked),'Toetsenbordtaak '+theme);
  await p.reload();await p.getByRole('button',{name:/^Taken/}).click();
  assert.equal(await p.locator('.item').filter({hasText:'Toetsenbordtaak '+theme}).getByRole('checkbox').isChecked(),true);
  const label=p.locator('label').filter({has:p.locator('#tW')});assert.equal(await label.isVisible(),true,'veldnaam blijft zichtbaar');
  await p.locator('#tW').fill('Bewaren bij storing');
  await p.route('**/api/member/rechterhand/maison/taak',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Tijdelijk niet bereikbaar'})}));
  await p.locator('#tAdd').click();await p.getByRole('status').filter({hasText:'Tijdelijk niet bereikbaar'}).waitFor();
  assert.equal(await p.locator('#tW').inputValue(),'Bewaren bij storing');
  assert.deepEqual(errors,[]);
 }finally{await ctx.close();}
});
