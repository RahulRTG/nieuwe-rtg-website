'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {letOpFouten,startServer,stop,laadPlaywright,startBrowser,geenBrowser}=require('./helper');
const pw=laadPlaywright();
test('Travel conversation: real-route contract, honest fallback, camera permissions and cleanup',{skip:geenBrowser(pw),timeout:120000},async()=>{
 const srv=await startServer({env:{RTG_AI_UIT:'1',RTG_DEMO:'1'}});let browser;
 try{
  browser=await startBrowser(pw);
  const page=await browser.newPage({viewport:{width:390,height:900}}),requests=[],errors=[];
  letOpFouten(page,errors);
  await page.addInitScript(()=>{
   localStorage.setItem('rtg_lang','nl');
   window.testTracks=[];window.cameraDenied=false;
   Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
    if(window.cameraDenied)throw new DOMException('Denied','NotAllowedError');
    const canvas=document.createElement('canvas'),s=canvas.captureStream();
    window.testTracks=s.getTracks();return s;
   }});
  });
  await page.route('**/api/ai',async route=>{
   requests.push(route.request().postDataJSON());
   await route.fulfill({json:{reply:'<b>Uw eigen antwoord</b>',ai:false,source:'regels'}});
  });
  await page.goto(srv.base+'/site/werelden/travelos.html#proberen');
  const panel=page.locator('.ds-reisproef__conversation'),status=panel.locator('[data-chat-status]');
  await panel.getByLabel('Uw vraag aan Rahul').fill('Wat past bij mijn reis?');
  await panel.getByRole('button',{name:'Vraag aan Rahul'}).click();
  assert.match(await status.innerText(),/niet verstuurd/);assert.equal(requests.length,0);
  await page.evaluate(()=>localStorage.setItem('rtg_member_token','test-only'));
  await panel.getByRole('button',{name:'Vraag aan Rahul'}).click();
  await page.waitForFunction(()=>document.querySelector('[data-chat-status]').textContent.includes('regelgestuurd'));
  assert.equal(requests[0].messages[0].content,'Wat past bij mijn reis?');
  assert.equal(await panel.locator('[data-chat] b').count(),0);
  assert.match(await panel.locator('[data-chat]').innerText(),/<b>Uw eigen antwoord<\/b>/);
  let release, arrived;
  const received=new Promise(resolve=>{arrived=resolve;});
  await page.unroute('**/api/ai');
  await page.route('**/api/ai',async route=>{
   arrived();await new Promise(resolve=>{release=resolve;});
   await route.fulfill({json:{reply:'Antwoord op de vorige vraag',ai:false}});
  });
  await panel.getByLabel('Uw vraag aan Rahul').fill('Mijn eerste vraag');
  await panel.getByRole('button',{name:'Vraag aan Rahul'}).click();await received;
  await panel.getByLabel('Uw vraag aan Rahul').fill('Mijn volgende vraag');release();
  await page.waitForFunction(()=>document.querySelector('[data-chat]').textContent.includes('Antwoord op de vorige vraag'));
  assert.equal(await panel.getByLabel('Uw vraag aan Rahul').inputValue(),'Mijn volgende vraag');
  await panel.getByRole('button',{name:'Wis dit lokale gesprek'}).click();
  assert.equal(await panel.locator('[data-chat]').innerText(),'');
  await page.unroute('**/api/ai');
  await panel.getByLabel('Uw vraag aan Rahul').fill('Test verlopen sessie');
  await panel.getByRole('button',{name:'Vraag aan Rahul'}).click();
  await page.waitForFunction(()=>document.querySelector('[data-chat-status]').textContent.includes('geen toegang'));
  assert.equal(await panel.getByLabel('Uw vraag aan Rahul').inputValue(),'Test verlopen sessie');
  const login=await page.request.post(srv.base+'/api/login',{data:{tier:'rtg',pasApp:'rtg'}});
  assert.equal(login.ok(),true);
  const session=await login.json();
  await page.evaluate(t=>localStorage.setItem('rtg_member_token',t),session.token);
  await panel.getByLabel('Uw vraag aan Rahul').fill('Wat kan Rahul voor mijn reis doen?');
  await panel.getByRole('button',{name:'Vraag aan Rahul'}).click();
  await page.waitForFunction(()=>document.querySelector('[data-chat-status]').textContent.includes('regelgestuurd'));
  assert.ok((await panel.locator('[data-chat]').innerText()).includes('Rahul'));
  await panel.getByRole('button',{name:'Test camera en microfoon'}).click();
  await page.waitForFunction(()=>document.querySelector('[data-video-status]').textContent.includes('Niemand verbonden'));
  await panel.getByRole('button',{name:'Stop de test'}).click();
  assert.equal(await page.evaluate(()=>window.testTracks.every(t=>t.readyState==='ended')),true);
  assert.equal(await panel.locator('video').isHidden(),true);
  await page.evaluate(()=>window.cameraDenied=true);
  await panel.getByRole('button',{name:'Test camera en microfoon'}).click();
  await page.waitForFunction(()=>document.querySelector('[data-video-status]').textContent.includes('Toegang geweigerd'));
  assert.match(await panel.locator('[data-call]').getAttribute('href'),/\/apps\/comm.html$/);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.deepEqual(errors,[]);
  await page.screenshot({path:'/tmp/rtg-travel-conversation.png',fullPage:true});
 }finally{if(browser)await browser.close();await stop(srv);}
});
