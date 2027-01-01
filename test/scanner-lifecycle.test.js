'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../public/shared/scanner.js'),'utf8');
const uitgesteld=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject};};
function omgeving(){
 const vragen=[],plays=[],timers=new Set(),codes=[],fouten=[];let stops=0;
 const video={muted:false,srcObject:null,videoWidth:1,videoHeight:1,setAttribute(){},play(){const p=uitgesteld();plays.push(p);return p.promise;}};
 const world={RTGMedia:{camera(){const p=uitgesteld();vragen.push(p);return p.promise;}},setTimeout(fn){const t={fn};timers.add(t);return t;},clearTimeout(t){timers.delete(t);},Date,Uint8Array};
 vm.runInNewContext(source,world);const s=new world.RTGScanner.Scanner({video,onCode:c=>codes.push(c),onFout:e=>fouten.push(e)});
 s._lus=function(){this._timer=world.setTimeout(()=>{},1);};
 const stream=()=>({getTracks:()=>[{stop(){stops++;}}]});
 return {s,world,video,vragen,plays,timers,codes,fouten,stream,stops:()=>stops};
}
const tick=()=>new Promise(r=>setImmediate(r));
test('Stop tijdens cameratoegang geeft een late stream vrij zonder video of scanlus',async()=>{
 const o=omgeving(),p=o.s.start();await tick();o.s.stop();o.vragen[0].resolve(o.stream());await tick();
 assert.equal(o.stops(),1);assert.equal(o.plays.length,0);assert.equal(o.video.srcObject,null);assert.equal(o.s.actief,false);assert.equal(o.timers.size,0);
});
test('Stop tijdens video.play verhindert een late scanlus',async()=>{
 const o=omgeving(),p=o.s.start();await tick();o.vragen[0].resolve(o.stream());await tick();o.s.stop();o.plays[0].resolve();await p;
 assert.equal(o.stops(),1);assert.equal(o.s.actief,false);assert.equal(o.timers.size,0);assert.equal(o.video.srcObject,null);
});
test('Dubbele start deelt één aanvraag; een oude weigering stopt de nieuwe start niet',async()=>{
 const o=omgeving(),oud=o.s.start();assert.equal(o.s.start(),oud);await tick();assert.equal(o.vragen.length,1);
 o.s.stop();const nieuw=o.s.start();await tick();o.vragen[1].resolve(o.stream());await tick();o.plays[0].resolve();await nieuw;
 o.vragen[0].reject(new Error('oude weigering'));await oud;
 assert.equal(o.s.actief,true);assert.equal(o.stops(),0);assert.equal(o.timers.size,1);o.s.stop();assert.equal(o.stops(),1);
});
test('Actuele afspeelfout sluit de stream en blijft een fout',async()=>{
 const o=omgeving(),p=o.s.start();await tick();o.vragen[0].resolve(o.stream());await tick();o.plays[0].reject(new Error('afspelen mislukt'));
 await assert.rejects(p,/afspelen mislukt/);assert.equal(o.stops(),1);assert.equal(o.video.srcObject,null);assert.equal(o.s.actief,false);
});
for(const fout of [false,true])test('Een oude detectie na herstart geeft geen '+(fout?'fout':'code of extra timer')+' door',async()=>{
 const o=omgeving(),detecties=[];
 o.world.BarcodeDetector=function(){this.detect=()=>{const p=uitgesteld();detecties.push(p);return p.promise;};};
 delete o.s._lus;
 async function start(i){const p=o.s.start();await tick();o.vragen[i].resolve(o.stream());await tick();o.plays[i].resolve();await p;}
 await start(0);o.s.stop();await start(1);
 if(fout)detecties[0].reject(new Error('oude detectiefout'));else detecties[0].resolve([{rawValue:'oud',format:'qr_code'}]);
 await tick();assert.equal(o.codes.length,0);assert.equal(o.fouten.length,0);assert.equal(o.timers.size,0);
 detecties[1].resolve([{rawValue:'nieuw',format:'qr_code'}]);await tick();
 assert.equal(o.codes.length,1);assert.equal(o.codes[0].tekst,'nieuw');assert.equal(o.timers.size,1);o.s.stop();assert.equal(o.timers.size,0);
});
