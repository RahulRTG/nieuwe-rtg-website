'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { startServer, stop, laadPlaywright, browserOpties } = require('./helper');
const { kleur, ratio, BRON } = require('../scripts/a11ykeuring');
let srv, browser, token;
test.before(async () => {
  srv = await startServer({ env: { SMTP_URL:'', RTG_AI_UIT:'1' } });
  const r=await fetch(srv.base+'/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Contrast Proef',email:'contrast@example.test',phone:'0612345801',password:'geheim12345',geboortedatum:'1990-01-01',tier:'rtg'})});
  assert.equal(r.status,200); token=(await r.json()).token;
  const pw = laadPlaywright(); assert.ok(pw, 'Echte browser vereist');
  browser = await pw.chromium.launch(browserOpties(pw));
});
test.after(async () => { if (browser) await browser.close(); if (srv) await stop(srv.child); });
async function open(route, aangemeld=false, mobiel) {
  const page = await browser.newPage({ viewport:{ width:390, height:844 }, reducedMotion:'reduce', serviceWorkers:'block' });
  await page.addInitScript(() => { localStorage.setItem('rtg_lang','nl'); localStorage.setItem('rtg_cookieinfo_v1','1'); });
  page.setDefaultTimeout(10000);
  if(aangemeld)await page.addInitScript(t=>localStorage.setItem('rtg_member_token',t),token);
  if (mobiel) {
    await page.context().addCookies([{name:'rtg_hand',value:mobiel.hand,url:srv.base}]);
    await page.addInitScript(z=>localStorage.setItem('rtf_sessie',JSON.stringify(z)),mobiel.rtf);
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:59,bottom:34,left:0,right:0}});
  }
  await page.goto(srv.base+route);
  if(route==='/apps/geld-command.html')await page.waitForURL(srv.base+'/apps/geld.html');
  await page.evaluate(() => document.fonts.ready);
  return page;
}
async function leesbaar(page, selector) {
  const data = await page.locator(selector).evaluateAll(es => es.map(e => {
    const s = getComputedStyle(e); let p=e,bg;
    while(p) { bg=getComputedStyle(p).backgroundColor; if(bg!=='rgba(0, 0, 0, 0)')break; p=p.parentElement; }
    return { fg:s.color,bg,text:e.textContent.trim() };
  }));
  assert.ok(data.length,selector);
  for(const d of data) assert.ok(ratio(kleur(d.fg),kleur(d.bg))>=4.5,JSON.stringify(d));
}
for(const route of ['/apps/rtgone.html','/apps/genootschap.html','/apps/festival.html'])
  test('springlink blijft leesbaar en focust inhoud: '+route,async()=>{
    const p=await open(route);
    try {
      await p.waitForSelector('.ds-basis__spring',{state:'attached'});
      await p.waitForFunction(()=>document.body.dataset.rtgDesktopState==='ready');
      const a=p.locator('.ds-basis__spring').first(); await a.focus();
      await leesbaar(p,'.ds-basis__spring');
      const r=await a.boundingBox(); assert.ok(r.x>=0&&r.y>=0&&r.x+r.width<=391&&r.height>=44,JSON.stringify(r));
      await a.press('Enter');
      assert.equal(await a.evaluate(e=>document.getElementById(e.hash.slice(1))===document.activeElement),true);
    } finally { await p.close(); }
  });
for(const route of ['/apps/foundation/rechten.html','/apps/foundation/campus.html','/apps/foundation/school.html'])
  test('gesloten Foundation-deur behoudt leesbare uitweg: '+route,async()=>{
    const p=await open(route);
    try {
      await p.locator('#rtf-toegang-slot .ds-knop').first().waitFor();
      await leesbaar(p,'#rtf-toegang-slot .ds-knop');
      assert.equal(await p.locator('#rtf-toegang-slot [data-rtf-uitweg]').getAttribute('href'),'/apps/app.html');
    }finally{await p.close();}
  });
test('canvasbediening blijft leesbaar op de donkere ondergrond',async()=>{
  const p=await open('/apps/residentie.html',true);
  try { await p.locator('#knopGids').waitFor(); await leesbaar(p,'#knopGids,#knopSuite'); }
  finally {await p.close();}
});
test('atelier slaat de reviewbediening over naar het huidige paneel',async()=>{
  const p=await open('/ds/atelier.html');
  try {
    await p.keyboard.press('Tab');
    assert.equal(await p.evaluate(()=>document.activeElement.classList.contains('ds-basis__spring')),true);
    await p.keyboard.press('Enter');
    assert.equal(await p.evaluate(()=>document.activeElement.matches('[data-paneel]:not([hidden]) h1')),true);
    const scan=await p.evaluate('(function(){'+BRON+'\nreturn window.__a11yKeur()})()');
    assert.deepEqual(scan.overtredingen,[]);
  }finally{await p.close();}
});

