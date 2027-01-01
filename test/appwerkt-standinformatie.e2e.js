/* Een data-stand kan een status beschrijven. Alleen echte bediening mag
   worden aangetikt: nooit een container die toevallig een knop omvat. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http');
const h=require('./helper'),{bedien,volledigeBediening}=require('../scripts/appwerkt');
const pw=h.laadPlaywright();
test('APPWERKT onderscheidt standinformatie van bediening zonder dubbele mutatie',{skip:h.geenBrowser(pw),timeout:90000},async()=>{
 let browser;const hits=[];
 const srv=http.createServer((req,res)=>{
  if(req.url.startsWith('/actie/')){hits.push(req.url);res.end('{}');return;}
  res.setHeader('content-type','text/html');
  res.end(`<!doctype html><body data-ds-ready="true"><main>
   <span id="verbinding" data-stand="aan">LIVE</span><p id="status" data-stand="actief">Lidmaatschap actief</p>
   <div id="paneel" data-stand="overzicht" style="width:220px;height:60px">
    <button id="een" style="width:100%;height:100%" onclick="actie('een')">Eenmalige actie</button></div>
   <button id="twee" data-stand="betalen" onclick="actie('twee')">Andere actie</button>
   <div id="drie" role="button" data-stand="meer" tabindex="0" onclick="actie('drie')">Eigen bediening</div>
   <div id="vier" role="tab" data-stand="vooruit" onclick="actie('vier')">Tab</div>
   <span id="vijf" data-stand="details" tabindex="0" onclick="actie('vijf')">Focusbare bediening</span>
   <button id="defect" onclick="throw new Error('echte bedieningsfout')">Defecte actie</button>
   </main><script>function actie(naam){fetch('/actie/'+naam,{method:'POST'})}</script>`);
 });
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));
 try{
  browser=await pw.chromium.launch(h.browserOpties(pw));const ctx=await browser.newContext();
  const uit=await bedien(ctx,'http://127.0.0.1:'+srv.address().port,'/apps/standen.html');
  assert.equal(uit.gevonden,6,JSON.stringify(uit));assert.equal(uit.geklikt,6);
  assert.equal(volledigeBediening(uit),true);assert.deepEqual(uit.onaangeraakt,[]);
  assert.equal(hits.filter(x=>x==='/actie/een').length,1,'de paneelcontainer mag de onderliggende mutatie niet extra activeren');
  for(const naam of ['twee','drie','vier','vijf'])assert.ok(hits.includes('/actie/'+naam),'echte bediening blijft meetellen: '+naam);
  assert.ok(uit.crash.some(x=>x.includes('echte bedieningsfout')),'echte defecten blijven zichtbaar');
  assert.ok(!uit.aangeraakt.some(x=>/LIVE|Lidmaatschap actief/.test(x)));
  await ctx.close();
 }finally{if(browser)await browser.close();await new Promise(r=>srv.close(r));}
});
