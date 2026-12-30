'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{webcrypto}=require('node:crypto');
const H=require('../public/apps/reisboek-herstel');
function omgeving(){const m=new Map(),storage={getItem:k=>m.get(k)||null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};storage.setItem('rtg_member_token','sessie-a');return{m,win:{localStorage:storage,sessionStorage:storage,crypto:webcrypto}};}
const t={id:'reis-1',soort:'item',lijst:'programma',verzoek:'rb-'+'a'.repeat(32),waarden:{tekst:'privé'},submitted:{naam:'geheim'},token:'credential'};
test('herstel bewaart uitsluitend verwijzingen en wist alleen het afgeronde werkstuk',async()=>{
 const {m,win}=omgeving(),g=H.maak(win,'sessie-a');await g.klaar;g.bewaar(t);g.bewaar({id:'reis-2',soort:'reis-weg'});
 const raw=m.get(H.PREFIX);for(const tekst of ['privé','geheim','credential','sessie-a'])assert.ok(!raw.includes(tekst));
 assert.deepEqual(await H.maak(win,'sessie-a').klaar,[H.schoon(t),{id:'reis-2',soort:'reis-weg'}]);
 g.verwijder('reis-1');assert.deepEqual(await H.maak(win,'sessie-a').klaar,[{id:'reis-2',soort:'reis-weg'}]);g.verwijder('reis-2');assert.equal(m.has(H.PREFIX),false);
});
test('accountwisseling en werkvensters delen geen herstelverwijzingen',async()=>{
 const {win,m}=omgeving();win.frameElement={dataset:{widgetInstanceScope:'widget-een'}};const a=H.maak(win,'sessie-a');await a.klaar;a.bewaar(t);
 win.frameElement.dataset.widgetInstanceScope='widget-twee';assert.deepEqual(await H.maak(win,'sessie-a').klaar,[]);
 win.frameElement.dataset.widgetInstanceScope='widget-een';win.localStorage.setItem('rtg_member_token','sessie-b');assert.throws(()=>a.bewaar(t));
 assert.deepEqual(await H.maak(win,'sessie-b').klaar,[]);assert.equal(m.has(H.PREFIX+':widget-een'),false);
});
test('beschadigde of onleesbare opslag blijft geblokkeerd',async()=>{
 const {win,m}=omgeving();const a=H.maak(win,'sessie-a');await a.klaar;a.bewaar(t);const box=JSON.parse(m.get(H.PREFIX));
 for(const raw of ['{',JSON.stringify({...box,rows:[t,t]}),JSON.stringify({...box,rows:[{...t,lijst:'vreemd'}]})]){
  m.set(H.PREFIX,raw);const b=H.maak(win,'sessie-a');assert.deepEqual(await b.klaar,[]);assert.ok(b.fout());assert.throws(()=>b.bewaar(t));assert.equal(m.get(H.PREFIX),raw);
 }
 win.sessionStorage={getItem(){throw Error('geweigerd')}};const b=H.maak(win,'sessie-a');await b.klaar;assert.ok(b.fout());assert.throws(()=>b.bewaar(t));
});
test('verwijzingen zijn begrensd; opslagfalen verdringt geen eerdere bewerkingen',async()=>{
 const {win,m}=omgeving(),g=H.maak(win,'sessie-a');await g.klaar;
 for(let i=0;i<H.MAX;i++)g.bewaar({id:'reis-'+i,soort:'reis-weg'});
 const raw=m.get(H.PREFIX);assert.throws(()=>g.bewaar({id:'reis-extra',soort:'reis-weg'}));assert.equal(m.get(H.PREFIX),raw);
 for(const r of [{...t,verzoek:'kort'},{...t,id:''},{id:'r',soort:'item-weg',lijst:'programma',item:''},{id:'r',soort:'nieuw',verzoek:t.verzoek}])assert.throws(()=>H.schoon(r));
 win.sessionStorage.setItem=()=>{throw Error('vol')};assert.throws(()=>g.bewaar(t));assert.equal(m.get(H.PREFIX),raw);
});
