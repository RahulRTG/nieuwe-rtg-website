/* Echte ledenroute + browser, op het bestaande Mijn RTG-scherm. */
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser}=require('./helper');
const pw=laadPlaywright();
test('lid zonder zaak gebruikt de private doel/proef/waarneming/evaluatie-lus via Mijn RTG',{timeout:120000,skip:geenBrowser(pw)},async()=>{
  const map=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-creator-scherm-'));
  let srv,browser;
  try{
    srv=await startServer({env:{SMTP_URL:'',RTG_DATA_DIR:map}});
    const api=async(p,b,t)=>fetch(srv.base+p,{method:'POST',headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:JSON.stringify(b||{})}).then(async r=>({status:r.status,body:await r.json()}));
    const reg=await api('/api/auth/register',{name:'Privé Maker',email:'maker@voorbeeld.test',phone:'0612345678',password:'geheim12345',geboortedatum:'1982-02-02',tier:'rtg'});
    assert.ok(reg.body.token,JSON.stringify(reg.body));const token=reg.body.token;
    assert.equal((await api('/api/creator/overzicht',{},token)).status,200,'ledenroutes werkelijk gemount');
    browser=await pw.chromium.launch(browserOpties(pw));const context=await browser.newContext({serviceWorkers:'block'}),page=await context.newPage();
    const geslaagdePosts=new Set();
    page.on('response',r=>{if(r.status()===200&&r.request().method()==='POST')geslaagdePosts.add(new URL(r.url()).pathname);});
    await page.goto(srv.base+'/apps/ik.html',{waitUntil:'domcontentloaded'});
    await page.evaluate(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_cookieinfo_v1','1');localStorage.setItem('rtg_lang','nl');},token);
    await page.goto(srv.base+'/apps/ik.html#maker',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>!!document.querySelector('#creatorPrive [data-makerform="doel"]'));
    const doel=page.locator('#creatorPrive [data-makerform="doel"]');
    await doel.locator('[name="titel"]').fill('Mijn eerste keramiekserie');
    await doel.locator('[name="uitgangssituatie"]').fill('Nog geen serie afgerond.');
    await doel.locator('[name="meeteenheid"]').selectOption('werken');
    await doel.locator('[name="streefwaarde"]').fill('3');
    await doel.locator('[name="capaciteitUren"]').fill('8');
    await doel.locator('[type="submit"]').click();
    await page.waitForFunction(()=>!!document.querySelector('#creatorPrive [data-makerform="proef"]'));
    const proef=page.locator('#creatorPrive [data-makerform="proef"]');
    await proef.locator('[name="hypothese"]').fill('Een kleine serie helpt mij het proces te oefenen.');
    await proef.locator('[name="aanpak"]').fill('Drie proefstukken maken.');
    // Het veld kent alleen hele minuten en de server staat 60 seconden terug toe: niet vlak voor een minuutgrens beginnen.
    const seconde=new Date().getSeconds();if(seconde>=45)await new Promise(r=>setTimeout(r,(61-seconde)*1000));
    const lokaal=await page.evaluate(()=>{const d=new Date();return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);});
    await proef.locator('[name="start"]').fill(lokaal);
    await proef.locator('[name="maxUren"]').fill('8');
    await proef.locator('[name="stopregel"]').fill('Stop bij materiaalproblemen.');
    await proef.locator('[type="submit"]').click();
    await page.waitForFunction(()=>!!document.querySelector('#creatorPrive [data-makerform="waarneming"]'));
    const waarneming=page.locator('#creatorPrive [data-makerform="waarneming"]');
    await waarneming.locator('[name="waarde"]').fill('1');await waarneming.locator('[name="bestedeUren"]').fill('2');
    await waarneming.locator('[name="bronref"]').fill('Mijn eigen atelierlog');
    await waarneming.locator('[name="waargenomenOp"]').fill(lokaal);
    await waarneming.locator('[type="submit"]').click();
    await page.waitForFunction(()=>!!document.querySelector('#creatorPrive [data-makerwaar]'));
    await page.locator('#creatorPrive [data-makerevaluatie]').click();
    await page.waitForFunction(()=>document.querySelector('#creatorPrive').textContent.includes('onvoldoende bewijs'));
    for(const pad of ['/api/creator/doel','/api/creator/proef','/api/creator/waarneming','/api/creator/evaluatie'])
      assert.ok(geslaagdePosts.has(pad),'De browser heeft '+pad+' werkelijk succesvol aangeroepen.');
    const gelezen=await api('/api/creator/export',{},token);
    assert.equal(gelezen.body.doelen.length,1);assert.equal(gelezen.body.proeven.length,1);
    assert.equal(gelezen.body.waarnemingen.length,1);assert.equal(gelezen.body.evaluaties[0].uitslag,'onvoldoende_bewijs');
    assert.equal(gelezen.body.waarnemingen[0].bron,'zelf_verklaard');
    const overzicht=(await api('/api/creator/overzicht',{},token)).body;
    assert.equal(overzicht.publiceren,false);assert.equal(overzicht.financien,false);
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>document.querySelector('#creatorPrive')?.textContent.includes('Mijn eerste keramiekserie'));
    const gast=await context.newPage();await gast.goto(srv.base+'/apps/ik.html',{waitUntil:'domcontentloaded'});
    await gast.evaluate(()=>localStorage.removeItem('rtg_member_token'));
    await gast.goto(srv.base+'/apps/ik.html#maker',{waitUntil:'domcontentloaded'});
    await gast.waitForFunction(()=>{const e=document.querySelector('#creatorPrive [role="status"]');return e&&!e.textContent.includes('laden');});
    assert.equal(await gast.locator('#creatorPrive [data-makerform]').count(),0,'geen eigen account, geen dossier');
  }finally{if(browser)await browser.close();if(srv)await stop(srv.child);fs.rmSync(map,{recursive:true,force:true});}
});
