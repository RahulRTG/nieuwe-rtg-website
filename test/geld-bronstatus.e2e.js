'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const pw=laadPlaywright();
test('Balans en Mecenaat onderscheiden echte nulgegevens van ontbrekende brongegevens',{skip:geenBrowser(pw),timeout:90000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-geld-bronstatus-'));
 const srv=await startServer({env:{RTG_DATA_DIR:dir,SMTP_URL:'',RTG_AI_UIT:'1'}});let browser;
 try{
  require('./lib/historisch-account')(dir,{email:'bronstatus@example.test',tier:'lifestyle',password:'geheim123'});
  const login=await fetch(srv.base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({login:'bronstatus@example.test',password:'geheim123',pasApp:'lifestyle'})}).then(r=>r.json());assert.ok(login.token);
  browser=await pw.chromium.launch(browserOpties(pw));const p=await browser.newPage({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'}),errors=[];
  p.setDefaultTimeout(15000);letOpFouten(p,errors);
  await p.addInitScript(token=>{localStorage.setItem('rtg_member_token',token);localStorage.setItem('rtg_cookieinfo_v1','1');localStorage.setItem('rtg_lang','nl');},login.token);
  for(const spec of [{id:'mecenaat',api:'/api/member/rechterhand/mecenaat',host:'#mcVak',ready:'.kpis',absent:'.kpis,#mcGForm'},
    {id:'balans',api:'/api/balans',host:'#blWeek',ready:'.bl-week',absent:'.bl-week'}]){
   await p.goto(srv.base+'/apps/geld.html#'+spec.id);await p.locator(spec.host+' '+spec.ready).waitFor();
   assert.doesNotMatch(await p.locator('#paneel').innerText(),/\bundefined\b|\bNaN\b/);
   for(const body of ['{}','null']){
    await p.route('**'+spec.api,r=>r.fulfill({status:200,contentType:'application/json',body}));
    await p.reload();await p.locator(spec.host+' .rtg-leeg-vlak').waitFor();
    assert.equal(await p.locator(spec.host).locator(spec.absent).count(),0,'onbekende gegevens krijgen geen nulbedragen of verzonnen weekbeeld');
    assert.doesNotMatch(await p.locator('#paneel').innerText(),/\bundefined\b|\bNaN\b/);
    assert.equal(await p.evaluate(id=>id==='mecenaat'?RTGGeldDeel.mecenaat.stand===null:!document.querySelector('#blRust'),spec.id),true);
    await p.unroute('**'+spec.api);
   }
   await p.reload();await p.locator(spec.host+' '+spec.ready).waitFor();
  }
  assert.deepEqual(errors,[]);
 }finally{if(browser)await browser.close();await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
