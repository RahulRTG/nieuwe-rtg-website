/* Een expliciete weigering is alleen verklaard wanneer de gebruiker de
   echte reden ziet. De antwoordvorm mag dat zichtbaarheidsoordeel niet omzeilen. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http');
const h=require('./helper'),{bedien}=require('../scripts/appwerkt');
const pw=h.laadPlaywright();
for(const zichtbaar of [true,false])test('APPWERKT controleert '+(zichtbaar?'zichtbare':'verborgen')+' reden bij expliciete weigering',{skip:h.geenBrowser(pw),timeout:30000},async()=>{
 let browser;
 const zin='Voor welke functie wil je oefenen?';
 const srv=http.createServer((req,res)=>{
  if(req.url==='/api/proef'){res.writeHead(400,{'content-type':'application/json'});res.end(JSON.stringify({ok:false,reden:zin}));return;}
  res.setHeader('content-type','text/html');res.end(`<!doctype html><body data-ds-ready="true"><main>
   <button id="actie">Begin</button><p id="melding" ${zichtbaar?'':'hidden'}></p></main>
   <script>actie.onclick=async()=>{const r=await fetch('/api/proef',{method:'POST'});melding.textContent=(await r.json()).reden;}</script>`);
 });
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));
 try{
  browser=await pw.chromium.launch(h.browserOpties(pw));const ctx=await browser.newContext();
  const uit=await bedien(ctx,'http://127.0.0.1:'+srv.address().port,'/apps/weigering.html');
  assert.equal(uit.gevonden,1);assert.equal(uit.geklikt,1);assert.deepEqual(uit.crash,[]);
  assert.equal(uit.gezegd.some(x=>x.includes(zin)),zichtbaar,JSON.stringify(uit));
  assert.equal(uit.serverfout.length,zichtbaar?0:1,JSON.stringify(uit));
  if(!zichtbaar)assert.ok(uit.serverfout[0].includes('het scherm toonde de reden niet'));
  await ctx.close();
 }finally{if(browser)await browser.close();await new Promise(r=>srv.close(r));}
});
