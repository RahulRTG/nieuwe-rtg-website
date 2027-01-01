/* De echte Edge-stijl reserveert alleen ruimte op de documentvloer.
   Browserproef voor tonen, verbergen, verwijderen en opnieuw monteren. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const pw=laadPlaywright();
test('Edge-focusruimte volgt de zichtbare deur en laat interne scrollers vrij',{skip:geenBrowser(pw)},async()=>{
 const browser=await pw.chromium.launch(browserOpties(pw));
 try{
  const page=await browser.newPage(),fouten=[];letOpFouten(page,fouten);
  await page.setContent('<!doctype html><html><head><style>:root{--ds-edge-hoogte:60px;--ds-ruimte-3:12px}#intern{height:100px;overflow:auto;scroll-padding-block-end:17px}</style></head><body><main id="intern"><div style="height:400px">Inhoud</div></main></body></html>');
  await page.addStyleTag({path:path.join(__dirname,'../public/ds/componenten/edge.css')});
  async function meet(verwacht){
   const waarden=await page.evaluate(()=>({document:getComputedStyle(document.documentElement).scrollPaddingBlockEnd,intern:getComputedStyle(document.getElementById('intern')).scrollPaddingBlockEnd}));
   assert.equal(waarden.document,verwacht);assert.equal(waarden.intern,'17px');
  }
  await meet('auto');
  await page.evaluate(()=>document.documentElement.classList.add('ds-edge-aan'));await meet('0px');
  async function monteer(){await page.evaluate(()=>{const edge=document.createElement('aside');edge.className='ds-edge';edge.id='edge';document.body.appendChild(edge);});}
  await monteer();await meet('84px');
  await page.evaluate(()=>document.getElementById('edge').hidden=true);await meet('0px');
  await page.evaluate(()=>document.getElementById('edge').hidden=false);await meet('84px');
  await page.evaluate(()=>document.getElementById('edge').remove());await meet('0px');
  await monteer();await meet('84px');
  assert.deepEqual(fouten,[]);
 }finally{await browser.close();}
});
