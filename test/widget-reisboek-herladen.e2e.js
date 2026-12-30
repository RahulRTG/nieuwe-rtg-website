/* Een verloren schrijfantwoord herstelt uitsluitend via dezelfde eigen bron.
   Echte opslag, uitgestelde opslag en een ontbrekende bron geven geen tweede
   schrijfverzoek; vervolgwerk blijft staan en een lege bron is geen succes. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const h=require('./helper'),pw=h.laadPlaywright();
test('Reisboek hervat onzekere mutaties na herladen zonder formulierarchief',{skip:h.geenBrowser(pw)},async()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-reisboek-herladen-'));let srv,browser;
 try{
  srv=await h.startServer({env:{RTG_DATA_DIR:tmp,SMTP_URL:'',RTG_AI_UIT:'1',RTG_EXTERNE_AI_UIT:'1'}});
  async function api(route,body,token){const r=await fetch(srv.base+'/api/'+route,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+(token||'')},body:JSON.stringify(body||{})});assert.equal(r.status,200,await r.clone().text());return r.json();}
  const u=await api('auth/register',{name:'Reisboek ontvangst',email:'reisboekontvangst@voorbeeld.test',phone:'0612345678',password:'geheim12345',geboortedatum:'1980-01-01'}),token=u.token;
  await h.elevateTier(srv.base,token,'lifestyle');const base='member/rechterhand/';
  browser=await h.startBrowser(pw);const ctx=await browser.newContext({viewport:{width:1440,height:1000},serviceWorkers:'block'});
  await ctx.addInitScript(t=>{if(!localStorage.getItem('rtg_member_token'))localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},token);
  const page=await ctx.newPage(),errors=h.letOpFouten(page,[]);page.on('dialog',d=>d.accept());
  await page.goto(srv.base+'/apps/reisboek.html');await page.locator('#inhoud [data-beheer]').first().click();
  let writes=0,body;
  page.on('request',r=>{if(/\/reis\/(zet|weg|item|item\/weg)$/.test(new URL(r.url()).pathname))writes++});
  const verlies=async r=>{body=r.request().postDataJSON();const response=await r.fetch();assert.equal(response.status(),200);await r.fulfill({status:503,json:{error:'Antwoord verloren'}})};
  const nieuw=page.locator('#nieuweReis'),program=page.locator('form[data-lijst="programma"]'),retry=page.getByRole('button',{name:'Opnieuw ophalen',exact:true});
  await page.route('**/api/member/rechterhand/reis/zet',verlies);
  await nieuw.locator('[name="naam"]').fill('Privéreis Rome');await nieuw.locator('[type="submit"]').click();await retry.waitFor();
  await page.reload();await retry.waitFor({timeout:4000});
  assert.equal(await nieuw.locator('[type="submit"]').isDisabled(),true);assert.equal(writes,1);
  assert.equal(await nieuw.locator('[name="naam"]').inputValue(),'');
  const opgeslagen=await page.evaluate(()=>JSON.stringify(sessionStorage));assert.ok(!opgeslagen.includes('Privéreis Rome'));assert.ok(!opgeslagen.includes(token));
  await page.route('**/api/member/rechterhand/reisboek',r=>r.fulfill({json:{reizen:[],attenties:[]}}));
  await retry.click();await page.waitForFunction(()=>!document.querySelector('[data-herlees] button').disabled);
  assert.equal(await nieuw.locator('[type="submit"]').isDisabled(),true);assert.equal(writes,1);
  await page.unroute('**/api/member/rechterhand/reisboek');await retry.click();await page.locator('[data-reis-weg]').waitFor();
  assert.equal(writes,1);const boek=await api(base+'reisboek',{},token),reis=boek.reizen[0];
  assert.equal(reis.aanmaakVerzoek,body.aanmaakVerzoek);
  await page.route('**/api/member/rechterhand/reis/item',verlies);
  await program.locator('[name="tekst"]').fill('Persoonlijke wandeling');await program.locator('[type="submit"]').click();await retry.waitFor();
  await page.reload();await retry.waitFor();assert.equal(await program.locator('[type="submit"]').isDisabled(),true);
  assert.equal(await program.locator('[name="tekst"]').inputValue(),'');assert.equal(writes,2);
  await retry.click();await program.getByText('Persoonlijke wandeling',{exact:true}).waitFor();
  await page.route('**/api/member/rechterhand/reis/weg',verlies);await page.locator('[data-reis-weg]').click();await retry.waitFor();
  await page.reload();await retry.waitFor();assert.equal(await nieuw.count(),0);assert.equal(writes,3);
  await retry.click();await nieuw.waitFor();assert.equal((await api(base+'reisboek',{},token)).reizen.length,0);
  await page.reload();await page.locator('#inhoud [data-beheer]').first().waitFor();assert.equal(await retry.count(),0);
  assert.equal(writes,3);
  await page.locator('#inhoud [data-beheer]').first().click();await nieuw.locator('[name="naam"]').fill('Alleen account A');await nieuw.locator('[type="submit"]').click();await retry.waitFor();
  const b=await api('auth/register',{name:'Andere reiziger',email:'andereherstel@voorbeeld.test',phone:'0612345679',password:'geheim12345',geboortedatum:'1980-01-01'});await h.elevateTier(srv.base,b.token,'lifestyle');
  await page.evaluate(t=>localStorage.setItem('rtg_member_token',t),b.token);await page.reload();await page.locator('#inhoud [data-beheer]').first().waitFor();
  assert.equal(await retry.count(),0);assert.equal((await api(base+'reisboek',{},b.token)).reizen.length,0);
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('rtg.reisboek.herstel.v1')),null);
  await page.locator('#inhoud [data-beheer]').first().click();
  await page.evaluate(()=>{const set=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k.startsWith('rtg.reisboek.herstel.'))throw Error('Opslag geweigerd');return set.call(this,k,v)}});
  await nieuw.locator('[name="naam"]').fill('Niet versturen');await nieuw.locator('[type="submit"]').click();
  await page.locator('#melding').filter({hasText:'Opslag geweigerd'}).waitFor();assert.equal(writes,4);assert.equal(await nieuw.locator('[type="submit"]').isEnabled(),true);
  assert.deepEqual(errors,[]);await ctx.close();
 }finally{if(browser)await browser.close();if(srv)await h.stop(srv.child);fs.rmSync(tmp,{recursive:true,force:true});}
});
