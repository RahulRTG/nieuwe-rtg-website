/* Native DS-werkruimte: behoud van frames, indelingen en zoekbediening. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser}=require('./helper');
const {alleenDs,geenOverloop,beeld}=require('./lib/ds-toets');
const pw=laadPlaywright(),skip=geenBrowser(pw);let srv,browser;
test.before(async()=>{if(skip)return;srv=await startServer({env:{RTG_AI_UIT:'1'}});browser=await pw.chromium.launch(browserOpties(pw));});
test.after(async()=>{if(browser)await browser.close();if(srv)await stop(srv.child);});
for(const width of [1440,390])test('Werkruimte: bestaande apps, focus en bewaarde indeling op '+width,{skip,timeout:90000},async()=>{
 const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
 await ctx.addInitScript(()=>{localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');});
 const p=await ctx.newPage(),errors=[];require('./helper').letOpFouten(p,errors);
 try{
  await p.goto(srv.base+'/apps/werkruimte.html');await p.locator('.ds-edge__balk').waitFor({state:'attached'});await p.locator('.rtg-surface').first().waitFor({state:'attached'});
  await alleenDs(p);await geenOverloop(p);assert.equal(await p.locator('.ds-edge__balk').count(),1);
  assert.equal(await p.locator('.rtg-surface:visible').count(),width<900?1:2);
  await p.locator('.rtg-surface iframe').first().evaluate(f=>f.dataset.testIdentiteit='bewaard');
  await p.locator('#ruimteIndeling').selectOption('1');await p.waitForFunction(()=>document.querySelectorAll('.rtg-surface:not([hidden])').length===1);
  await p.locator('#ruimteIndeling').selectOption('2');assert.equal(await p.locator('.rtg-surface iframe').first().getAttribute('data-test-identiteit'),'bewaard');
  if(width>=900){
   const panes=p.locator('.rtg-surface:not([hidden])'),first=panes.nth(0),second=panes.nth(1);
   const before=await first.boundingBox(),target=await second.locator('.rtg-handle .naam').boundingBox(),handle=await first.locator('.rtg-handle .naam').boundingBox();
   await p.mouse.move(handle.x+10,handle.y+10);await p.mouse.down();await p.mouse.move(target.x+10,target.y+10,{steps:8});await p.mouse.up();
   assert.ok((await first.boundingBox()).x>before.x,'slepen verwisselt de bestaande vensters');
   assert.equal(await first.locator('iframe').getAttribute('data-test-identiteit'),'bewaard','slepen maakt geen nieuw frame');
  }
  await p.locator('#zoek').click();await p.locator('#paletIn').fill('Reizen');await p.keyboard.press('Enter');assert.equal(await p.locator('#palet').isVisible(),false);assert.equal(await p.locator('#zoek').evaluate(e=>e===document.activeElement),true);
  await p.locator('#zoek').click();await p.keyboard.press('Escape');assert.equal(await p.locator('#palet').isVisible(),false);
  p.once('dialog',d=>d.accept('Mijn proefkamer'));await p.locator('#bewaar').click();await p.locator('[data-ruimte="Mijn proefkamer"]').waitFor();
  await p.locator('[data-ruimte="Mijn proefkamer"]').click();assert.ok(await p.locator('.rtg-surface').count()>0);
  await p.evaluate(()=>document.documentElement.dir='rtl');await geenOverloop(p);await p.evaluate(()=>document.documentElement.dir='ltr');
  await beeld(p,'werkruimte-'+width);assert.deepEqual(errors,[]);
 }catch(e){await p.screenshot({path:'.review/werkruimte-fout-'+width+'.png'});throw e;}finally{await ctx.close();}
});
