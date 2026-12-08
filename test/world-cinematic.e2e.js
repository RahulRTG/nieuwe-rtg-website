'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {letOpFouten,startServer,stop,laadPlaywright,startBrowser,geenBrowser}=require('./helper');
const pw=laadPlaywright();
test('cinematic worlds: meaningful consequences, shared Edge, permission withdrawal and reset',{skip:geenBrowser(pw),timeout:180000},async()=>{
 const srv=await startServer({env:{RTG_AI_UIT:'1'}});let browser;
 try{
  browser=await startBrowser(pw);
  for(const width of [390,834,1440])for(const world of ['living','work','foundation']){
   const context=await browser.newContext({viewport:{width,height:1000},reducedMotion:'reduce'});
   await context.addInitScript(()=>localStorage.setItem('rtg_lang','nl'));
   const page=await context.newPage(),errors=[],writes=[];
   letOpFouten(page, errors);page.on('request',r=>{if(r.method()==='POST'&&new URL(r.url()).pathname!=='/api/talen')writes.push(r.url());});
   await page.goto(srv.base+'/site/werelden/'+world+'os.html#proberen');
   const root=page.locator('.ds-worlddemo'),stage=root.locator('.ds-worldstage'),sheet=page.locator('.ds-reisproef__sheet'),outcome=stage.locator('[data-world-outcome]');
   assert.equal(await root.locator('.ds-travel-stage__details').getAttribute('open'),null);
   assert.ok(await stage.locator('.ds-travel-stage__editorial h3').evaluate(e=>parseFloat(getComputedStyle(e).fontSize)>=40), 'de titel houdt zijn leesbare displaymaat op alle breedtes');
   const choice=world==='living'?'Klein gezelschap':world==='work'?'Samen voorbereiden':'Met een helper';
   await stage.getByRole('button',{name:new RegExp('^'+choice)}).click();
   if(world==='foundation')await stage.getByRole('button',{name:'Geef oefentoestemming aan de helper',exact:true}).click();
   await stage.locator('.ds-travel-stage__milestone').first().click();
   assert.match(await stage.locator('#worldMomentDetail').innerText(),/Herkomst:/);
   await stage.getByRole('button',{name:'Sluit toelichting',exact:true}).click();
   await stage.getByRole('button',{name:'Neem dit plan mee in de Edge ↗'}).click();
   const mini=sheet.locator('.ds-travel-stage__mini');await mini.getByRole('button').click();
   if(world==='living'){
    assert.match(await outcome.innerText(),/€ 120/);assert.match(await mini.innerText(),/€ 440/);
    assert.equal(await root.locator('select[name="people"]').inputValue(),'8');
   }else if(world==='work'){
    assert.match(await outcome.innerText(),/16:00-18:00/);assert.match(await mini.innerText(),/Collega A/);
   }else{
    assert.match(await outcome.innerText(),/Toestemming ontbreekt/);
    assert.match(await stage.locator('[data-recipient-preview]').innerText(),/De helper krijgt geen informatie/);
    assert.doesNotMatch(await stage.locator('[data-recipient-preview]').innerText(),/18:00/);
    assert.match(await mini.innerText(),/De helper krijgt geen informatie/);
   }
   await sheet.getByRole('button',{name:'Terug naar mijn keuzes',exact:true}).click();
   await stage.getByRole('button',{name:'Draai laatste keuze terug',exact:true}).click();
   if(world==='living')assert.equal(await root.locator('select[name="people"]').inputValue(),'4');
   if(world==='work')assert.equal(await root.locator('select[name="replacement"]').inputValue(),'B');
   if(world==='foundation')assert.equal(await root.locator('select[name="permission"]').inputValue(),'yes');
   await stage.getByRole('button',{name:'Bekijk alle keuzes',exact:true}).click();
   await root.locator('[data-reset]').click();assert.equal(await stage.locator('del:visible').count(),0);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
   await stage.screenshot({path:'/tmp/rtg-'+world+'-cinematic-'+width+'.png'});
   await context.close();
  }
 }finally{if(browser)await browser.close();await stop(srv);}
});
