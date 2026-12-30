/* Een bewaarde notitie vernieuwt de twee echte bronwidgets zonder de editor te verlaten. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const h=require('./helper'),pw=h.laadPlaywright();
test('Notities vernieuwt bronwidgets en gekoppelde Agenda met behoud van open vervolgwerk', {skip:h.geenBrowser(pw)},async()=>{
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-note-signal-'));let srv,browser;
  try{
    srv=await h.startServer({env:{RTG_DATA_DIR:tmp,SMTP_URL:'',RTG_EXTERNE_AI_UIT:'1'}});
    async function api(pad,body,token){const r=await fetch(srv.base+'/api/'+pad,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+(token||'')},body:JSON.stringify(body||{})});assert.equal(r.status,200);return r.json();}
    const user=await api('auth/register',{name:'Bronsignaal',email:'bronsignaal@voorbeeld.test',phone:'0612345678',password:'geheim123',geboortedatum:'1980-01-01',tier:'rtg'}),token=user.token;
    const day=new Date().toISOString().slice(0,10);
    const note=await api('notities/bewaar',{titel:'Vertrek voorbereiden',tekst:'Eerste versie',herinnerOp:day,herinnerTijd:'10:00'},token);
    const agenda=(await api('agenda/bereik',{van:day,tot:day},token)).items.find(x=>x.titel==='Vertrek voorbereiden');assert.ok(agenda);
    browser=await h.startBrowser(pw);
    const ctx=await browser.newContext({viewport:{width:1440,height:1000},serviceWorkers:'block'});
    await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},token);
    const page=await ctx.newPage(),errors=h.letOpFouten(page,[]);
    await page.goto(srv.base+'/apps/wonen.html');
    await page.locator('.wd-favorites [data-resume-appointment="'+agenda.id+'"]').waitFor();
    await page.locator('.wd-favorites [data-resume-note="'+note.id+'"]').click();
    const editor=page.frameLocator('iframe[data-widget-instance="widget-1"]');
    await editor.locator('#ntScrim[open]').waitFor();
    await page.evaluate(()=>{window.noteSignals=[];document.addEventListener('rtg-widget-changed',e=>noteSignals.push(e.detail));});
    await editor.locator('#ntTitel').fill('Vertrek bevestigd');await editor.locator('#ntTijd').fill('11:30');
    let arrive,release,finish;const received=new Promise(r=>arrive=r),gate=new Promise(r=>release=r),done=new Promise(r=>finish=r);
    const handler=async route=>{const response=await route.fetch();arrive();await gate;await route.fulfill({response});finish();};
    await page.route('**/api/notities/bewaar',handler);
    try{
      await editor.locator('#ntBewaar').click();await received;
      assert.deepEqual(await page.evaluate(()=>noteSignals),[],'geen verversing vóór bevestiging');
      await editor.locator('#ntTekst').fill('Privé vervolg nog niet ingestuurd');
      release();await done;await page.unroute('**/api/notities/bewaar',handler);
    }finally{release();}
    await page.waitForFunction(()=>window.noteSignals.length===2);
    assert.deepEqual(await page.evaluate(()=>noteSignals),[{id:'notities'},{id:'agenda'}]);
    // De widgets zijn achter het werkstuk verborgen: geen terugknop, timer of reload nodig.
    await page.waitForFunction(id=>document.querySelector('.wd-favorites [data-resume-note="'+id+'"]')?.getAttribute('aria-label').includes('Vertrek bevestigd'),note.id);
    await page.waitForFunction(id=>document.querySelector('.wd-favorites [data-resume-appointment="'+id+'"]')?.getAttribute('aria-label').includes('Vertrek bevestigd'),agenda.id);
    assert.match(await page.locator('.wd-favorites').textContent(),/11:30/);
    assert.equal(await editor.locator('#ntScrim[open]').count(),1);
    assert.equal(await editor.locator('#ntTekst').inputValue(),'Privé vervolg nog niet ingestuurd');
    const frame=page.frames().find(f=>f.url().includes('/apps/notities.html'));
    const conflict=await frame.evaluate(id=>RTGNotities.api('bewaar',{id,revisie:1,titel:'Oud verzoek'}),note.id);
    assert.equal(conflict.status,409);assert.equal((await page.evaluate(()=>noteSignals)).length,2);
    await frame.evaluate(()=>RTGNotities.api('mijn'));
    assert.equal((await page.evaluate(()=>noteSignals)).length,2,'lezen veroorzaakt geen ververslus');
    // Ook verdwijnen leest beide bronnen opnieuw; geen overdracht van formulierinhoud.
    const removed=await frame.evaluate(id=>RTGNotities.api('weg',{id}),note.id);assert.equal(removed.status,200);
    await page.waitForFunction(id=>!document.querySelector('.wd-favorites [data-resume-note="'+id+'"]'),note.id);
    await page.waitForFunction(id=>!document.querySelector('.wd-favorites [data-resume-appointment="'+id+'"]'),agenda.id);
    assert.deepEqual(await page.evaluate(()=>noteSignals),[{id:'notities'},{id:'agenda'},{id:'notities'},{id:'agenda'}]);
    assert.equal(await editor.locator('#ntTekst').inputValue(),'Privé vervolg nog niet ingestuurd');
    assert.deepEqual(errors,[]);await ctx.close();
  }finally{if(browser)await browser.close();if(srv)await h.stop(srv.child);fs.rmSync(tmp,{recursive:true,force:true});}
});
