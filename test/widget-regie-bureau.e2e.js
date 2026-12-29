'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const h=require('./helper'),pw=h.laadPlaywright();
test('Regie hervat de gekozen Privékantoorzaak en bewaakt besluit, vervolgtekst en bronwisseling',{skip:h.geenBrowser(pw)},async()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-widget-bureau-'));let srv,browser;
 try {
  srv=await h.startServer({env:{RTG_DATA_DIR:tmp,SMTP_URL:'',RTG_AI_UIT:'1',RTG_EXTERNE_AI_UIT:'1',OFFICE_CODE:'WIDGET-BUREAU'}});
  async function api(pad,body,token){const r=await fetch(srv.base+'/api/'+pad,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+(token||'')},body:JSON.stringify(body||{})});assert.equal(r.status,200,await r.clone().text());return r.json();}
  const u=await api('auth/register',{name:'Widget bureau',email:'widgetbureau@voorbeeld.test',phone:'0612345678',password:'geheim12345',geboortedatum:'1980-01-01',tier:'rtg',pasApp:'rtg'}),token=u.token;
  const office=(await api('office/login',{code:'WIDGET-BUREAU'})).token;await h.elevateTier(srv.base,token,'lifestyle',office);
  const status=await api('onboarding/status',{},token);await api('onboarding/teken',{naam:'Widget bureau',akkoord:true,contractVersion:status.contract.versie},token);
  const a=(await api('member/bureau/zaak/open',{idem:'widget-bureau-a',titel:'Gekozen kantoorzaak',soort:'bijzonder',domein:'vervoer'},token)).zaak;
  const b=(await api('member/bureau/zaak/open',{idem:'widget-bureau-b',titel:'Andere kantoorzaak',soort:'bijzonder',domein:'vervoer'},token)).zaak;
  const lus=(await api('member/bureau/lus/intake',{sleutel:'widget-bureau-lus',zin:'Morgen een diner in Amsterdam voor twee om 20 uur'},token)).zaak;
  browser=await h.startBrowser(pw);const ctx=await browser.newContext({viewport:{width:1440,height:1000},serviceWorkers:'block'});
  await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},token);
  // De identiteitscontrole valt buiten deze widgetproef; bronrechten en mutaties lopen via de echte server.
  await ctx.route('**/api/onboarding/status',r=>r.fulfill({status:200,contentType:'application/json',body:'{"klaar":true}'}));
  const page=await ctx.newPage(),errors=h.letOpFouten(page,[]);
  await page.goto(srv.base+'/apps/app.html?pas=lifestyle',{waitUntil:'domcontentloaded'});
  const regie=page.locator('[data-rtg-module="coordination"]');await regie.getByText(a.titel,{exact:true}).click();await regie.locator('[data-rtg-coordination-action="open"]').click();
  const frame=page.frameLocator('iframe[src*="lifestyle.html?zaak="]');await frame.getByText(a.titel,{exact:true}).waitFor();
  assert.equal(await frame.getByText(b.titel,{exact:true}).count(),0);assert.equal(await frame.locator('#zT').count(),0);
  const child=page.frames().find(f=>f.url().includes('lifestyle.html?zaak='));
  assert.ok(child);assert.equal(await child.evaluate(()=>RTGAdaptief.context().object.id),a.id);
  await page.waitForFunction(id=>RTGEdgeRahulzicht.lees(window)?.context?.verwijzingen?.some(x=>x.id===id),a.id);
  await frame.getByRole('button',{name:'Afzien',exact:true}).click();await frame.getByText('ingetrokken',{exact:true}).waitFor();
  const zaken=(await api('member/bureau/zaken',{},token)).zaken;assert.equal(zaken.find(x=>x.id===a.id).beslissing.gegeven,'afgewezen');assert.equal(zaken.find(x=>x.id===b.id).beslissing.nodig,true);
  // Een ontbrekende bron wordt nooit een andere zaak of een leeg nieuw verzoek.
  const source=await ctx.newPage();h.letOpFouten(source,errors);
  await source.goto(srv.base+'/apps/lifestyle.html?zaak=bestaat-niet#zaken');await source.getByText('Deze zaak is niet beschikbaar in uw Privékantoor.',{exact:true}).waitFor();assert.equal(await source.locator('#zT,.js-ja,.js-lus-stuur').count(),0);
  await source.goto(srv.base+'/apps/lifestyle.html?zaak='+lus.id+'#zaken');const input=source.locator('.js-lus-tekst');await input.waitFor();
  await input.fill('Eerste toelichting');let receive,release;const received=new Promise(r=>receive=r),gate=new Promise(r=>release=r);
  const hold=async route=>{const response=await route.fetch();receive();await gate;await route.fulfill({response});};await source.route('**/api/member/bureau/lus/toelichting',hold);
  await source.getByRole('button',{name:'Versturen',exact:true}).click();await received;assert.equal(await source.locator('.js-lus-stuur').isDisabled(),true);await input.fill('Vervolg dat nog niet verstuurd is');release();
  await source.waitForFunction(()=>!document.querySelector('.js-lus-stuur').disabled);assert.equal(await input.inputValue(),'Vervolg dat nog niet verstuurd is');await source.unroute('**/api/member/bureau/lus/toelichting',hold);
  const real=(await api('member/bureau/zaken',{},token)).zaken.find(x=>x.id===lus.id);assert.equal(real.tijdlijn.filter(x=>x.notitie==='Eerste toelichting').length,1);
  const falseAck=r=>r.fulfill({status:200,contentType:'application/json',body:'{"ok":false}'});await source.route('**/api/member/bureau/lus/toelichting',falseAck);await source.locator('.js-lus-stuur').click();await source.getByText(/Geen bevestiging ontvangen/).waitFor();assert.equal(await input.inputValue(),'Vervolg dat nog niet verstuurd is');await source.unroute('**/api/member/bureau/lus/toelichting',falseAck);
  const wrongRead=r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({id:b.id,bericht:{tekst:'Verkeerde inhoud'}})});
  await source.route('**/api/member/bureau/lus/zaak',wrongRead);await source.locator('.js-lus').click();await source.getByText('Deze zaak is nu niet beschikbaar.',{exact:true}).waitFor();
  assert.equal(await input.inputValue(),'Vervolg dat nog niet verstuurd is');assert.equal(await source.locator('.js-lus-stuur').isDisabled(),true);assert.equal(await source.getByText('Verkeerde inhoud',{exact:true}).count(),0);
  await source.unroute('**/api/member/bureau/lus/zaak',wrongRead);await source.locator('.js-lus').click();await source.waitForFunction(()=>!document.querySelector('.js-lus-stuur').disabled);assert.equal(await input.inputValue(),'Vervolg dat nog niet verstuurd is');
  await source.locator('.lus-zaak').screenshot({path:'/tmp/rtg-widget-bureau.png'});
  // Een late lezing van Zaken mag het inmiddels geopende andere tabblad niet vervangen.
  let readReady,readRelease;const readSeen=new Promise(r=>readReady=r),readGate=new Promise(r=>readRelease=r);
  await source.route('**/api/member/bureau/zaken',async r=>{const response=await r.fetch();readReady();await readGate;await r.fulfill({response});});
  await source.locator('[data-t="zaken"]').click();await readSeen;await source.locator('[data-t="mandaat"]').click();await source.getByRole('heading',{name:'Wat mogen wij zelf?',exact:true}).first().waitFor();readRelease();await source.waitForLoadState('networkidle');assert.equal(await source.locator('.js-lus-tekst').count(),0);
  assert.deepEqual(errors,[]);await ctx.close();
 } finally {if(browser)await browser.close();if(srv)await h.stop(srv.child);fs.rmSync(tmp,{recursive:true,force:true});}
});
