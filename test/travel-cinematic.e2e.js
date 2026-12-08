'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {letOpFouten,startServer,stop,laadPlaywright,startBrowser,geenBrowser}=require('./helper');
const pw=laadPlaywright();
test('Travel cinematic slice: choices, delay, source detail, Edge, locked receipt and reset',{skip:geenBrowser(pw),timeout:180000},async()=>{
 const srv=await startServer({env:{RTG_AI_UIT:'1'}});let browser;
 try{
  browser=await startBrowser(pw);
  for(const width of [390,834,1440]){
   const context=await browser.newContext({viewport:{width,height:1000},reducedMotion:'reduce'});
   await context.addInitScript(()=>localStorage.setItem('rtg_lang','nl'));
   const page=await context.newPage(),errors=[],writes=[];
   letOpFouten(page, errors);page.on('request',r=>{if(r.method()==='POST'&&new URL(r.url()).pathname!=='/api/talen')writes.push(r.url());});
   await page.goto(srv.base+'/site/werelden/travelos.html#proberen');
   const stage=page.locator('.ds-travel-stage'),root=page.locator('[data-story-demo] > .ds-reisproef'),track=stage.locator('.ds-travel-stage__track');
   assert.equal(await root.locator('.ds-travel-stage__details').getAttribute('open'),null);
   assert.ok(await stage.locator('.ds-travel-stage__editorial h3').evaluate(e=>parseFloat(getComputedStyle(e).fontSize)>=40), 'de titel houdt zijn leesbare displaymaat op alle breedtes');
   await stage.getByRole('button',{name:/Cultuur dichtbij/}).click();
   assert.equal(await root.locator('select[name="stay"]').inputValue(),'town');
   assert.match(await track.innerText(),/21:55/);
   await stage.getByRole('button',{name:'Probeer 90 minuten vertraging',exact:true}).click();
   assert.match(await track.innerText(),/23:25/);assert.match(await track.innerText(),/21:55/);
   await track.getByRole('button',{name:/In de stad/}).click();
   assert.match(await stage.locator('#travelJourneyDetail').innerText(),/geen actuele verkeersinformatie/);
   await stage.getByRole('button',{name:'Sluit toelichting'}).click();
   await stage.getByRole('button',{name:'Neem dit plan mee in de Edge ↗'}).click();
   const sheet=page.locator('.ds-reisproef__sheet');
   assert.match(await sheet.locator('.ds-travel-stage__mini').innerText(),/23:25/);
   await sheet.getByRole('button',{name:'Kies een rustige eerste avond',exact:true}).click();
   assert.match(await track.innerText(),/Rustig aankomen/);
   await sheet.getByRole('button',{name:'Herstel oorspronkelijke tijden',exact:true}).click();
   assert.match(await track.innerText(),/21:55/);assert.doesNotMatch(await track.innerText(),/23:25/);
   await sheet.getByRole('button',{name:'Verder met mijn reis',exact:true}).click();
   assert.notEqual(await root.locator('.ds-travel-stage__details').getAttribute('open'),null);
   await root.getByRole('button',{name:'Controleer mijn voorbeeldreis',exact:true}).click();
   await root.getByRole('button',{name:'Dien de oefenaanvraag in',exact:true}).click();
   assert.equal(await stage.getByRole('button',{name:/Rust aan zee/}).isDisabled(),true);
   assert.equal(await stage.getByRole('button',{name:'Probeer 90 minuten vertraging',exact:true}).isDisabled(),true);
   await root.locator('[data-reset]').click();
   await stage.getByRole('button',{name:/Tijd voor elkaar/}).click();
   assert.equal(await root.locator('select[name="participants"]').inputValue(),'4');
   await stage.getByRole('button',{name:'Probeer 90 minuten vertraging',exact:true}).click();
   assert.match(await track.innerText(),/23:45/);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
   await stage.screenshot({path:'/tmp/rtg-travel-cinematic-'+width+'.png'});
   await context.close();
  }
 }finally{if(browser)await browser.close();await stop(srv);}
});
