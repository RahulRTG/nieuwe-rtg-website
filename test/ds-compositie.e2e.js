'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,elevateTier}=require('./helper');
const pw=laadPlaywright(),skip=geenBrowser(pw);let srv,browser,token;
test.before(async()=>{if(skip)return;srv=await startServer({env:{RTG_AI_UIT:'1',SMTP_URL:'',OFFICE_CODE:'COMPOSITIE'}});const post=async(path,body)=>{const r=await fetch(srv.base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});assert.ok(r.ok,path);return r.json();};
 const a=await post('/api/auth/register',{name:'Compositie',email:'compositie@e.test',phone:'0612345678',password:'geheim123',geboortedatum:'1985-01-01',tier:'rtg'});token=a.token;const office=await post('/api/office/login',{code:'COMPOSITIE'});await elevateTier(srv.base,token,'lifestyle',office.token);
 browser=await pw.chromium.launch(browserOpties(pw));});
test.after(async()=>{if(browser)await browser.close();if(srv)await stop(srv);});
for(const theme of ['licht','donker','bordeaux']) test('Gedeelde compositie: '+theme+' behoudt leesbaarheid, dichtheid en systeemdeur',{skip,timeout:60000},async()=>{
 const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
 await ctx.addInitScript(({theme,token})=>{localStorage.setItem('rtg_member_token',token);localStorage.setItem('rtg.ds.weergave',theme);localStorage.setItem('rtg.ds.dichtheid','compact');localStorage.setItem('rtg_cookieinfo_v1','1');},{theme,token});
 const p=await ctx.newPage();
 try{
  await p.goto(srv.base+'/apps/arrival.html');await p.locator('.ds-edge__ontvouw').waitFor();await p.locator('#interpret').waitFor();await p.evaluate(()=>document.fonts.ready);
  for(const width of [320,390,1440]){
   await p.setViewportSize({width,height:844});
   const state=await p.evaluate(()=>{
    const title=document.querySelector('.ds-kop__merk'),header=title.closest('header'),range=document.createRange();range.selectNodeContents(title);
    const t=range.getBoundingClientRect(),h=header.getBoundingClientRect(),card=document.querySelector('.ds-focusvlak'),s=getComputedStyle(card);
    return {overflow:document.documentElement.scrollWidth-innerWidth,heads:[...document.querySelectorAll('h1')].filter(e=>e.getClientRects().length).length,center:Math.abs(t.y+t.height/2-h.y-h.height/2),color:s.color,bg:s.backgroundColor};
   });
   assert.ok(state.overflow<=1,JSON.stringify(state));assert.equal(state.heads,1);assert.ok(state.center<=5,'woordbeeld verticaal gecentreerd');
   assert.notEqual(state.color,state.bg,'papier heeft eigen leesinkt');
  }
  await p.setViewportSize({width:390,height:844});
  const measures=[];
  for(const density of ['compact','ruim']){
   await p.evaluate(d=>document.documentElement.dataset.dsDichtheid=d,density);
   measures.push(await p.locator('.ds-focusvlak').evaluate(e=>{const s=getComputedStyle(e),input=e.querySelector('textarea');return {padding:parseFloat(s.paddingTop),font:getComputedStyle(input).fontSize,target:e.querySelector('#interpret').getBoundingClientRect().height};}));
  }
  assert.ok(measures[1].padding>measures[0].padding);assert.equal(measures[1].font,measures[0].font);assert.ok(measures.every(x=>x.target>=44),JSON.stringify(measures));
  await p.locator('#interpret').scrollIntoViewIfNeeded();
  const last=await p.locator('#interpret').boundingBox(),edge=await p.locator('.ds-edge').boundingBox();
  assert.ok(last.y+last.height<=edge.y,'hoofdhandeling blijft boven de vaste systeemdeur');
  await p.locator('.ds-edge__ontvouw').click();await p.getByRole('button',{name:'Klap de Edge in',exact:true}).click();
  assert.equal(await p.locator('.ds-edge').evaluate(e=>getComputedStyle(e).borderTopWidth),'0px');
 }finally{await ctx.close();}
});

test('Redactionele beeldcollectie behoudt bronvolgorde en krijgt eigen mobiel ritme',{skip,timeout:60000},async()=>{
 const ctx=await browser.newContext({viewport:{width:390,height:960},serviceWorkers:'block',reducedMotion:'reduce'}),p=await ctx.newPage();
 await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_cookieinfo_v1','1');},token);
 try{
  await p.goto(srv.base+'/apps/reisbureau.html');await p.locator('.ds-collectie__raster--redactioneel > button').first().waitFor();
  const names=await p.locator('.ds-collectie__raster--redactioneel > button').evaluateAll(ns=>ns.map(n=>n.getAttribute('aria-label')));
  assert.ok(names.length>=3);
  for(const width of [320,390,1440]){
   await p.setViewportSize({width,height:960});
   const cards=p.locator('.ds-collectie__raster--redactioneel > button'),first=await cards.nth(0).boundingBox(),second=await cards.nth(1).boundingBox(),photo=await cards.nth(1).locator('img').boundingBox();
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   assert.ok(photo.width<second.width*.5,'secundair verhaal heeft beeld naast tekst');
   if(width<600)assert.ok(first.y+first.height<=second.y,'leesvolgorde op mobiel');
   else assert.ok(first.width>second.width&&Math.abs(first.y-second.y)<2,'asymmetrische desktopcompositie');
   assert.deepEqual(await cards.evaluateAll(ns=>ns.map(n=>n.getAttribute('aria-label'))),names);
  }
  await p.goto(srv.base+'/apps/horeca-beheer.html');await p.locator('.ds-horeca-rail').waitFor();await p.setViewportSize({width:390,height:960});
  assert.ok((await p.locator('.ds-horeca-rail').boundingBox()).height<90,'display-contents host blokkeert mobiele containerregel niet');
 }finally{await ctx.close();}
});
