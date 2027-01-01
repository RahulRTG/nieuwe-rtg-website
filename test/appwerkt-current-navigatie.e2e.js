/* aria-current is de bestaande navigatiesemantiek van Geld. De meter moet
   daarmee naar eerder geziene paneelacties terug kunnen keren. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http');
const h=require('./helper'),{bedien,volledigeBediening}=require('../scripts/appwerkt');
const pw=h.laadPlaywright();
for(const nav of ['nav','div role="navigation"'])test('APPWERKT heropent aria-current-panelen via '+nav,{skip:h.geenBrowser(pw),timeout:90000},async()=>{
 let browser,mutaties=0;
 const srv=http.createServer((req,res)=>{
  if(req.url==='/mutatie'){mutaties++;res.end('{}');return;}
  res.setHeader('content-type','text/html');
  res.end(`<!doctype html><main><${nav}><button id="een" aria-current="true">Eerste stand</button>
   <button id="twee" aria-current="false">Tweede stand</button></${nav.startsWith('nav')?'nav':'div'}>
   <section id="paneel"></section><button id="gewoneActie" aria-current="false">Eenmalige actie</button></main>
   <script>een.onclick=()=>{paneel.innerHTML='<button id="bewaar">Bewaren</button>';een.setAttribute('aria-current','true');twee.setAttribute('aria-current','false')};
   twee.onclick=()=>{paneel.innerHTML='<button id="vervolg">Andere actie</button>';twee.setAttribute('aria-current','true');een.setAttribute('aria-current','false')};
   gewoneActie.onclick=()=>fetch('/mutatie',{method:'POST'});</script>`);
 });
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));
 try{
  browser=await pw.chromium.launch(h.browserOpties(pw));const ctx=await browser.newContext();
  const uit=await bedien(ctx,'http://127.0.0.1:'+srv.address().port,'/apps/panelen.html');
  assert.equal(uit.gevonden,5);assert.equal(uit.geklikt,5,JSON.stringify(uit));
  assert.equal(volledigeBediening(uit),true);assert.deepEqual(uit.onaangeraakt,[]);
  assert.ok(uit.herhaaldAangeraakt.includes('Eerste stand'));
  assert.equal(mutaties,1,'aria-current buiten navigatie maakt een gewone actie niet herhaalbaar');
  assert.deepEqual(uit.crash.concat(uit.serverfout),[]);await ctx.close();
 }finally{if(browser)await browser.close();await new Promise(r=>srv.close(r));}
});
