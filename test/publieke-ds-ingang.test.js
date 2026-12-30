'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {dsBereik,scriptLaadAnalyse}=require('../scripts/ontwerpsysteem');
const root=path.join(__dirname,'..'),blad='public/ds/rtg-ds.css';
test('publieke DS-root volgt het echte documentpad, inclusief Pages en queryversie',()=>{
 for(const [bron,href] of [['index.html','./public/ds/rtg-ds.css'],['explore/index.html','../public/ds/rtg-ds.css'],['public/site/werelden/workos.html','../../ds/rtg-ds.css?v=1'],['public/apps/agenda.html','/ds/rtg-ds.css']]){
  assert.deepEqual(dsBereik('<html data-ds><link rel="stylesheet" href="'+href+'">',[blad],path.join(root,bron)),{ds:true,dsDeel:false},bron);
 }
});
test('losse componenten, verkeerde basis, externe kopie en inerte vermeldingen zijn geen DS-root',()=>{
 const bron=path.join(root,'public/site/werelden/workos.html');
 for(const html of [
  '<link rel="stylesheet" href="../../ds/componenten/edge.css">',
  '<link rel="stylesheet" href="../ds/rtg-ds.css">',
  '<link rel="stylesheet" href="https://example.test/ds/rtg-ds.css">',
  '<link rel="preload" as="style" href="/ds/rtg-ds.css">',
  '<link rel="stylesheet" disabled href="/ds/rtg-ds.css">',
  '<!-- <link rel="stylesheet" href="/ds/rtg-ds.css"> -->',
  '<script>const text=\'<link rel="stylesheet" href="/ds/rtg-ds.css">\';</script>',
  '<base href="https://example.test/"><link rel="stylesheet" href="/ds/rtg-ds.css">'
 ])assert.deepEqual(dsBereik(html,[blad],bron),{ds:false,dsDeel:true},html);
});
test('publieke zoek-, beeld- en oefenowners hebben een herleidbare laadgraaf zonder vrijstelling',()=>{
 for(const naam of ['start/experience-command','explore','world-demo','world-cinematic','travel-conversation','travel-cinematic','travel-demo']){
  const bron=fs.readFileSync(path.join(root,'public/site',naam+'.js'),'utf8'),resultaat=scriptLaadAnalyse(bron,{ds:true});
  assert.deepEqual(resultaat.onzeker,[],naam);assert.equal(resultaat.injecties,0,naam);
 }
});
test('bestaande beeld- en linkdoelen vereisen een directe native typeguard',()=>{
 for(const [type,prop] of [['HTMLImageElement','src'],['HTMLAnchorElement','href']]){
  const setter=`function zet(doel,waarde){if(!(doel instanceof ${type}))return;doel.${prop}=waarde;}`;
  assert.deepEqual(scriptLaadAnalyse(setter,{ds:true}).onzeker,[]);
  for(const onveilig of [
   setter.replace(`if(!(doel instanceof ${type}))return;`,''),
   setter.replace(type,'HTMLLinkElement'),
   setter.replace(`doel.${prop}=waarde;`,`wijzig(doel);doel.${prop}=waarde;`),
   setter.replace('return;','return herstel(doel);'),
   `function buiten(${type}){${setter}}`,
   `${type}=eigenType;${setter}`,
   `Object.defineProperty(${type}.prototype,'${prop}',{set:laad});${setter}`
  ])assert.ok(scriptLaadAnalyse(onveilig,{ds:true}).onzeker.length,onveilig);
 }
});
test('publieke doelhelpers behouden node-identiteit en weigeren andere elementtypen',()=>{
 const vm=require('node:vm');class HTMLImageElement{}class HTMLAnchorElement{};
 const window={};vm.runInNewContext(fs.readFileSync(path.join(root,'public/site/dom-targets.js'),'utf8'),{window,HTMLImageElement,HTMLAnchorElement});
 const image=new HTMLImageElement(),link=new HTMLAnchorElement(),wrong={};
 window.RTGPublicTargets.image(image,'/foto.webp');window.RTGPublicTargets.link(link,'/apps/app.html');
 assert.equal(image.src,'/foto.webp');assert.equal(link.href,'/apps/app.html');
 window.RTGPublicTargets.image(wrong,'/x.css');window.RTGPublicTargets.link(wrong,'/x.css');assert.deepEqual(wrong,{});
 assert.equal(Object.isFrozen(window.RTGPublicTargets),true);
});
