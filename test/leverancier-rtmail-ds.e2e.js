/* Zakelijk postvak: echte lokale server, geen externe mail of API-stubs. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stop, laadPlaywright, browserOpties, geenBrowser, letOpFouten, edgeActies } = require('./helper');
const { decodeer, PAD } = require('../server/middleware/stijlbundel-rij');
const pw = laadPlaywright(), skip = geenBrowser(pw);
test('zaakpost: Edge bereidt voor, expliciet versturen, teruglezen en drie modi', {skip, timeout:120000}, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'rtg-zaakpost-ds-'));
  let srv, browser;
  try {
    srv = await startServer({env:{NODE_ENV:'test',RTG_DEMO:'1',RTG_AI_UIT:'1',SMTP_URL:'',RTG_DATA_DIR:dir}});
    async function post(url,body,token) {
      const r=await fetch(srv.base+url,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body||{})});
      assert.equal(r.status,200,url); return r.json();
    }
    const roster=await post('/api/supplier/roster',{code:'MAISON'});
    const login=await post('/api/supplier/login',{code:'MAISON',staffId:roster.staff.find(s=>s.role==='manager').id,pin:'1234'});
    browser=await pw.chromium.launch(browserOpties(pw));
    const ctx=await browser.newContext({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
    await ctx.addInitScript(t=>{localStorage.setItem('rtg_sup_token',t);localStorage.setItem('rtg_cookieinfo_v1','1');localStorage.setItem('rtg_lang','nl');},login.token);
    const page=await ctx.newPage(), fouten=letOpFouten(page,[]);
    let verzendingen=0, werkverzendingen=0;
    page.on('request',r=>{if(r.url().endsWith('/api/supplier/rtmail/stuur')) verzendingen++;if(r.url().endsWith('/api/supplier/werkmail/stuur')) werkverzendingen++;});
    await page.goto(srv.base+'/apps/leverancier-rtmail.html');
    await page.locator('#tabNieuw').waitFor();
    await page.waitForSelector('.ds-edge__balk',{state:'attached'});
    if(await page.locator('.ds-edge__ontvouw').isVisible()) await page.locator('.ds-edge__ontvouw').click();
    await edgeActies(page);
    await page.locator('#dsEdgeBlad').getByRole('button',{name:'Nieuw bericht voorbereiden',exact:true}).click();
    await page.getByLabel('Aan (code of codenaam)',{exact:true}).fill('KIKUNOI');
    await page.getByLabel('Onderwerp',{exact:true}).fill('Afstemming levering');
    await page.getByLabel('Bericht',{exact:true}).fill('Lokale proef: graag het tijdvak afstemmen.');
    assert.equal(verzendingen,0,'voorbereiden verstuurt niets');
    const response=page.waitForResponse(r=>r.url().endsWith('/api/supplier/rtmail/stuur'));
    await page.locator('#verstuur').click();
    assert.equal((await response).status(),200);
    await page.locator('.rij').filter({hasText:'Afstemming levering'}).click();
    assert.match(await page.locator('#body').textContent(),/tijdvak afstemmen/);
    assert.equal(verzendingen,1);
    await page.reload();
    await page.locator('#tabUit').click();
    await page.locator('.rij').filter({hasText:'Afstemming levering'}).waitFor();
    const sent=await post('/api/supplier/rtmail/verzonden',{},login.token);
    assert.equal(sent.berichten.filter(m=>m.onderwerp==='Afstemming levering').length,1);
    await page.locator('#tabWm').click();
    await page.locator('[data-wa]').first().click();
    await page.getByRole('button',{name:'nieuw bericht vanaf dit adres',exact:true}).click();
    await page.getByLabel('Aan',{exact:true}).fill('KIKUNOI');
    await page.getByLabel('Onderwerp',{exact:true}).fill('Nog niet verzonden werkmail');
    await page.getByLabel('Bericht',{exact:true}).fill('Voorbereiding');
    assert.equal(verzendingen,1,'werkmail voorbereiden verstuurt geen RTmail');
    assert.equal(werkverzendingen,0,'werkmail blijft ongestuurd');
    await page.locator('#terug').click();
    await page.locator('#terug').click();
    await page.locator('#tabUit').click();
    await page.locator('.rij').filter({hasText:'Afstemming levering'}).waitFor();
    for(const width of [390,820,1440]) {
      await page.setViewportSize({width,height:900});
      const gronden=new Set();
      for(const mode of ['licht','donker','bordeaux']) {
        await page.evaluate(m=>window.RTGDs.weergave.zet(m),mode);
        assert.equal(await page.locator('html').getAttribute('data-ds-weergave'),mode==='bordeaux'?'rtg':mode);
        gronden.add(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor));
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'past op '+width+'/'+mode);
      }
      assert.equal(gronden.size,3,'drie werkelijk toegepaste gronden');
      if(process.env.RTG_DS_SCREENSHOTS){fs.mkdirSync('.review/zaakpost',{recursive:true});await page.screenshot({path:'.review/zaakpost/'+width+'.png',fullPage:true});}
    }
    await page.evaluate(()=>document.documentElement.dir='rtl');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.equal(await page.locator('.ds-edge__balk').count(),1);
    for(const href of await page.evaluate(()=>[...document.styleSheets].map(s=>s.href).filter(Boolean))){
      const u=new URL(href),paths=u.pathname===PAD?decodeer(u.searchParams.get('f')):[u.pathname];
      for(const p of paths) assert.match(p,/^\/(ds|fonts)\//);
    }
    assert.deepEqual(fouten,[]);
    await ctx.close();
  } finally {if(browser)await browser.close();if(srv)await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
