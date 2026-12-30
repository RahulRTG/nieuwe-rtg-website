/* De echte ledeningang, spellenkeuze, lokale puzzel en foutafhandeling na DS-migratie. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser}=require('./helper');
const {alleenDs,geenOverloop,beeld}=require('./lib/ds-toets');
const pw=laadPlaywright(),skip=geenBrowser(pw);let srv,browser,token;
test.before(async()=>{if(skip)return;srv=await startServer({env:{RTG_AI_UIT:'1'}});browser=await pw.chromium.launch(browserOpties(pw));const stamp=Date.now();const r=await fetch(srv.base+'/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Spelkamer proef',email:'spelkamer'+stamp+'@e.test',phone:'06'+String(stamp).slice(-8),password:'geheim123',geboortedatum:'1986-04-04',tier:'rtg'})});token=(await r.json()).token;assert.ok(token);});
test.after(async()=>{if(browser)await browser.close();if(srv)await stop(srv.child);});
for(const width of [1440,390])test('Spelkamer: echte lobby, toetsenbord, puzzel en storing op '+width,{skip,timeout:90000},async()=>{
 const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
 await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},token);
 const p=await ctx.newPage(),errors=[];require('./helper').letOpFouten(p,errors);
 try{
  await p.goto(srv.base+'/apps/spelen.html');await p.locator('.ds-edge__balk').waitFor({state:'attached'});await p.locator('#vLobby').waitFor();await alleenDs(p);await geenOverloop(p);
  assert.equal(await p.locator('#vLobby [data-spel]').count(),14);assert.equal(await p.locator('#vNieuw').isVisible(),false);assert.equal(await p.locator('#vSpel').isVisible(),false);
  const chess=p.getByRole('button',{name:'Schaken',exact:true});await chess.focus();await p.keyboard.press('Enter');await p.locator('#vNieuw').waitFor();assert.match(await p.locator('#nTitel').textContent(),/Schaken/);
  await p.locator('#vNieuw [data-terug]').click();await p.locator('#vLobby').waitFor();
  await p.getByRole('button',{name:'Sudoku',exact:true}).click();await p.locator('#vSudoku').waitFor();await p.locator('#suGrid button').first().waitFor();assert.equal(await p.locator('#suGrid button').count(),81);
  await geenOverloop(p);await beeld(p,'spelkamer-sudoku-'+width);
  await p.locator('#vSudoku [data-terug]').click();await p.locator('#vLobby').waitFor();
  for(const mode of ['licht','donker','bordeaux']){await p.evaluate(m=>RTGDs.weergave.zet(m),mode);await geenOverloop(p);}
  await p.evaluate(()=>{RTGDs.weergave.zet('licht');document.documentElement.dir='rtl';document.documentElement.style.fontSize='32px';});await geenOverloop(p);
  await p.evaluate(()=>{document.documentElement.dir='ltr';document.documentElement.style.fontSize='';});await beeld(p,'spelkamer-lobby-'+width);
  await p.route('**/api/member/spel/team-nieuw',r=>r.abort());await p.locator('#teamNaam').fill('Mijn proefteam');await p.locator('#teamMaak').click();
  await p.waitForFunction(()=>document.querySelector('#melding').textContent.length>0);assert.equal(await p.locator('#teams').getByText('Mijn proefteam',{exact:true}).count(),0);
  assert.deepEqual(errors,[]);
 }catch(e){await p.screenshot({path:'.review/spelkamer-fout-'+width+'.png',fullPage:true});throw e;}finally{await ctx.close();}
});
