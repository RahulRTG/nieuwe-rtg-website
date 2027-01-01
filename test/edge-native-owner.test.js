/* Alle vijf native adapters weigeren een achtergebleven API-object op een
   ander eigenaarpad. Open werk blijft behouden en vervolgbediening blokkeert.
   De gerichte mutatiemotor controleert dat deze eigenaargrens werkelijk faalt. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
test('alle native adapters weigeren checkpoint en vervolgactie na navigatie naar een andere eigenaar',async()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const specs=[['notities','notities','RTGNotities','notities:bord:v1'],['vertaler','vertaler','RTGVertaler','vertaler:werk:v1'],
  ['foundation-cv','foundation/cv','RTGFoundationCV','foundation-cv:werk:v1'],['foundation-budget','foundation/budget','RTGFoundationBudget','foundation-budget:werk:v1'],
  ['foundation-presenteren','foundation/presenteren','RTGFoundationPresenteren','foundation-presenteren:werk:v1']];
 for(const [id,path,api,receipt] of specs){
  let frame,clicks=0,reads=0,removed=0;
  const R={sessie:()=> 'eigen-account'},document={createElement(){
   frame={contentWindow:{location:{pathname:'/apps/'+path+'.html'},[api]:{edgeCheckpoint(){reads++;return {saved:true,id:receipt};}}},
    contentDocument:{getElementById:()=>({disabled:false,click(){clicks++;}})},remove(){removed++;}};return frame;
  }};
  vm.runInNewContext(fs.readFileSync('public/ds/edge-notities.js','utf8'),{window:{RTGDs:R,addEventListener(){},removeEventListener(){}},document,setTimeout,clearTimeout});
  const surface={appendChild(){},querySelector:()=>frame},adapter=R.edgeAansluitingen[id],instance=adapter.create(surface);
  const opening=instance.resume();frame.onload();await opening;
  assert.equal(instance.checkpoint().saved,true,id);reads=0;
  frame.contentWindow.location.pathname='/apps/andere-eigenaar.html';
  assert.equal(adapter.checkpoint(frame).saved,false,'andere eigenaar mag geen checkpoint bevestigen: '+id);
  assert.throws(()=>instance.checkpoint(),/open werk/,id);
  assert.throws(()=>instance.suspend(),/open werk/,id);
  adapter.open(surface,'newList');
  assert.equal(reads,0,'vreemde eigenaar mag geen checkpoint bevestigen');assert.equal(clicks,0);assert.equal(removed,0,'onbekend werk blijft behouden');
  frame.contentWindow.location.pathname='/apps/'+path+'.html';
  assert.equal(instance.checkpoint().saved,true);adapter.open(surface,'newList');assert.equal(clicks,id==='notities'?1:0);
  assert.equal(instance.suspend().ok,true);assert.equal(removed,1);instance.dispose();
 }
});
