/* Een eigen navigatielink naar een paneel is bediening, geen uitgaande reis.
   Gelijke labels blijven onderscheiden; andere documenten, queries en hosts
   mogen deze meetroute niet verruimen. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http');
const h=require('./helper'),{bedien,volledigeBediening}=require('../scripts/appwerkt');
const pw=h.laadPlaywright(),skip=h.geenBrowser(pw);
for(const kapot of [false,true])test('hashnavigatie ontdekt paneelacties'+(kapot?' en bewaart hun fout':''),{skip,timeout:60000},async()=>{
 let browser;const hits=[],query=kapot?'?mode=1':'';
 const srv=http.createServer((req,res)=>{
  hits.push(req.url);res.setHeader('content-type','text/html');
  const een=kapot?'http://'+req.headers.host+'/apps/a.html'+query+'#een':'/apps/a.html#een';
  const twee=kapot?'./a.html'+query+'#twee':'#twee';
  res.end(`<!doctype html><title>Paneelproef</title><main><nav>
    <a href="${een}">Paneel</a><a href="${twee}">Paneel</a>
    <a href="/apps/ander.html#een">Ander document</a><a href="?ander=1#een">Andere query</a>
    <a href="https://example.invalid/apps/a.html#een">Andere host</a>
    <a href="#een" target="_blank">Nieuw venster</a><a href="#een" download>Download</a>
    <a href="#">Leeg</a></nav><section id="een" hidden><button id="actieEen">Eerste actie</button></section>
    <section id="twee" hidden><button id="actieTwee">Tweede actie</button></section></main>
    <script>function toon(){document.querySelectorAll('section').forEach(e=>e.hidden='#'+e.id!==location.hash);}
    addEventListener('hashchange',toon);toon();
    actieEen.onclick=()=>{${kapot?'throw new Error("paneeldefect")':'document.body.dataset.een="gedaan"'}};
    actieTwee.onclick=()=>{document.body.dataset.twee='gedaan'};</script>`);
 });
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+srv.address().port;
 try{
  browser=await pw.chromium.launch(h.browserOpties(pw));const ctx=await browser.newContext({serviceWorkers:'block'});
  const uit=await bedien(ctx,base,'/apps/a.html'+query);
  assert.equal(uit.gevonden,4,JSON.stringify(uit));assert.equal(uit.geklikt,4);
  assert.equal(volledigeBediening(uit),true);assert.deepEqual(uit.onaangeraakt,[]);
  assert.equal(uit.aangeraakt.filter(x=>x==='Paneel').length,2,'gelijke labels met verschillende doelen blijven apart');
  assert.equal(uit.crash.some(x=>x.includes('paneeldefect')),kapot,'een geopende defecte paneelactie blijft rood');
  assert.deepEqual([...new Set(hits)],['/apps/a.html'+query],'geen uitgaande route of query bezocht');
  await ctx.close();
 }finally{if(browser)await browser.close();await new Promise(r=>srv.close(r));}
});
