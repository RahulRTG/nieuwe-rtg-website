/* Documentwidgets volgen bevestigde kluiswijzigingen terwijl een ander document open blijft. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const h=require('./helper'),pw=h.laadPlaywright();
test('de kluis ververst bronwidgets na upload, metadata en capability-acties zonder open invoer te vervangen',{skip:h.geenBrowser(pw)},async()=>{
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-file-signal-'));let srv,browser;
  try{
    srv=await h.startServer({env:{RTG_DATA_DIR:tmp,SMTP_URL:'',RTG_EXTERNE_AI_UIT:'1'}});
    async function api(pad,body,token){const r=await fetch(srv.base+'/api/'+pad,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+(token||'')},body:JSON.stringify(body||{})});assert.equal(r.status,200);return r.json();}
    const user=await api('auth/register',{name:'Kluis signaal',email:'kluissignaal@voorbeeld.test',phone:'0612345678',password:'geheim123',geboortedatum:'1980-01-01',tier:'rtg'}),token=user.token;
    const old=await api('bestanden/upload',{naam:'Open document.txt',dataUrl:'data:text/plain;base64,'+Buffer.from('Privé bestaande bron').toString('base64')},token);
    browser=await h.startBrowser(pw);
    const ctx=await browser.newContext({viewport:{width:1440,height:1000},serviceWorkers:'block'});
    await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},token);
    const page=await ctx.newPage(),errors=h.letOpFouten(page,[]);
    await page.goto(srv.base+'/apps/wonen.html');
    await page.locator('.wd-app-controls > summary').click();await page.locator('#wdSearch').fill('bestanden');
    await page.locator('.wd-library [data-widget="bestanden"] .wd-widget-pin').click();
    await page.locator('.wd-favorites [data-resume-file="'+old.id+'"]').click();
    const editor=page.frameLocator('iframe[data-widget-instance="widget-1"]');
    await editor.locator('#bkScrim.open').waitFor();
    const frame=page.frames().find(f=>f.url().includes('/apps/bestanden.html'));
    await page.evaluate(()=>{window.fileSignals=[];document.addEventListener('rtg-widget-changed',e=>fileSignals.push(e.detail));});
    let arrive,release,finish;const received=new Promise(r=>arrive=r),gate=new Promise(r=>release=r),done=new Promise(r=>finish=r);
    const handler=async route=>{const response=await route.fetch();arrive();await gate;await route.fulfill({response});finish();};
    await page.route('**/api/bestanden/upload',handler);
    try{
      await editor.locator('#bestandkiezer').setInputFiles({name:'Nieuwe bijlage.txt',mimeType:'text/plain',buffer:Buffer.from('Privé uploadinhoud')});
      await received;assert.deepEqual(await page.evaluate(()=>fileSignals),[]);
      await editor.locator('#bkNaam').fill('Mijn onbewaarde titel.txt');
      release();await done;await page.unroute('**/api/bestanden/upload',handler);
    }finally{release();}
    const saved=(await api('bestanden/mijn',{},token)).items.find(x=>x.naam==='Nieuwe bijlage.txt');assert.ok(saved);
    const has=(id)=>page.waitForFunction(id=>!!document.querySelector('.wd-favorites [data-resume-file="'+id+'"]'),id);
    await has(saved.id);
    assert.deepEqual(await page.evaluate(()=>fileSignals),[{id:'bestanden'}]);
    assert.equal(await editor.locator('#bkNaam').inputValue(),'Mijn onbewaarde titel.txt');
    await page.waitForFunction(id=>RTGEdgeRahulzicht.lees(window)?.context?.verwijzingen?.[0]?.id===id,old.id);
    async function call(pad,body){return frame.evaluate(({pad,body})=>RTGBestanden.api(pad,body),{pad,body});}
    const renamed=await call('wijzig',{id:saved.id,expectedVersion:saved.documentVersion,naam:'Herziene bijlage.txt'});assert.equal(renamed.status,200);
    await page.waitForFunction(()=>document.querySelector('.wd-favorites').textContent.includes('Herziene bijlage.txt'));
    assert.equal((await call('wijzig',{id:saved.id,expectedVersion:saved.documentVersion,naam:'Oude versie.txt'})).status,409);
    await call('mijn',{});assert.equal((await page.evaluate(()=>fileSignals)).length,2);
    // Losse uploadstukken zijn nog geen bestand; alleen afronding vernieuwt de widget.
    const started=await call('upstart',{naam:'In stukken.txt',mime:'text/plain'});
    assert.equal((await call('updeel',{uploadId:started.body.uploadId,stuk:Buffer.from('Privé in stukken').toString('base64')})).status,200);
    assert.equal((await page.evaluate(()=>fileSignals)).length,2);
    const completed=await call('upklaar',{uploadId:started.body.uploadId});assert.equal(completed.status,200);await has(completed.body.id);
    await frame.evaluate(()=>RTGBestanden.laad());
    assert.equal((await call('weg',{id:saved.id})).status,200);
    await page.waitForFunction(id=>!document.querySelector('.wd-favorites [data-resume-file="'+id+'"]'),saved.id);
    await frame.evaluate(()=>RTGBestanden.laad());
    assert.equal((await call('herstel',{id:saved.id})).status,200);await has(saved.id);
    assert.deepEqual(await page.evaluate(()=>fileSignals),Array.from({length:5},()=>({id:'bestanden'})));
    assert.equal(await editor.locator('#bkNaam').inputValue(),'Mijn onbewaarde titel.txt');
    assert.equal(await editor.locator('#bkScrim.open').count(),1);
    assert.doesNotMatch(JSON.stringify(await page.evaluate(()=>RTGEdgeRahulzicht.lees(window).context)),/Privé|onbewaarde titel/);
    assert.equal((await api('bestanden/mijn',{},token)).items.find(x=>x.id===old.id).naam,'Open document.txt');
    assert.deepEqual(errors,[]);await ctx.close();
  }finally{if(browser)await browser.close();if(srv)await h.stop(srv.child);fs.rmSync(tmp,{recursive:true,force:true});}
});
