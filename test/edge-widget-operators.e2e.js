'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {startServer,stop,laadPlaywright,startBrowser,geenBrowser,letOpFouten}=require('./helper');
const {edgeKeuze}=require('./edge-weergave-helper');const pw=laadPlaywright();
test('Mobiele operatorwidgets tonen alleen de bij de zakelijke sessie passende bron',{skip:geenBrowser(pw),timeout:90000},async()=>{
 const srv=await startServer({env:{RTG_AI_UIT:'1'}});let browser;
 async function post(url,body,token){const r=await fetch(srv.base+url,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});const j=await r.json();assert.equal(r.status,200,JSON.stringify(j));return j;}
 try {
  const member=await post('/api/auth/register',{name:'Widget eigenaar',email:'operator'+Date.now()+'@test.example',phone:'0612345678',password:'geheim123',geboortedatum:'1980-05-05',tier:'rtg'});
  browser=await startBrowser(pw);
  for(const code of ['TRANSIT','FCRTG']){
   const roster=await post('/api/supplier/roster',{code}),manager=roster.staff.find(x=>x.role==='manager');
   const partner=await post('/api/supplier/login',{code,staffId:manager.id,pin:'1234'});
   if(code==='FCRTG')await post('/api/sport/team/maak',{naam:'Eigen widgetteam',categorie:'senioren'},partner.token);
   await post('/api/staff/clock',{},partner.token);
   const clock=await post('/api/staff/mine',{overzicht:true,staffId:'ander',code:'ander'},partner.token);
   assert.equal(clock.diensten.length,1);assert.deepEqual(Object.keys(clock.diensten[0]),['naam','in','out']);
   await post('/api/staff/oog/leer',{naam:'Spullen '+code,sig:[0.1,0.2]},partner.token);
   const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block'});
   await ctx.addInitScript(tokens=>{localStorage.setItem('rtg_member_token',tokens.member);localStorage.setItem('rtg_sup_token',tokens.partner);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},{member:member.token,partner:partner.token});
   const page=await ctx.newPage(),errors=letOpFouten(page,[]);page.setDefaultTimeout(15000);
   await page.goto(srv.base+'/apps/rtg.html');await page.getByRole('button',{name:'Open Edge',exact:true}).click();
   await edgeKeuze(page,'Edge stand','werkruimte');await page.getByRole('button',{name:'Toon Widgets',exact:true}).click();
   await page.getByRole('button',{name:'Wijzig widgets',exact:true}).click();
   for(const id of ['ovcontrol','ovdienst','ovroutes','sportclub','oog','chauffeur','leverancier-rtmail','leverancier','personeel'])await page.locator('[data-widget-keuze="'+id+'"]').check();
   await page.getByRole('button',{name:'Wijzig widgets',exact:true}).click();
   for(const id of ['ovcontrol','ovdienst','ovroutes','sportclub']){
    const card=page.locator('.ds-edgewerk__widgets [data-widget="'+id+'"]'),allowed=(id==='sportclub')===(code==='FCRTG');await card.scrollIntoViewIfNeeded();
    await card.locator('[data-state="'+(allowed?'ready':'locked')+'"]').waitFor();
    const text=await card.innerText();if(allowed)assert.ok(text.includes(id==='sportclub'?'Eigen widgetteam':'Lijnen van uw vervoerder'),text);
    else assert.equal(text.includes(id==='sportclub'?'Eigen widgetteam':'Kustlijn 1'),false);
   }
   for(const [id,value] of [['oog','Spullen '+code],['chauffeur','Lopende ritten van uw vervoerder'],['leverancier','Uw verbonden werkgevers'],['personeel','Uw eigen klokmomenten']]){
    const card=page.locator('.ds-edgewerk__widgets [data-widget="'+id+'"]');await card.scrollIntoViewIfNeeded();
    await card.locator('[data-state="ready"]').waitFor();assert.ok((await card.innerText()).includes(value));
   }
   const mail=page.locator('.ds-edgewerk__widgets [data-widget="leverancier-rtmail"]');await mail.scrollIntoViewIfNeeded();await mail.locator('[data-state="ready"]').waitFor();
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.deepEqual(errors,[]);await ctx.close();
  }
 }finally{if(browser)await browser.close();await stop(srv);}
});
