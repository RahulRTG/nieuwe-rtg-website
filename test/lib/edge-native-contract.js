'use strict';
const assert=require('node:assert/strict');
const {edgeKeuze}=require('../edge-weergave-helper');
exports.route=async function(page,route,screen){
 await page.setViewportSize(screen.maat);
 await page.goto(route.basis+route.pad,{waitUntil:'domcontentloaded'});
 const row={route:route.pad};const errors=await require('../../scripts/lib/desktop-ds-edge')(page,row);
 assert.deepEqual(errors,[],route.naam);
 const state=await page.evaluate(()=>({edges:document.querySelectorAll('.ds-edge').length,old:document.querySelectorAll('.rtg-edge-chrome,.rtg-adaptive-bar,.rtg-edge-top,.rtg-edge-side').length,world:document.body.dataset.rtgWorld}));
 assert.deepEqual(state,{edges:1,old:0,world:route.wereld},route.naam);
};
exports.work=async function(t,browser,base){
 for(const kind of ['gekozen','standaard','bewaard'])await t.test('DS Work: '+kind+' behoudt dichtheid bij wisselen en herladen',async()=>{
  const ctx=await browser.newContext({viewport:{width:1440,height:900}});
  await ctx.addInitScript(kind=>{localStorage.setItem('rtg_cookieinfo_v1','1');if(kind==='bewaard')localStorage.setItem('rtg.ds.dichtheid','compact');},kind);
  const p=await ctx.newPage();try{
   await p.goto(base+'/apps/werk.html#projecten');await p.locator('.ds-edge__ontvouw').waitFor();
   if(kind==='gekozen'){
    await p.getByRole('button',{name:'Open Edge',exact:true}).click();
    await edgeKeuze(p,'Informatiedichtheid','compact');
    await p.getByRole('button',{name:'Klap de Edge in',exact:true}).click();
   }
   const expected={density:kind==='standaard'?'gebalanceerd':'compact',stored:kind==='standaard'?null:'compact'};
   const state=()=>p.evaluate(()=>({density:document.documentElement.dataset.dsDichtheid||'gebalanceerd',stored:localStorage.getItem('rtg.ds.dichtheid')}));
   assert.deepEqual(await state(),expected);
   for(const hash of ['people','projecten']){
    await p.evaluate(hash=>{location.hash=hash;},hash);
    await p.waitForFunction(hash=>location.hash==='#'+hash,hash);
    assert.deepEqual(await state(),expected,'wissel bewaart geen nieuwe voorkeur');
   }
   await p.reload();await p.locator('.ds-edge__ontvouw').waitFor();assert.deepEqual(await state(),expected);
  }finally{await ctx.close();}
 });
};
