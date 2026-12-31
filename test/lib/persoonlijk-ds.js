/* Gedeelde visuele proef voor Doelen en Gedachtenboek; de domeinketens blijven in hun schermtoets. */
'use strict';
const assert=require('node:assert/strict');
const {alleenDs,geenOverloop,beeld}=require('./ds-toets');
const {edgeActies}=require('../helper');
const {sluitEdge}=require('../edge-weergave-helper');
async function openActie(page,naam){
 await page.waitForSelector('.ds-edge__balk',{state:'attached'});
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 if(await page.locator('.ds-edge__ontvouw').isVisible())await page.locator('.ds-edge__ontvouw').click();
 await edgeActies(page);
 await page.locator('#dsEdgeBlad').getByRole('button',{name:naam,exact:true}).click();
}
async function weergaven(page,naam,dsOpties){
 for(const width of [390,820,1440]){
  await page.setViewportSize({width,height:900});const kleuren=new Set();
  for(const mode of ['licht','donker','bordeaux']){
   await page.evaluate(m=>RTGDs.weergave.zet(m),mode);
   kleuren.add(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor));
   await geenOverloop(page);
   await beeld(page,naam+'-taak-'+width+'-'+mode);
  }
  assert.equal(kleuren.size,3);
  await page.evaluate(()=>scrollTo(0,0));
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  if(await page.locator('.ds-edge__ontvouw').isVisible())await page.locator('.ds-edge__ontvouw').click();
  await beeld(page,naam+'-'+width);
  await sluitEdge(page);
 }
 await page.evaluate(()=>document.documentElement.dir='rtl');await geenOverloop(page);
 await page.evaluate(()=>document.documentElement.dir='ltr');
 assert.equal(await page.locator('.ds-edge__balk').count(),1);
 await alleenDs(page,dsOpties);
}
module.exports={openActie,weergaven};
