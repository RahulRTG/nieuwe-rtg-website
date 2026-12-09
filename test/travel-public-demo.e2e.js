'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {letOpFouten,startServer,stop,laadPlaywright,startBrowser,geenBrowser}=require('./helper');
const pw=laadPlaywright();
test('Travel demo uses the request controller and recovers a lost reply without a second request',{skip:geenBrowser(pw),timeout:120000},async()=>{
 const srv=await startServer({env:{RTG_AI_UIT:'1'}});let browser;
 try{
  browser=await startBrowser(pw);
  for(const width of [390,1440]){
   const context=await browser.newContext({viewport:{width,height:950},reducedMotion:'reduce'});
   await context.addInitScript(()=>localStorage.setItem('rtg_lang','nl'));
   const page=await context.newPage(),mutations=[],errors=[];
   letOpFouten(page, errors);
   page.on('request',r=>{if(r.url().includes('/api/reisbureau/'))mutations.push(r.url());});
   /* De reisdemo meet zijn serverloze startstatus na load; zonder die wacht
      verschijnt het formulier soms pas na de eerste interactie op de runner. */
   await page.goto(srv.base+'/site/werelden/travelos.html#proberen',{waitUntil:'load'});
   const demo=page.locator('#proberen .ds-reisproef'),status=demo.locator('[data-status]');
   await demo.locator('[data-try]').click();
   await demo.locator('[data-edge]').click();
   await page.locator('.ds-reisproef__sheet').getByRole('button',{name:'Vertrek later',exact:true}).click();
   assert.equal(await demo.locator('select[name="departure"]').inputValue(),'late');
   await page.locator('.ds-reisproef__sheet').getByRole('button',{name:'Verder met mijn reis'}).click();
   await demo.locator('[data-reset]').click();
   await demo.getByRole('button',{name:'Controleer mijn voorbeeldreis'}).click();
   assert.match(await status.innerText(),/overlapt/);
   assert.equal(await demo.getByRole('button',{name:'Dien de oefenaanvraag in',exact:true}).count(),0);
   await demo.getByRole('button',{name:'Kies vertrek na mijn werk',exact:true}).click();
   assert.match(await demo.locator('[data-plan]').innerText(),/22:15/);
   await demo.locator('select[name="stay"]').selectOption('town');
   assert.match(await demo.locator('[data-plan]').innerText(),/21:55/);
   await demo.getByText('Hoe werkt dit?',{exact:true}).click();
   await demo.locator('[data-loss]').click();
   await demo.getByRole('button',{name:'Controleer mijn voorbeeldreis'}).click();
   await demo.getByRole('button',{name:'Dien de oefenaanvraag in',exact:true}).click();
   assert.match(await status.innerText(),/verloren/);
   await demo.getByRole('button',{name:'Controleer de ontvangst',exact:true}).click();
   assert.match(await status.innerText(),/Teruggevonden: VOORBEELD-1/);
   assert.match(await demo.locator('[data-plan]').innerText(),/2 reiziger/);
   assert.doesNotMatch(await demo.locator('[data-plan]').innerText(),/undefined/);
   await demo.getByRole('button',{name:'Bekijk het adviseursdossier',exact:true}).click();
   assert.match(await demo.locator('[data-plan]').innerText(),/VOORBEELD-1/);
   await demo.getByRole('button',{name:'Bekijk mijn reis',exact:true}).click();
   await demo.locator('[data-edge]').click();
   assert.equal(await page.locator('.ds-reisproef__sheet').isVisible(),true);
   await page.locator('.ds-reisproef__sheet').getByRole('button',{name:'Verder met mijn reis'}).click();
   await demo.locator('[data-reset]').click();
   assert.equal(await demo.locator('select[name="departure"]').inputValue(),'early');
   assert.match(await demo.locator('[data-plan]').innerText(),/overlapt/);
   assert.deepEqual(mutations,[]);assert.deepEqual(errors,[]);
   const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);assert.equal(overflow,false);
   await page.screenshot({path:'/tmp/rtg-travel-demo-'+width+'.png',fullPage:true});
   await context.close();
  }
 }finally{if(browser)await browser.close();await stop(srv);}
});
