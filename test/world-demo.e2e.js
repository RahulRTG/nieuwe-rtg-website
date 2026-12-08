'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {startServer,stop,laadPlaywright,startBrowser,geenBrowser}=require('./helper');
const pw=laadPlaywright();
test('three world demos: decisions, linked Edge, reset and responsive isolation',{skip:geenBrowser(pw),timeout:180000},async()=>{
 const srv=await startServer({env:{RTG_AI_UIT:'1'}});let browser;
 try{
  browser=await startBrowser(pw);
  for(const width of [390,820,1440])for(const world of ['living','work','foundation']){
   const context=await browser.newContext({viewport:{width,height:950},reducedMotion:'reduce'});
   await context.addInitScript(()=>localStorage.setItem('rtg_lang','nl'));
   const page=await context.newPage(),errors=[],mutations=[];
   // The existing language loader reads /api/talen with POST; no demo writes.
   page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.method()==='POST'&&new URL(r.url()).pathname!=='/api/talen')mutations.push(r.url());});
   await page.goto(srv.base+'/site/werelden/'+world+'os.html');
   const demo=page.locator('.ds-worlddemo'),status=demo.locator('[data-demo-status]');
   await demo.getByRole('button',{name:'Bekijk alle keuzes',exact:true}).click();
   assert.match(await demo.locator('h3 > span').first().evaluate(e=>getComputedStyle(e).fontFamily),/Bodoni/);
   await demo.getByLabel('Uw vraag aan Rahul').fill('Wat kan ik hier doen?');
   await demo.getByRole('button',{name:'Vraag aan Rahul'}).click();
   assert.match(await demo.locator('[data-chat-status]').innerText(),/niet verstuurd/);
   assert.equal(await demo.locator('[data-call]').count(),1);
   await demo.getByRole('button',{name:'Controleer mijn voorstel'}).click();
   assert.match(await status.innerText(),/aandachtspunt/);
   assert.equal(await demo.getByRole('button',{name:'Zet het oefenconcept klaar'}).count(),0);
   await demo.getByRole('button',{name:'Laat het zien',exact:true}).click();
   await demo.getByRole('button',{name:'Volgende stap',exact:true}).click();
   await demo.getByRole('button',{name:'Volgende stap',exact:true}).click();
   await demo.getByRole('button',{name:'Controleer mijn voorstel'}).click();
   await demo.getByRole('button',{name:'Zet het oefenconcept klaar'}).click();
   assert.match(await status.innerText(),/Niemand benaderd/);
   const first=demo.locator('select').first(),before=await first.inputValue();
   await demo.getByRole('button',{name:'Open dit plan in de Edge'}).click();
   const sheet=page.locator('.ds-reisproef__sheet');
   await sheet.getByRole('button',{name:/^Wijzig /}).click();
   assert.notEqual(await first.inputValue(),before);
   assert.match(await demo.locator('[data-demo-task]').innerText(),/Controleer het voorbeeld/);
   await sheet.getByRole('button',{name:'Terug naar mijn keuzes'}).click();
   await demo.getByRole('button',{name:'Laatste wijziging terug',exact:true}).click();
   assert.equal(await first.inputValue(),before);
   await demo.getByRole('button',{name:'Opnieuw beginnen',exact:true}).click();
   assert.match(await status.innerText(),/gewist/);
   assert.equal(await demo.getByRole('button',{name:'Laatste wijziging terug',exact:true}).isDisabled(),true);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   assert.deepEqual(errors,[]);assert.deepEqual(mutations,[]);
   await demo.screenshot({path:'/tmp/rtg-'+world+'-demo-'+width+'.png'});
   await context.close();
  }
 }finally{if(browser)await browser.close();await stop(srv);}
});
