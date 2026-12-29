/* Documentwidgets openen de echte kluisbron; geen tweede editor of opslag. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const h=require('./helper'),pw=h.laadPlaywright();
test('documentwidgets hervatten afzonderlijke bronnen en behouden de geopende revisie', {skip:h.geenBrowser(pw)},async()=>{
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-file-resume-'));let srv,browser;
  try {
    srv=await h.startServer({env:{RTG_DATA_DIR:tmp,SMTP_URL:'',RTG_EXTERNE_AI_UIT:'1'}});
    async function api(pad,body,token){
      const r=await fetch(srv.base+pad,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+(token||'')},body:JSON.stringify(body||{})});
      return {status:r.status,body:await r.json()};
    }
    async function member(n){const r=await api('/api/auth/register',{name:'Documentproef '+n,email:'bestand'+n+'@voorbeeld.test',phone:'061234567'+n,password:'geheim123',geboortedatum:'1980-01-01',tier:'rtg'});assert.equal(r.status,200);return r.body.token;}
    const token=await member(1),other=await member(2);
    async function upload(naam,tekst){const r=await api('/api/bestanden/upload',{naam,dataUrl:'data:text/plain;base64,'+Buffer.from(tekst).toString('base64')},token);assert.equal(r.status,200);return r.body.id;}
    const a=await upload('Amsterdam.txt','Bron Amsterdam'),b=await upload('Rotterdam.txt','Bron Rotterdam');
    browser=await h.startBrowser(pw);
    const ctx=await browser.newContext({viewport:{width:1440,height:1000},serviceWorkers:'block'});
    await ctx.addInitScript(t=>{if(!localStorage.getItem('rtg_member_token'))localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},token);
    const page=await ctx.newPage(),errors=h.letOpFouten(page,[]);
    await page.goto(srv.base+'/apps/wonen.html');
    await page.locator('.wd-app-controls > summary').click();await page.locator('#wdSearch').fill('bestanden');
    await page.locator('.wd-library [data-widget="bestanden"] .wd-widget-pin').click();
    const resume=id=>page.locator('.wd-favorites [data-resume-file="'+id+'"]');
    await resume(a).click();const first=page.frameLocator('iframe[data-widget-instance="widget-1"]');
    await first.locator('#bkScrim.open').waitFor();await first.locator('#bkKijk').getByText('Bron Amsterdam').waitFor();
    await first.locator('#bkNaam').fill('Mijn onbewaarde naam.txt');
    await page.locator('.wd-focus-head').getByRole('button',{name:'Terug naar uw overzicht'}).click();
    await resume(b).click();const second=page.frameLocator('iframe[data-widget-instance="widget-2"]');
    await second.locator('#bkKijk').getByText('Bron Rotterdam').waitFor();
    await page.waitForFunction(id=>window.RTGEdgeRahulzicht.lees(window)?.context?.verwijzingen?.[0]?.id===id,b);
    assert.doesNotMatch(JSON.stringify(await page.evaluate(()=>RTGEdgeRahulzicht.lees(window).context)),/Bron Rotterdam/);
    await page.locator('nav[data-widget-instances] [data-widget-instance="widget-1"]').click();
    assert.equal(await first.locator('#bkNaam').inputValue(),'Mijn onbewaarde naam.txt');
    // Een achtergrondlezing mag de revisie van de open editor niet vernieuwen.
    const files=(await api('/api/bestanden/mijn',{},token)).body.items;
    const changed=await api('/api/bestanden/wijzig',{id:a,naam:'Nieuwere naam.txt',expectedVersion:files.find(f=>f.id===a).documentVersion},token);assert.equal(changed.status,200);
    await first.locator('body').evaluate(()=>RTGBestanden.laad());
    const response=page.waitForResponse(r=>r.url().endsWith('/api/bestanden/wijzig'));
    await first.locator('#bkBewaar').click();assert.equal((await response).status(),409);
    assert.equal(await first.locator('#bkNaam').inputValue(),'Mijn onbewaarde naam.txt');
    assert.equal(await first.locator('#bkScrim.open').count(),1);
    await first.locator('#bkDicht').click();
    await page.locator('.wd-focus-head').getByRole('button',{name:'Terug naar uw overzicht'}).click();
    await resume(a).click();await first.locator('#bkScrim.open').waitFor();
    assert.equal(await first.locator('#bkNaam').inputValue(),'Nieuwere naam.txt');
    assert.equal(await page.locator('iframe[data-widget-instance]').count(),2);
    await first.locator('#bkNaam').fill('Bewaarde naam.txt');await first.locator('#bkBewaar').click();
    await first.locator('#bkScrim.open').waitFor({state:'hidden'});
    await page.reload();await resume(a).click();await first.locator('#bkScrim.open').waitFor();
    assert.equal(await first.locator('#bkNaam').inputValue(),'Bewaarde naam.txt');
    const direct=await ctx.newPage();h.letOpFouten(direct,errors);
    await direct.goto(srv.base+'/apps/bestanden.html?bestand='+a);await direct.locator('#bkScrim.open').waitFor();
    await direct.evaluate(t=>localStorage.setItem('rtg_member_token',t),other);
    assert.equal((await direct.evaluate(id=>RTGBestanden.api('wijzig',{id,naam:'Verkeerde sessie.txt'}),a)).status,401);
    await direct.reload();await direct.waitForFunction(()=>document.querySelector('#melding').textContent.includes('niet beschikbaar'));
    assert.equal(await direct.locator('#bkScrim.open').count(),0);
    assert.equal(await direct.evaluate(()=>RTGAdaptief.context().object),null);
    assert.equal((await api('/api/bestanden/mijn',{},other)).body.items.length,0);
    assert.equal((await api('/api/bestanden/mijn',{},token)).body.items.find(f=>f.id===a).naam,'Bewaarde naam.txt');
    // Een bronverwijzing volgt actuele deeltoegang, zonder eigenaarrechten te geven.
    const code=(await api('/api/state',{},other)).body.state.user.codename;
    assert.equal((await api('/api/bestanden/deel',{id:a,codenaam:code},token)).status,200);
    await direct.reload();await direct.locator('#bkScrim.open').waitFor();
    await direct.locator('#bkKijk').getByText('Bron Amsterdam').waitFor();
    assert.equal(await direct.locator('#bkNaam').getAttribute('readonly'),'');
    assert.equal((await api('/api/bestanden/deel',{id:a,codenaam:code,aan:false},token)).status,200);
    await direct.locator('#bkDicht').click();
    assert.equal(await direct.evaluate(id=>RTGBestandenPaneel.hervat(id),a),false);
    assert.equal(await direct.locator('#bkScrim.open').count(),0);
    await direct.waitForFunction(()=>RTGAdaptief.context().object===null);
    assert.equal(await direct.locator('#bkKijk').isVisible(),false);
    assert.deepEqual(errors,[]);await ctx.close();
  }finally{if(browser)await browser.close();if(srv)await h.stop(srv.child);fs.rmSync(tmp,{recursive:true,force:true});}
});
