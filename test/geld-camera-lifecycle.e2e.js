/* Echte paneel- en scannerbron; cameratoestemming en scriptladen worden
   gecontroleerd vertraagd. Dit is lifecyclebewijs, geen fysieke camerakeuring. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs');
const h=require('./helper'),pw=h.laadPlaywright();
test('Geld-camera: Stop, standwissel, late toestemming en herstel respecteren dezelfde lifecycle',{skip:h.geenBrowser(pw),timeout:30000},async()=>{
 let browser;
 const srv=http.createServer((req,res)=>{
  const bronnen={'/scanner.js':'../public/shared/scanner.js','/paneel.js':'../public/apps/geld/rtgcodeb.js'};
  if(bronnen[req.url]){res.setHeader('content-type','text/javascript');res.end(fs.readFileSync(require.resolve(bronnen[req.url])));return;}
  res.setHeader('content-type','text/html');res.end(`<!doctype html><main id="host"></main><script>
   function wacht(){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject};}
   window.laden=[];window.camera=[];window.stromen=[];
   window.Geld={token:()=>'',api:()=>Promise.resolve({})};
   window.RTGGeldDeel={rtgcode:{scanKlaar(){const p=wacht();laden.push(p);return p.promise;}}};
   window.RTGMedia={camera(){const p=wacht();camera.push(p);return p.promise;}};
   window.geefStream=function(i){const track={gestopt:false,stop(){this.gestopt=true}};const stream=new MediaStream();stream.getTracks=()=>[track];stromen[i]={track,stream};camera[i].resolve(stream);};
   </script><script src="/scanner.js"></script><script src="/paneel.js"></script><script>
   window.stand=RTGGeld.standen[0];window.monteer=function(){host.innerHTML=stand.html;document.querySelector('#rcCam').play=()=>Promise.resolve();stand.start();};monteer();
   </script>`);
 });
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));
 try{
  browser=await pw.chromium.launch(h.browserOpties(pw));const p=await browser.newPage(),fouten=[];h.letOpFouten(p,fouten);
  await p.goto('http://127.0.0.1:'+srv.address().port);
  // Stop vóór het scanpakket geladen is: geen cameravraag meer starten.
  await p.locator('#rcCamAan').click();await p.locator('#rcCamUit').click();
  await p.evaluate(async()=>{laden[0].resolve();await new Promise(r=>setTimeout(r,0));});
  assert.equal(await p.evaluate(()=>camera.length),0);
  // Een antwoord uit de verlaten stand raakt het nieuwe paneel niet.
  await p.locator('#rcCamAan').click();await p.evaluate(()=>{stand.stop();monteer();});
  await p.evaluate(async()=>{laden[1].reject(new Error('oud laadantwoord'));await new Promise(r=>setTimeout(r,0));});
  assert.equal(await p.locator('#rcUit').textContent(),'');assert.equal(await p.locator('#rcCamAan').isVisible(),true);
  // Stop tijdens toestemming, begin opnieuw, geef de oude toestemming later.
  await p.locator('#rcCamAan').click();await p.evaluate(()=>laden[2].resolve());await p.waitForFunction(()=>camera.length===1);
  await p.locator('#rcCamUit').click();await p.locator('#rcCamAan').click();await p.evaluate(()=>laden[3].resolve());await p.waitForFunction(()=>camera.length===2);
  await p.evaluate(()=>geefStream(1));await p.waitForFunction(()=>document.querySelector('#rcCam').srcObject===stromen[1].stream);
  await p.evaluate(()=>geefStream(0));await p.waitForFunction(()=>stromen[0].track.gestopt);
  assert.equal(await p.evaluate(()=>stromen[1].track.gestopt),false);
  assert.equal(await p.evaluate(()=>document.querySelector('#rcCam').srcObject===stromen[1].stream),true);
  await p.locator('#rcCamUit').click();assert.equal(await p.evaluate(()=>stromen[1].track.gestopt),true);
  assert.equal(await p.evaluate(()=>document.querySelector('#rcCam').srcObject),null);
  // Een actuele weigering blijft zichtbaar en een nieuwe poging blijft mogelijk.
  await p.locator('#rcCamAan').click();await p.evaluate(()=>laden[4].resolve());await p.waitForFunction(()=>camera.length===3);
  await p.evaluate(()=>camera[2].reject({rtg:{kort:'Camera geweigerd.'}}));await p.getByText('Camera geweigerd.',{exact:true}).waitFor();
  assert.equal(await p.locator('#rcCamAan').isVisible(),true);assert.equal(await p.locator('#rcCamUit').isVisible(),false);
  await p.locator('#rcCamAan').click();await p.evaluate(()=>laden[5].resolve());await p.waitForFunction(()=>camera.length===4);
  await p.evaluate(()=>geefStream(3));await p.waitForFunction(()=>document.querySelector('#rcCam').srcObject===stromen[3].stream);
  await p.evaluate(()=>{stand.stop();host.textContent='Andere stand';});assert.equal(await p.evaluate(()=>stromen[3].track.gestopt),true);
  assert.deepEqual(fouten,[]);
 }finally{if(browser)await browser.close();await new Promise(r=>srv.close(r));}
});
