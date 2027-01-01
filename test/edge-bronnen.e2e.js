'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, letOpFouten } = require('./helper');
const { edgeKeuze, sluitEdge } = require('./edge-weergave-helper');
const pw = laadPlaywright(), skip = geenBrowser(pw); let srv, browser;
test.before(async () => { if(skip)return; srv = await startServer({env:{RTG_AI_UIT:'1',SMTP_URL:''}}); browser = await pw.chromium.launch(browserOpties(pw)); });
test.after(async () => { if(browser)await browser.close(); if(srv)await stop(srv); });
async function post(path, body, token) {
 const r=await fetch(srv.base+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
 const j=await r.json(); assert.ok(r.ok,JSON.stringify(j)); return j;
}
async function member(name) {return post('/api/auth/register',{name,email:name+Date.now()+'@e.test',phone:'0612345678',password:'geheim123',geboortedatum:'1985-01-01',tier:'rtg'});}
async function mail(token, adres, onderwerp) {
 const c=await post('/api/member/rtmail/concept/bewaar',{naar:adres,onderwerp,tekst:'Inhoud blijft in het postvak.'},token);
 return post('/api/member/rtmail/concept/verstuur',{id:c.concept.id},token);
}
test('Gesloten Edge ontvangt echte RTmail, bronupdates, collega-chat en belstatus', {skip,timeout:90000}, async()=>{
 const a=await member('Ontvanger'),b=await member('Afzender');
 const adres=(await post('/api/member/rtmail/adres',{},a.token)).adres;
 await mail(b.token,adres,'Bestaande post');
 const day=new Date().toLocaleDateString('sv-SE');
 const afspraak=await post('/api/agenda/bewaar',{titel:'Bestaande afspraak',datum:day,tijd:'15:30'},a.token);
 const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
 await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');localStorage.setItem('rtg.ds.weergave','bordeaux');},a.token);
 const p=await ctx.newPage(),errors=letOpFouten(p,[]);p.setDefaultTimeout(15000);
 async function beeld(name) { if(process.env.EDGE_MOMENT_BEELDEN) {fs.mkdirSync(process.env.EDGE_MOMENT_BEELDEN,{recursive:true});await p.screenshot({path:process.env.EDGE_MOMENT_BEELDEN+'/'+name+'.png'});} }
 try{
  await p.clock.install();
  await p.goto(srv.base+'/apps/agenda.html');await p.waitForFunction(()=>window.RTGDs && RTGDs.edgeBronnen.gereed);await p.evaluate(()=>RTGDs.edgeBronnen.gereed);
  assert.equal(await p.locator('.ds-edge__moment').isVisible(),false,'oude inbox wordt niet als nieuw aangekondigd');
  await mail(b.token,adres,'Nieuwe informatie voor uw reis'); await p.evaluate(()=>RTGDs.edgeBronnen.ververs());
  await p.getByRole('button',{name:'Nieuwe e-mail · Openen',exact:true}).waitFor();
  await p.evaluate(()=>document.fonts.ready);await beeld('mail');
  const count=await p.locator('.ds-edgewerk__activiteit li').count();await p.evaluate(()=>RTGDs.edgeBronnen.ververs());assert.equal(await p.locator('.ds-edgewerk__activiteit li').count(),count,'dezelfde mail meldt eenmaal');
  await p.getByRole('button',{name:'Nieuwe e-mail · Openen',exact:true}).click();
  const inbox=p.frameLocator('iframe[data-communicatie="mail"]'); await inbox.getByText('Nieuwe informatie voor uw reis',{exact:true}).first().waitFor();
  await sluitEdge(p);
  await p.locator('iframe[data-communicatie="mail"]').evaluate(f=>f.contentWindow.RTGEdgeMoment.meld({id:'embedded-mail',text:'Postvak vraagt aandacht',kort:'Postvak vraagt aandacht',belangrijk:true,open:()=>{f.contentWindow.__edgeHeropend=true;}}));
  await p.getByRole('button',{name:'Postvak vraagt aandacht · Openen',exact:true}).click();
  assert.equal(await p.locator('iframe[data-communicatie="mail"]').isVisible(),true);
  assert.equal(await p.locator('iframe[data-communicatie="mail"]').evaluate(f=>f.contentWindow.__edgeHeropend),true);await sluitEdge(p);
  // Een echte widgetlezing ziet een gewijzigde bron, ook terwijl Edge dicht is.
  await p.getByRole('button',{name:'Open Edge',exact:true}).click();await edgeKeuze(p,'Edge meldingen','alles');await edgeKeuze(p,'Edge stand','werkruimte');await p.getByRole('button',{name:'Toon Widgets',exact:true}).click();
  await p.locator('.ds-edgewerk__widgets').getByText('Bestaande afspraak',{exact:true}).waitFor();await sluitEdge(p);
  await post('/api/agenda/bewaar',{id:afspraak.id,titel:'Afspraak gewijzigd',datum:day,tijd:'15:30'},a.token);
  await p.clock.fastForward(61000);
  await p.locator('.ds-edgewerk__widgets').getByText('Afspraak gewijzigd',{exact:true}).waitFor({state:'attached'});
  await p.locator('.ds-edge__momentbericht').waitFor(); assert.match(await p.locator('.ds-edge__momentbericht').innerText(),/Agenda bijgewerkt/);
  await p.getByRole('button',{name:'Melding sluiten',exact:true}).click();
  // De bestaande collega-owner ontvangt een gecontroleerd serverevent.
  await p.addScriptTag({url:srv.base+'/shared/collegachat.js'});
  await p.evaluate(()=>{
   CollegaChat.init({mij:()=>({staffId:1}),API:{call:async()=>({messages:[{van:2,text:'Bronbericht',at:new Date().toISOString()}]})}});
   return CollegaChat.event({data:JSON.stringify({id:'dm-1',vanId:2,van:'Collega',text:'Bronbericht',at:new Date().toISOString()})});
  });
  assert.equal(await p.locator('#ccPaneel').count(),0,'bericht opent geen ongevraagd gesprek');
  await p.getByRole('button',{name:'Nieuw collega-bericht · Openen',exact:true}).click();await p.locator('#ccInput').waitFor();
  assert.equal(await p.locator('#ccInput').evaluate(e=>e===document.activeElement),true);await p.locator('#ccDicht').click();
  await p.addScriptTag({url:srv.base+'/shared/teamcall.js'});
  await p.evaluate(()=>{
   window.__callActions=[];TeamCall.init({mij:()=>({staffId:1}),API:{call:async(p,b)=>{window.__callActions.push({p,b});return {ok:true};}}});
   return TeamCall.event({data:JSON.stringify({kind:'ring',van:2,naar:1,vanNaam:'Collega'})});
  });
  await p.getByRole('button',{name:'Collega belt · Openen',exact:true}).waitFor();assert.equal(await p.locator('#tcRing').isVisible(),false);await beeld('oproep');
  await p.clock.fastForward(15000);assert.equal(await p.locator('.ds-edge__moment').isVisible(),true,'oproep blijft tot bron afloopt');
  await p.evaluate(()=>RTGEdgeMoment.meld({id:'ordinary',text:'Bestanden bijgewerkt',kort:'Bestanden bijgewerkt'}));
  assert.equal(await p.locator('.ds-edge__momentbericht').innerText(),'Collega belt','oproep heeft voorrang');
  assert.deepEqual(await p.evaluate(()=>window.__callActions),[],'geen opnemen of media door de melding');
  await p.getByRole('button',{name:'Collega belt · Openen',exact:true}).click();await p.locator('#tcJa').waitFor();await p.locator('#tcNee').click();
  assert.equal((await p.evaluate(()=>window.__callActions))[0].b.kind,'decline');
  await p.evaluate(()=>TeamCall.event({data:JSON.stringify({kind:'ring',van:2,naar:1,vanNaam:'Collega'})}));
  await p.locator('.ds-edge__momentbericht').waitFor();
  await p.evaluate(()=>TeamCall.event({data:JSON.stringify({kind:'hangup',van:2,naar:1})}));
  assert.equal(await p.locator('.ds-edge__moment').isVisible(),false);assert.equal(await p.locator('#tcRing').count(),0);
  // Stil bewaart activiteit, zonder een capsule. Nieuwe sessie begint schoon.
  await p.getByRole('button',{name:'Open Edge',exact:true}).click();await edgeKeuze(p,'Edge meldingen','stil');await sluitEdge(p);
  await mail(b.token,adres,'Stille post');await p.evaluate(()=>RTGDs.edgeBronnen.ververs());assert.equal(await p.locator('.ds-edge__moment').isVisible(),false);
  assert.ok(await p.locator('.ds-edgewerk__activiteit').textContent().then(t=>t.includes('Stille post')));
  await Promise.all([p.waitForEvent('load'),p.evaluate(t=>{localStorage.setItem('rtg_member_token',t);window.dispatchEvent(new Event('storage'));},b.token)]);
  await p.waitForFunction(()=>window.RTGDs && RTGDs.edgeBronnen.gereed);await p.evaluate(()=>RTGDs.edgeBronnen.gereed);assert.equal(await p.locator('.ds-edge__moment').isVisible(),false);
  assert.equal(await p.locator('.ds-edgewerk__activiteit li[data-state]').count(),0);
  assert.deepEqual(errors,[]);
 } finally {await ctx.close();}
});

test('Berichten meldt alleen nieuwe inkomende gesprekken en stopt een geweigerde bron', {skip,timeout:30000}, async()=>{
 const a=await member('Berichten'),ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 await ctx.addInitScript(t=>{localStorage.setItem('rtg_member_token',t);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},a.token);
 const p=await ctx.newPage(),errors=letOpFouten(p,[]);let gesprekken=[],status=200,reads=0;
 await p.route('**/api/comm/inbox',r=>{reads++;return r.fulfill({status,contentType:'application/json',body:JSON.stringify({gesprekken})});});
 try {
  await p.goto(srv.base+'/apps/agenda.html');await p.waitForFunction(()=>window.RTGDs && RTGDs.edgeBronnen.gereed);await p.evaluate(()=>RTGDs.edgeBronnen.gereed);
  gesprekken=[{id:'muted',at:1,ongelezen:1,stil:true},{id:'own',at:1,ongelezen:1,laatsteVanMij:true}];
  await p.evaluate(()=>RTGDs.edgeBronnen.ververs());assert.equal(await p.locator('.ds-edge__moment').isVisible(),false);
  gesprekken.push({id:'new',at:2,ongelezen:1,titel:'Reisgezelschap'});
  await p.evaluate(()=>RTGDs.edgeBronnen.ververs());await p.getByRole('button',{name:'Nieuw bericht · Openen',exact:true}).waitFor();
  assert.match(await p.locator('.ds-edgewerk__activiteit').textContent(),/Reisgezelschap/);
  const count=await p.locator('.ds-edgewerk__activiteit li').count();await p.evaluate(()=>RTGDs.edgeBronnen.ververs());assert.equal(await p.locator('.ds-edgewerk__activiteit li').count(),count);
  status=403;await p.evaluate(()=>RTGDs.edgeBronnen.ververs());const denied=reads;
  await p.evaluate(()=>RTGDs.edgeBronnen.ververs());assert.equal(reads,denied,'geen herhaald verzoek na geweigerde toegang');assert.deepEqual(errors,[]);
 } finally {await ctx.close();}
});
