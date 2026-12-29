'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'), vm=require('node:vm');
function wereld(header='no-store'){
 const handlers={}, entries=new Map(), origin='https://rtg.example';
 const sleutel=r=>typeof r==='string'?new URL(r,origin).href:r.url;
 const cache={put:async(r,v)=>entries.set(sleutel(r),v),delete:async r=>entries.delete(sleutel(r))};
 let offline=false;
 const context={URL,Request,Response,location:{origin},importScripts(){},
  self:{RTGPassAssets(){},addEventListener:(n,f)=>handlers[n]=f},
  caches:{open:async()=>cache,match:async r=>entries.get(sleutel(r))},
  fetch:async()=>{if(offline)throw Error('offline');return new Response('SYNTHETISCH',{headers:{'cache-control':header}});}};
 vm.runInNewContext(fs.readFileSync('public/shared/sw-response-cache.js','utf8'),context);
 vm.runInNewContext(fs.readFileSync('public/sw.js','utf8'),context);
 const vraag=async(pad,headers)=>{
  let answer;handlers.fetch({request:new Request(origin+pad,{headers}),respondWith:p=>answer=p});
  const result=await answer;await new Promise(r=>setImmediate(r));return result;
 };
 return {entries,vraag,offline:()=>{offline=true;}};
}
for(const pad of ['/zorgdocument','/icons/prive.svg']) for(const header of ['no-store','private, max-age=60'])
 test('serviceworker bewaart geen '+header+' antwoord op '+pad,async()=>{
  const w=wereld(header);await w.vraag(pad);
  assert.equal(w.entries.size,0);
  w.offline();const r=await w.vraag(pad);
  assert.ok(!r || r.type==='error','geen persoonlijke inhoud als offline vangnet');
 });
test('een Authorization-verzoek passeert nooit de gedeelde offline cache',async()=>{
 const w=wereld('public, max-age=60');
 assert.equal(await w.vraag('/zorgdocument',{Authorization:'Bearer synthetisch'}),undefined);
 assert.equal(w.entries.size,0);
});
test('een no-store antwoord verwijdert een eerder bewaarde kopie',async()=>{
 const w=wereld();w.entries.set('https://rtg.example/zorgdocument',new Response('OUDE-SYNTHETISCHE-INHOUD'));
 await w.vraag('/zorgdocument');assert.equal(w.entries.size,0);
});
test('een openbaar interfacebestand blijft offline beschikbaar',async()=>{
 const w=wereld('public, max-age=60');await w.vraag('/shared/test.js');w.offline();
 assert.equal(await (await w.vraag('/shared/test.js')).text(),'SYNTHETISCH');
});