for (const [naam, selector, aantal, lid] of [
  ['rijksloket', 'a[href="/apps/belastingkantoor.html"],a[href="/apps/rechtbank.html"],a[href="/apps/overheidspda.html"]', 3, false],
  ...['rtgone','werkplek','decision-room','project-room','rtgkantoor'].map(n=>[n,'a.terug',1,false]),
  ['meet','a[data-ds-actie="Privéruimtes openen"]',1,false],
  ['redactie','#hoofd .inlog a',1,false],
  ['sociaal','a.sociaal-kringactie',1,true]
]) test('zelfstandige navigatie heeft een volledig aanraakdoel: '+naam,async()=>{
  const p=await open('/apps/'+naam+'.html',lid);
  try {
    await p.locator(selector).first().waitFor();
    assert.equal(await p.locator(selector).count(),aantal);
    for (const width of [390,768]) {
      await p.setViewportSize({width,height:1024});
      for (const a of await p.locator(selector).all()) {
        await a.scrollIntoViewIfNeeded();
        const r=await a.boundingBox();
        assert.ok(r && r.width>=48 && r.height>=48,JSON.stringify({naam,width,r}));
        assert.ok(r.x>=0 && r.x+r.width<=width+1,JSON.stringify({naam,width,r}));
        assert.equal(await a.evaluate(e=>{const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}),true,'de link is werkelijk aanraakbaar');
      }
    }
  } finally {await p.close();}
});

for (const route of ['/apps/bestellen.html','/apps/veilig.html#vitaal'])
  test('native inhoudssprong behoudt contrast en toetsenbordfocus: '+route,async()=>{
    const p=await open(route,true);
    try {
      await p.waitForFunction(()=>document.body.dataset.rtgDesktopState==='ready');
      const a=p.locator('a.ds-skip').first(); await a.focus();
      await leesbaar(p,'a.ds-skip');
      const r=await a.boundingBox(); assert.ok(r.x>=0&&r.y>=0&&r.x+r.width<=391&&r.height>=48,JSON.stringify(r));
      await a.press('Enter');
      assert.equal(await a.evaluate(e=>document.getElementById(e.hash.slice(1))===document.activeElement),true);
    }finally{await p.close();}
  });

/* De bestaande meter kiest de aangewezen hoofdactie; daarna bewijst de echte
   browser dat haar midden bereikbaar is. Beide handen en een veilige toestelrand. */
test('hoofdacties blijven bereikbaar voor beide handen',async t=>{
  const r=await fetch(srv.base+'/api/foundation/gezin/maak',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({gezinsnaam:'Duimproef',naam:'Papa',pin:'1234',bevoegdGezin:true,privacyAkkoord:true})});
  assert.equal(r.status,200);const gezin=await r.json();assert.ok(gezin.token);
  const rtf={code:gezin.code,token:gezin.token,profiel:{naam:'Papa',beheerder:true}};
  const meter=require('../scripts/mobielkeuring');
  const routes=["clips","foundation/club","foundation/dromen","foundation/klas","foundation/mijnbanden","foundation/os-portaal","gedachten","lesmaker","metier","mijn-post","rtgid","codewoord","foundation/ochtend","foundation/overhoren","galerij","geld-command","gemeentepda","labpas","thuisrust","wallet","zaal","foundation/klusjes","foundation/os-donateur","foundation/os-vrijwilliger","rtgschool","sitemaker","theater","foundation/kwesties","foundation/os-deelnemer","foundation/projecten","foundation/verjaardagen","geld","scanner"].map(n=>'/apps/'+n+'.html');
  for(const route of routes)for(const hand of ['rechts','links'])await t.test(route+' '+hand,async()=>{
    const p=await open(route,true,{hand,rtf});
    try {
      await p.waitForFunction(()=>document.body.dataset.dsReady==='true'&&
        [...document.querySelectorAll('[data-hoofdactie],[data-rtg-edge-primary],button.hoofd,a.hoofd,[role=button].hoofd')].some(e=>e.getClientRects().length&&!e.closest('[hidden]')));
      const m=await p.evaluate(meter.mobielInPagina,{hand,maat:meter.MAAT,onder:meter.ONDER,smal:meter.SMAL,kwart:meter.ANKERKWART});
      assert.ok(m.hoofd,route+': een echte hoofdactie');
      assert.deepEqual(m.gebreken,[],JSON.stringify({route,hand,hoofd:m.hoofd}));
      assert.ok(m.inhoud<=m.venster+2,route+': geen horizontale overloop');
      const knop=p.locator('[data-hoofdactie],[data-rtg-edge-primary],button.hoofd,a.hoofd,[role=button].hoofd').and(p.locator(m.hoofd.merk)).first();
      await knop.scrollIntoViewIfNeeded();
      assert.equal(await knop.evaluate(e=>{const b=e.getBoundingClientRect();return e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));}),true,route+': aanraakbaar zonder bedekkende laag');
    }finally{await p.close();}
  });
});

test('Randbediening: verborgen zonder focus bij iedere veilige bovenrand',async()=>{
  const p=await open('/apps/galerij.html',true);
  try {
    const c=await p.context().newCDPSession(p),k=p.locator('.ds-randen-toets');
    await k.waitFor({state:'attached'});
    for(const top of [0,59,120])for(const zoom of [100,200]){
      await c.send('Emulation.setSafeAreaInsetsOverride',{insets:{top,bottom:34,left:0,right:0}});
      await p.evaluate(z=>document.documentElement.style.fontSize=z+'%',zoom);
      await k.evaluate(e=>e.blur());
      const uit=await k.boundingBox();assert.ok(uit.y+uit.height<=0,JSON.stringify({top,zoom,uit}));
      await k.focus();const aan=await k.boundingBox();
      assert.ok(aan.y>=top&&aan.y+aan.height<=844&&aan.width>=44&&aan.height>=44);
    }
    await k.press('Enter');await p.getByRole('dialog',{name:'Instellingen',exact:true}).waitFor();
  }finally{await p.close();}
});
