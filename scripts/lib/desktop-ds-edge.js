/* De gesloten DS-ingang is de lippenknop. Meet de echte ingang en behoud
   dezelfde owner bij openen/sluiten; statische DS-voorbeelden houden hun balk. */
'use strict';
module.exports=async function(page,row){
 // Deze twee hulpbronnen laten de merkgebonden schil bewust weg.
 if(['/apps/foundation/onveilig.html','/apps/foundation/wegwijzer.html'].includes(row.route)){
  await page.locator('#rtg-uitstap').waitFor();
  row.neutralHelp=await page.evaluate(()=>{
   const b=document.getElementById('rtg-uitstap'),r=b.getBoundingClientRect();
   return document.body.classList.contains('ds-hulpruimte')&&document.title==='Wegwijzer'&&
    !document.querySelector('.ds-edge,.rtg-edge-chrome')&&!!document.querySelector('main h1')&&
    r.width>=44&&r.height>=44&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1&&
    b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
  });
  return row.neutralHelp?[]:['invalid-neutral-help-screen'];
 }
 await page.waitForFunction(()=>{
  const shown=s=>[...document.querySelectorAll(s)].some(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden');
  return shown('.ds-edge__ontvouw,.ds-edge__balk,.ds-foundation-toegang');
 },null,{timeout:12000});
 if(await page.locator('.ds-foundation-toegang:visible').count()){row.edgeBlockedByAccess=true;return [];}
 const door=page.locator('.ds-edge__ontvouw:visible');
 if(!await door.count())return [];
 const state=()=>page.evaluate(()=>{
  const b=document.querySelector('.ds-edge__ontvouw'),r=b.getBoundingClientRect();
  return {count:document.querySelectorAll('.ds-edge').length,name:b.getAttribute('aria-label'),expanded:b.getAttribute('aria-expanded'),
   reachable:r.width>=44&&r.height>=44&&r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1&&b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),
   stand:document.querySelector('.ds-edge').dataset.dsEdgeStand};
 });
 row.edgeClosed=await state();const errors=[];
 if(row.edgeClosed.count!==1||!row.edgeClosed.name||!row.edgeClosed.reachable||row.edgeClosed.expanded!=='false')errors.push('invalid-closed-ds-edge');
 if(errors.length)return errors;
 const owner=await page.locator('.ds-edge').elementHandle();
 await door.click();
 await page.locator('.ds-edgewerk:visible').waitFor();
 row.edgeOpened=await page.locator('.ds-edge').getAttribute('data-ds-edge-stand');
 if(row.edgeOpened!=='balk')errors.push('ds-edge-did-not-open');
 await page.getByRole('button',{name:'Klap de Edge in',exact:true}).click();
 row.edgeRestored=await state();
 if(!await owner.evaluate(e=>e===document.querySelector('.ds-edge'))||row.edgeRestored.stand!=='gesloten'||!row.edgeRestored.reachable)errors.push('ds-edge-not-restored');
 await owner.dispose();return errors;
};
