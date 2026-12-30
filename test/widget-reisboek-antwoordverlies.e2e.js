/* Een verloren schrijfantwoord herstelt uitsluitend via dezelfde eigen bron.
   Echte opslag, uitgestelde opslag en een ontbrekende bron geven geen tweede
   schrijfverzoek; vervolgwerk blijft staan en een lege bron is geen succes. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const h=require('./helper'),pw=h.laadPlaywright();
test('Reisboek herstelt verloren schrijfbevestigingen zonder mutaties te herhalen',{skip:h.geenBrowser(pw)},async()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-reisboek-antwoordverlies-'));let srv,browser;
 try{
  srv=await h.startServer({env:{RTG_DATA_DIR:tmp,SMTP_URL:'',RTG_AI_UIT:'1',RTG_EXTERNE_AI_UIT:'1'}});
  async function api(route,body,token){const r=await fetch(srv.base+'/api/'+route,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+(token||'')},body:JSON.stringify(body||{})});assert.equal(r.status,200,await r.clone().text());return r.json();}
  const u=await api('auth/register',{name:'Reisboek ontvangst',email:'reisboekontvangst@voorbeeld.test',phone:'0612345678',password:'geheim12345',geboortedatum:'1980-01-01'}),token=u.token;
  await h.elevateTier(srv.base,token,'lifestyle');const base='member/rechterhand/';
  browser=await h.startBrowser(pw);const ctx=await browser.newContext({viewport:{width:1440,height:1000},serviceWorkers:'block'});
  await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},token);
  const page=await ctx.newPage(),errors=h.letOpFouten(page,[]);page.on('dialog',d=>d.accept());
  await page.goto(srv.base+'/apps/reisboek.html');await page.locator('#inhoud [data-beheer]').first().click();
  let writes=0,body;
  page.on('request',r=>{if(/\/reis\/(zet|weg|item|item\/weg)$/.test(new URL(r.url()).pathname))writes++});
  const verlies=async r=>{body=r.request().postDataJSON();const response=await r.fetch();assert.equal(response.status(),200);await r.fulfill({status:503,json:{error:'Antwoord verloren'}})};
  const nieuw=page.locator('#nieuweReis'),program=page.locator('form[data-lijst="programma"]'),retry=page.getByRole('button',{name:'Opnieuw ophalen',exact:true});
  await page.route('**/api/member/rechterhand/reis/zet',verlies);
  await nieuw.locator('[name="naam"]').fill('Rome');await nieuw.locator('[type="submit"]').click();await retry.waitFor();
  assert.equal(await nieuw.locator('[type="submit"]').isDisabled(),true);
  assert.match(await page.locator('[data-herlees]').innerText(),/geen bevestiging/i);
  await nieuw.locator('[name="naam"]').fill('Volgende reis');await retry.click();
  await page.locator('[data-beheer-reis]').filter({hasText:'Rome'}).waitFor();
  assert.equal(await nieuw.locator('[name="naam"]').inputValue(),'Volgende reis');assert.equal(writes,1);
  let book=await api(base+'reisboek',{},token);const reis=book.reizen[0];assert.equal(book.reizen.length,1);assert.equal(reis.aanmaakVerzoek,body.aanmaakVerzoek);
  await page.unroute('**/api/member/rechterhand/reis/zet');await page.locator('[data-beheer-reis]').filter({hasText:'Rome'}).click();
  await page.route('**/api/member/rechterhand/reis/item',verlies);
  await program.locator('[name="tekst"]').fill('Wandeling');await program.locator('[type="submit"]').click();await retry.waitFor();
  await program.locator('[name="tekst"]').fill('Vervolgprogramma');
  await page.locator('form[data-lijst="verblijven"] [name="naam"]').fill('Nog uitzoeken');
  const oud={reizen:[reis],attenties:[]};await page.route('**/api/member/rechterhand/reisboek',r=>r.fulfill({json:oud}));
  await retry.click();await page.waitForFunction(()=>{const b=document.querySelector('[data-herlees] button');return b&&!b.disabled});
  assert.equal(await program.locator('[type="submit"]').isDisabled(),true);assert.equal(writes,2);
  await page.unroute('**/api/member/rechterhand/reisboek');
  const actueel=await api(base+'reisboek',{},token),dubbel=structuredClone(actueel),ander=structuredClone(actueel);
  dubbel.reizen[0].programma.push({...dubbel.reizen[0].programma[0],id:'andere-rij'});
  ander.reizen.push({...ander.reizen[0],id:'andere-reis'});ander.reizen[0]={...ander.reizen[0],programma:[]};
  for(const onjuist of [dubbel,ander]){
   await page.route('**/api/member/rechterhand/reisboek',r=>r.fulfill({json:onjuist}));await retry.click();
   await page.waitForFunction(()=>{const b=document.querySelector('[data-herlees] button');return b&&!b.disabled});
   assert.equal(await program.locator('[type="submit"]').isDisabled(),true);assert.equal(writes,2);
   await page.unroute('**/api/member/rechterhand/reisboek');
  }
  await retry.click();await program.getByText('Wandeling',{exact:true}).waitFor();
  assert.equal(await program.locator('[name="tekst"]').inputValue(),'Vervolgprogramma');assert.equal(await page.locator('form[data-lijst="verblijven"] [name="naam"]').inputValue(),'Nog uitzoeken');assert.equal(writes,2);
  await page.unroute('**/api/member/rechterhand/reis/item');
  // Het verzoek heeft de schrijver nog niet bereikt: herlezen mag niet vrijgeven.
  await page.route('**/api/member/rechterhand/reis/item',async r=>{body=r.request().postDataJSON();await r.fulfill({status:503,json:{error:'Nog niet verwerkt'}})});
  await program.locator('[type="submit"]').click();await retry.waitFor();await retry.click();
  await page.waitForFunction(()=>{const b=document.querySelector('[data-herlees] button');return b&&!b.disabled});
  assert.equal(await program.locator('[type="submit"]').isDisabled(),true);assert.equal(writes,3);
  assert.equal((await api(base+'reisboek',{},token)).reizen[0].programma.length,1);
  await api(base+'reis/item',body,token);await retry.click();await program.getByText('Vervolgprogramma',{exact:true}).waitFor();
  assert.equal(writes,3);assert.equal(await program.locator('[name="tekst"]').inputValue(),'');
  await page.unroute('**/api/member/rechterhand/reis/item');
  await page.route('**/api/member/rechterhand/reis/item/weg',verlies);
  await program.locator('[name="tekst"]').fill('Nog een plan');await program.locator('[data-item-weg]').first().click();await retry.waitFor();await retry.click();
  await program.getByText('Wandeling',{exact:true}).waitFor({state:'hidden'});assert.equal(await program.locator('[name="tekst"]').inputValue(),'Nog een plan');assert.equal(writes,4);
  await page.route('**/api/member/rechterhand/reis/weg',verlies);await page.locator('[data-reis-weg]').click();await retry.waitFor();await retry.click();await nieuw.waitFor();
  assert.equal((await api(base+'reisboek',{},token)).reizen.length,0);assert.equal(writes,5);
  assert.deepEqual(errors,[]);await ctx.close();
 }finally{if(browser)await browser.close();if(srv)await h.stop(srv.child);fs.rmSync(tmp,{recursive:true,force:true});}
});
