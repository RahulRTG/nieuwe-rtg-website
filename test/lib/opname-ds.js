/* Een modale studio maakt Edge terecht inert; toets de laag zonder erdoorheen te klikken. */
'use strict';
const assert=require('node:assert/strict');
const {geenOverloop,alleenDs,beeld}=require('./ds-toets');
async function studioweergaven(page,naam){
 for(const width of [390,820,1440]){
  await page.setViewportSize({width,height:900});const kleuren=new Set();
  for(const mode of ['licht','donker','bordeaux']){
   await page.evaluate(m=>RTGDs.weergave.zet(m),mode);
   kleuren.add(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor));await geenOverloop(page);
  }
  assert.equal(kleuren.size,3);await beeld(page,naam+'-'+width);
 }
 await page.evaluate(()=>document.documentElement.dir='rtl');await geenOverloop(page);await page.evaluate(()=>document.documentElement.dir='ltr');
 assert.equal(await page.locator('.ds-edge__balk').count(),1);await alleenDs(page);
}
module.exports={studioweergaven};
