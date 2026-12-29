/* Brongebonden hervatten met echte accountopslag, frames en conflicten. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const h = require('./helper'), pw = h.laadPlaywright();
test('notitiewidgets hervatten broninhoud, behouden concepten en weigeren oude revisies', { skip:h.geenBrowser(pw) }, async () => {
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-note-resume-')); let srv,browser;
  try {
    srv=await h.startServer({env:{RTG_DATA_DIR:tmp,SMTP_URL:'',RTG_EXTERNE_AI_UIT:'1'}});
    async function api(pad,body,token) {
      const r=await fetch(srv.base+pad,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+(token||'')},body:JSON.stringify(body||{})});
      return {status:r.status,body:await r.json()};
    }
    async function member(n) {
      const r=await api('/api/auth/register',{name:'Notitieproef '+n,email:'hervat'+n+'@voorbeeld.test',phone:'061234567'+n,password:'geheim123',geboortedatum:'1980-01-01',tier:'rtg'});
      assert.equal(r.status,200); return r.body.token;
    }
    const token=await member(1), other=await member(2);
    const a=(await api('/api/notities/bewaar',{titel:'Amsterdam',tekst:'Bron Amsterdam'},token)).body;
    const b=(await api('/api/notities/bewaar',{titel:'Rotterdam',tekst:'Bron Rotterdam'},token)).body;
    browser=await h.startBrowser(pw);
    const ctx=await browser.newContext({viewport:{width:1440,height:1000},serviceWorkers:'block'});
    await ctx.addInitScript(t=>{if(!localStorage.getItem('rtg_member_token'))localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},token);
    await ctx.addInitScript(()=>{
      const fetch=window.fetch;
      window.fetch=function(url,options){
        if(String(url).includes('/api/notities/mijn') && window.__noteContextAtRead === undefined)
          window.__noteContextAtRead=!!window.RTGNotitiesContext;
        return fetch.call(this,url,options);
      };
    });
    const page=await ctx.newPage(),errors=h.letOpFouten(page,[]);
    await page.goto(srv.base+'/apps/wonen.html');
    const resume=id=>page.locator('.wd-favorites [data-resume-note="'+id+'"]');
    await resume(a.id).click();
    const first=page.frameLocator('iframe[data-widget-instance="widget-1"]');
    await first.locator('#ntScrim[open]').waitFor();
    assert.equal(await first.locator('#ntTekst').inputValue(),'Bron Amsterdam');
    await first.locator('#ntTekst').fill('Amsterdam eigen vervolg');
    await page.locator('.wd-focus-head').getByRole('button',{name:'Terug naar uw overzicht'}).click();
    await resume(b.id).click();
    const second=page.frameLocator('iframe[data-widget-instance="widget-2"]');
    await second.locator('#ntScrim[open]').waitFor();
    assert.equal(await second.locator('#ntTekst').inputValue(),'Bron Rotterdam');
    await page.waitForFunction(id=>window.RTGEdgeRahulzicht.lees(window)?.context?.verwijzingen?.[0]?.id===id,b.id);
    const projection=await page.evaluate(()=>RTGEdgeRahulzicht.lees(window).context);
    assert.doesNotMatch(JSON.stringify(projection),/Bron Rotterdam/);
    await page.locator('nav[data-widget-instances] [data-widget-instance="widget-1"]').click();
    assert.equal(await first.locator('#ntTekst').inputValue(),'Amsterdam eigen vervolg');
    await first.locator('#ntBewaar').click();
    await first.locator('#ntScrim').waitFor({state:'hidden'});
    await page.reload();
    await resume(a.id).click();
    await first.locator('#ntScrim[open]').waitFor();
    assert.equal(await first.locator('#ntTekst').inputValue(),'Amsterdam eigen vervolg');
    // Dezelfde bron tegelijk open in twee editors: geen stil verlies.
    const direct=await ctx.newPage();h.letOpFouten(direct,errors);
    await direct.goto(srv.base+'/apps/notities.html?notitie='+a.id);
    await direct.locator('#ntScrim[open]').waitFor();
    assert.equal(await direct.evaluate(()=>window.__noteContextAtRead),true,'contextaansluiting bestaat voor de eerste bronlezing');
    await first.locator('#ntTekst').fill('Nieuwere bron');
    await first.locator('#ntBewaar').click();await first.locator('#ntScrim').waitFor({state:'hidden'});
    await direct.locator('#ntTekst').fill('Mijn niet bewaarde alternatief');
    await direct.locator('#ntBewaar').click();
    await direct.locator('#ntMelding').getByText(/elders gewijzigd/).waitFor();
    assert.equal(await direct.locator('#ntTekst').inputValue(),'Mijn niet bewaarde alternatief');
    assert.equal((await api('/api/notities/mijn',{},token)).body.eigen.find(n=>n.id===a.id).tekst,'Nieuwere bron');
    await direct.reload();await direct.locator('#ntScrim[open]').waitFor();
    assert.equal(await direct.locator('#ntTekst').inputValue(),'Nieuwere bron');
    // Na sluiten hervat dezelfde widget opnieuw uit de bron, zonder nieuwe host.
    await page.locator('.wd-focus-head').getByRole('button',{name:'Terug naar uw overzicht'}).click();
    await resume(a.id).click();await first.locator('#ntScrim[open]').waitFor();
    assert.equal(await first.locator('#ntTekst').inputValue(),'Nieuwere bron');
    assert.equal(await page.locator('iframe[data-widget-instance]').count(),1);
    // Een directe verwijzing geeft een ander account geen toegang.
    await direct.evaluate(t=>localStorage.setItem('rtg_member_token',t),other);
    const stale=await direct.evaluate(()=>RTGNotities.api('bewaar',{titel:'Niet onder oude sessie'}));
    assert.equal(stale.status,401);
    await direct.reload();await direct.waitForFunction(()=>document.querySelector('#melding').textContent.includes('niet beschikbaar'));
    assert.equal(await direct.locator('#ntScrim[open]').count(),0);
    assert.equal(await direct.evaluate(()=>RTGAdaptief.context().object),null);
    assert.equal((await api('/api/notities/mijn',{},other)).body.eigen.length,0);
    for (let i=0;i<4;i++) await api('/api/notities/bewaar',{soort:'lijst',titel:'Lege lijst '+i,items:[]},other);
    await page.goto(srv.base+'/apps/wonen.html');
    await page.locator('.wd-favorites [data-resume-note]').first().waitFor();
    assert.equal(await page.locator('.wd-favorites [data-resume-note]').count(),3,'lege lijsten blijven begrensd in de compacte widget');
    assert.deepEqual(errors,[]);await ctx.close();
  } finally {if(browser)await browser.close();if(srv)await h.stop(srv.child);fs.rmSync(tmp,{recursive:true,force:true});}
});
