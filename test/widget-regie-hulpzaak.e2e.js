/* Regie draagt de gekozen bronzaak over aan bestaande hulp, nooit een toevallige eerste zaak. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const h=require('./helper'),pw=h.laadPlaywright();
test('Regie behoudt de gekozen servicezaak tot menselijke overdracht en weigert een ontbrekende bron',{skip:h.geenBrowser(pw)},async()=>{
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-regie-help-'));let srv,browser;
  try{
    srv=await h.startServer({env:{RTG_DATA_DIR:tmp,SMTP_URL:'',RTG_AI_UIT:'1',RTG_EXTERNE_AI_UIT:'1'}});
    async function api(pad,body,token){const r=await fetch(srv.base+'/api/'+pad,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+(token||'')},body:JSON.stringify(body||{})});assert.equal(r.status,200);return r.json();}
    const user=await api('auth/register',{name:'Regie hulp',email:'regiehulp@voorbeeld.test',phone:'0612345678',password:'geheim123',geboortedatum:'1980-01-01',tier:'rtg',pasApp:'rtg'}),token=user.token;
    const status=await api('onboarding/status',{},token);
    await api('onboarding/teken',{naam:'Regie hulp',akkoord:true,contractVersion:status.contract.versie},token);
    const a=(await api('service/open',{onderwerp:'reis',titel:'Gekozen transferzaak'},token)).zaak;
    const b=(await api('service/open',{onderwerp:'bestelling',titel:'Andere leveringszaak'},token)).zaak;
    browser=await h.startBrowser(pw);
    const ctx=await browser.newContext({viewport:{width:1440,height:1000},serviceWorkers:'block'});
    await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},token);
    const page=await ctx.newPage(),errors=h.letOpFouten(page,[]),sent=[];
    page.on('request',r=>{if(r.url().endsWith('/api/service/mens'))sent.push(r.postDataJSON());});
    await page.goto(srv.base+'/apps/app.html?pas=rtg',{waitUntil:'domcontentloaded'});
    const regie=page.locator('[data-rtg-module="coordination"]');
    await regie.getByText('Gekozen transferzaak',{exact:true}).click();
    await regie.locator('[data-rtg-coordination-action="open"]').click();
    const help=page.locator('.bss-hulp');
    await help.getByText('Gekozen transferzaak',{exact:true}).waitFor();
    assert.equal(await help.getByText('Andere leveringszaak',{exact:true}).count(),0);
    await help.getByRole('button',{name:'Ik wil een mens',exact:true}).click();
    await help.getByText(/Ondertussen/).waitFor();
    assert.deepEqual(sent,[{id:a.id}]);
    const cases=(await api('service/mijn',{},token)).zaken;
    assert.equal(cases.find(x=>x.id===a.id).stand,'wachtOpMens');
    assert.notEqual(cases.find(x=>x.id===b.id).stand,'wachtOpMens');
    // Ook een reeds geopende gids neemt een nieuwe expliciete bronselectie over.
    await page.evaluate(id=>RTGGids.open({zaak:id}),b.id);
    await help.getByText('Andere leveringszaak',{exact:true}).waitFor();
    assert.equal(await help.getByText('Gekozen transferzaak',{exact:true}).count(),0);
    await page.evaluate(()=>RTGGids.open({zaak:'niet-bestaande-zaak'}));
    // ook een afgeronde zaak opent hier, dus "lopende" klopt niet meer in deze zin
    await help.getByText('Deze zaak is niet beschikbaar.',{exact:true}).waitFor();
    assert.equal(await help.getByRole('button',{name:'Ik wil een mens',exact:true}).count(),0);
    assert.equal(await help.getByRole('button',{name:'Veilig scherm delen',exact:true}).count(),0);
    assert.equal(await help.getByRole('button',{name:'Bel RTG',exact:true}).count(),0);
    assert.deepEqual(sent,[{id:a.id}]);
    await page.evaluate(()=>{RTGGids.sluit();RTGGids.open();});
    await help.getByText('Andere leveringszaak',{exact:true}).waitFor();
    await help.getByText('Gekozen transferzaak',{exact:true}).waitFor();
    await page.evaluate(()=>RTGGids.sluit());
    await regie.getByText('Gekozen transferzaak',{exact:true}).click();
    const omit=async route=>{const response=await route.fetch(),body=await response.json();body.zaken=body.zaken.filter(x=>x.id!==a.id);await route.fulfill({response,json:body});};
    await page.route('**/api/service/mijn',omit);
    await page.evaluate(()=>document.getElementById('rtgCommand').__rtgSecondScreen.runtime.execute('coordination.refresh',{},'coordination'));
    await regie.getByText('Uw gekozen zaak staat niet meer in dit overzicht. Ververs of kies zelf een andere zaak.',{exact:true}).waitFor();
    assert.equal(await regie.locator('[data-rtg-coordination-action="open"]').count(),0);
    assert.equal(await regie.locator('[data-rtg-coordination-action="human"]').count(),0);
    await regie.screenshot({path:'/tmp/rtg-regie-bronbehoud.png'});
    await page.unroute('**/api/service/mijn',omit);
    await regie.locator('[data-rtg-coordination-action="refresh"]').click();
    await regie.locator('[data-rtg-coordination-action="select"][aria-pressed="true"]').getByText('Gekozen transferzaak',{exact:true}).waitFor();
    assert.deepEqual(sent,[{id:a.id}]);
    assert.deepEqual(errors,[]);await ctx.close();
  }finally{if(browser)await browser.close();if(srv)await h.stop(srv.child);fs.rmSync(tmp,{recursive:true,force:true});}
});
