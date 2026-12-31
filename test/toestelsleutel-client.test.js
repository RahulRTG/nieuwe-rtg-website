'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {webcrypto}=require('node:crypto');
function fixture(fetcher){
 let pair,created=0,closed=0,writes=0;const calls=[];
 const crypto={getRandomValues:a=>webcrypto.getRandomValues(a),subtle:{
  generateKey(...args){created++;return webcrypto.subtle.generateKey(...args);},
  sign:(...args)=>webcrypto.subtle.sign(...args),exportKey:(...args)=>webcrypto.subtle.exportKey(...args)}};
 function request(value){const r={};queueMicrotask(()=>{r.result=value;r.onsuccess();});return r;}
 const indexedDB={open(){return request({close(){closed++;},transaction(){return {objectStore(){return {
  get(){return request(pair);},put(p){writes++;pair=p;return request(true);},delete(){pair=undefined;return request(true);}
 };}};}});}};
 const window={crypto,fetch:(...args)=>{calls.push(args);return fetcher?fetcher(...args):Promise.resolve({ok:true});}};
 vm.runInNewContext(fs.readFileSync('public/shared/toestelsleutel.js','utf8'),{window,crypto,indexedDB,Headers,TextEncoder,Uint8Array,btoa});
 return {window,calls,stats:()=>({created,closed,writes}),key:()=>pair};
}
test('een automatische preview maakt geen toestelsleutel en laat de server over toegang beslissen',async()=>{
 const denied={ok:false,status:403},f=fixture(()=>Promise.resolve(denied));
 assert.equal(await f.window.fetch('/api/pay/overzicht',{method:'POST',body:'{}'}),denied);
 assert.equal(f.calls.length,1);assert.equal(new Headers(f.calls[0][1].headers).has('RTG-Bezitsbewijs'),false);
 assert.deepEqual(f.stats(),{created:0,closed:1,writes:0});
});
test('expliciete toestelbinding maakt de sleutel; volgende verzoeken hergebruiken haar',async()=>{
 const f=fixture();const proof=await f.window.RTGToestel.bewijs('widget-client-test');
 assert.ok(proof.handtekening);assert.equal(f.key().privateKey.extractable,false);
 await f.window.fetch('/api/pay/overzicht',{method:'POST',body:'{}'});
 assert.equal(f.stats().created,1);assert.equal(f.stats().writes,1);assert.equal(f.stats().closed,3);
 assert.ok(new Headers(f.calls[0][1].headers).get('RTG-Bezitsbewijs'));
 await f.window.RTGToestel.vergeet();await f.window.fetch('/api/pay/overzicht',{method:'POST',body:'{}'});
 assert.equal(f.stats().created,1);assert.equal(new Headers(f.calls[1][1].headers).has('RTG-Bezitsbewijs'),false);
});
test('een mislukte ondertekende POST wordt niet door de bewijswrapper opnieuw verstuurd',async()=>{
 const failure=Error('network interrupted'),f=fixture(()=>Promise.reject(failure));
 await f.window.RTGToestel.bewijs('widget-client-test');
 await assert.rejects(f.window.fetch('/api/pay/overzicht',{method:'POST',body:'{}'}),e=>e===failure);
 assert.equal(f.calls.length,1);assert.ok(new Headers(f.calls[0][1].headers).has('RTG-Bezitsbewijs'));
});
