'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const h=require('./helper'),pw=h.laadPlaywright();
test('Reisboek bewaart vervolgwerk en andere formulieren na toevoegen; een laat antwoord wisselt geen reis',{skip:h.geenBrowser(pw)},async()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-reisboek-invoer-'));let srv,browser;
 try{
  srv=await h.startServer({env:{RTG_DATA_DIR:tmp,SMTP_URL:'',RTG_AI_UIT:'1',RTG_EXTERNE_AI_UIT:'1'}});
  async function api(route,body,token){const r=await fetch(srv.base+'/api/'+route,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+(token||'')},body:JSON.stringify(body||{})});assert.equal(r.status,200,await r.clone().text());return r.json();}
  const u=await api('auth/register',{name:'Reisboek invoer',email:'reisboekinvoer@voorbeeld.test',phone:'0612345678',password:'geheim12345',geboortedatum:'1980-01-01'}),token=u.token;
  await h.elevateTier(srv.base,token,'lifestyle');const base='member/rechterhand/';
  const a=(await api(base+'reis/zet',{naam:'Rome'},token)).reis,b=(await api(base+'reis/zet',{naam:'Milaan'},token)).reis;
  browser=await h.startBrowser(pw);const ctx=await browser.newContext({viewport:{width:1440,height:1000},serviceWorkers:'block'});
  await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},token);
  const page=await ctx.newPage(),errors=h.letOpFouten(page,[]);await page.goto(srv.base+'/apps/reisboek.html?reis='+a.id);
  const program=page.locator('form[data-lijst="programma"]'),stay=page.locator('form[data-lijst="verblijven"]');
  await program.locator('[name="tekst"]').fill('Eerste wandeling');await stay.locator('[name="naam"]').fill('Nog uit te zoeken verblijf');
  let release,arrive;let held=new Promise(r=>release=r),arrived=new Promise(r=>arrive=r);
  await page.route('**/api/member/rechterhand/reis/item',async r=>{const response=await r.fetch();arrive();await held;await r.fulfill({response});});
  await program.getByRole('button',{name:'+ Toevoegen',exact:true}).click();await arrived;
  await program.locator('[name="tekst"]').fill('Volgend reismoment');release();
  await program.getByText('Eerste wandeling',{exact:true}).waitFor();
  assert.equal(await program.locator('[name="tekst"]').inputValue(),'Volgend reismoment');
  assert.equal(await stay.locator('[name="naam"]').inputValue(),'Nog uit te zoeken verblijf');
  await page.unroute('**/api/member/rechterhand/reis/item');
  await program.getByRole('button',{name:'+ Toevoegen',exact:true}).click();
  await program.getByText('Volgend reismoment',{exact:true}).waitFor();assert.equal(await program.locator('[name="tekst"]').inputValue(),'');
  assert.equal(await stay.locator('[name="naam"]').inputValue(),'Nog uit te zoeken verblijf');
  await page.route('**/api/member/rechterhand/reis/item',r=>r.fulfill({json:{ok:false}}));
  await program.locator('[name="tekst"]').fill('Onbevestigde invoer');await program.getByRole('button',{name:'+ Toevoegen',exact:true}).click();
  await page.locator('#melding').filter({hasText:'bevestiging'}).waitFor();assert.equal(await program.locator('[name="tekst"]').inputValue(),'Onbevestigde invoer');
  await page.unroute('**/api/member/rechterhand/reis/item');
  held=new Promise(r=>release=r);arrived=new Promise(r=>arrive=r);
  await page.route('**/api/member/rechterhand/reis/item',async r=>{const response=await r.fetch();arrive();await held;await r.fulfill({response});});
  await program.getByRole('button',{name:'+ Toevoegen',exact:true}).click();await arrived;
  await page.locator('[data-terug-beheer]').click();await page.locator('[data-beheer-reis="'+b.id+'"]').click();
  await program.locator('[name="tekst"]').fill('Alleen Milaan');const completed=page.waitForResponse('**/api/member/rechterhand/reis/item');release();
  await completed;
  const book=await api(base+'reisboek',{},token);assert.equal(book.reizen.find(x=>x.id===a.id).programma.length,3);assert.equal(book.reizen.find(x=>x.id===b.id).programma.length,0);
  assert.equal(await program.locator('[name="tekst"]').inputValue(),'Alleen Milaan');
  assert.equal(await page.evaluate(()=>RTGAdaptief.context().object.id),b.id);
  assert.deepEqual(errors,[]);await ctx.close();
 }finally{if(browser)await browser.close();if(srv)await h.stop(srv.child);fs.rmSync(tmp,{recursive:true,force:true});}
});
