'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {startServer,stop,laadPlaywright,startBrowser,geenBrowser,letOpFouten}=require('./helper');
const {edgeKeuze}=require('./edge-weergave-helper');
const pw=laadPlaywright();
test('Wallet, Métier, Balans en Pay tonen eigen informatie op mobiel zonder codes of zichtbaar saldo', {skip:geenBrowser(pw),timeout:90000},async()=>{
 const srv=await startServer({env:{RTG_AI_UIT:'1'}});let browser;
 async function post(url,body,token){const r=await fetch(srv.base+url,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});const j=await r.json();assert.equal(r.status,200,JSON.stringify(j));return j;}
 try {
  const member=await post('/api/auth/register',{name:'Widget eigenaar',email:'persoonlijk'+Date.now()+'@test.example',phone:'0612345678',password:'geheim123',geboortedatum:'1980-05-05',tier:'rtg'});
  await post('/api/wallet/voeg',{soort:'sleutel',titel:'Eigen toegang',code:'GEHEIME-TOEGANG'},member.token);
  await post('/api/metier/rol',{wat:'Ontwerper',waar:'Eigen atelier'},member.token);
  browser=await startBrowser(pw);const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block'});
  await ctx.addInitScript(token=>{localStorage.setItem('rtg_member_token',token);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},member.token);
  const page=await ctx.newPage(),errors=letOpFouten(page,[]);page.setDefaultTimeout(15000);
  await page.goto(srv.base+'/apps/rtg.html');await page.getByRole('button',{name:'Open Edge',exact:true}).click();
  await edgeKeuze(page,'Edge stand','werkruimte');await page.getByRole('button',{name:'Toon Widgets',exact:true}).click();
  const agenda=page.locator('.ds-edgewerk__widgets [data-widget="agenda"]');
  await agenda.locator('[data-state="ready"]').waitFor();await agenda.locator('details.wd-date-controls summary').click();
  await agenda.getByRole('button',{name:'Een week vooruit',exact:true}).click();
  await page.getByRole('button',{name:'Wijzig widgets',exact:true}).click();
  for(const id of ['geld-wallet','geld-metier','geld-balans','pay']){
   const field=page.locator('[data-widget-keuze="'+id+'"]'),node=await field.elementHandle();
   await field.check();assert.equal(await node.evaluate(n=>n.isConnected),true,'selectieveld blijft bestaan');
  }
  const walletChoice=page.locator('[data-widget-keuze="geld-wallet"]');await walletChoice.focus();
  await walletChoice.press('Space');assert.equal(await walletChoice.isChecked(),false);
  await walletChoice.press('Space');assert.equal(await walletChoice.isChecked(),true);

  await page.getByRole('button',{name:'Wijzig widgets',exact:true}).click();
  assert.equal(await agenda.getByRole('button',{name:'Een week terug',exact:true}).isEnabled(),true,'gekozen week blijft behouden');
  assert.equal(await agenda.locator('details.wd-date-controls').getAttribute('open'),'');
  for(const [id,value] of [['geld-wallet','Eigen toegang'],['geld-metier','Zelf opgegeven'],['geld-balans','dagen zonder verplichtingen'],['pay','••••']]) {
   const widget=page.locator('.ds-edgewerk__widgets [data-widget="'+id+'"]');await widget.scrollIntoViewIfNeeded();
   await widget.locator('[data-state="ready"]').waitFor();const text=await widget.innerText();assert.ok(text.includes(value),id+': '+text);assert.equal(text.includes('GEHEIME-TOEGANG'),false);
  }
  const pay=page.locator('.ds-edgewerk__widgets [data-widget="pay"]');
  const reveal=pay.getByRole('button',{name:'Toon uw saldo',exact:true});await reveal.click();assert.equal(await pay.locator('.wd-money strong').textContent(),'€ 0,00');
  await pay.getByRole('button',{name:'Verberg uw saldo',exact:true}).click();assert.equal(await pay.locator('.wd-money strong').textContent(),'••••');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.deepEqual(errors,[]);
  const unchanged=await post('/api/wallet',{},member.token);assert.equal(unchanged.items[0].code,'GEHEIME-TOEGANG');
  await ctx.close();
 } finally {if(browser)await browser.close();await stop(srv);}
});
