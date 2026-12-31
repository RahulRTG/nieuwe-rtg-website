/* Scherm-test voor RTG Vertaler: inloggen, typen, de live-vertaling (met de
   halve-seconde-rustpauze), een reiszin aantikken en bewaren op het toestel.
   Draait alleen waar een browser beschikbaar is. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, letOpFouten, laadPlaywright, browserOpties, geenBrowser } = require('./helper');
const fs = require('fs');
const os = require('os');
const path = require('path');

const pw = laadPlaywright();
const {openActie,weergaven}=require('./lib/persoonlijk-ds');

test('Vertaler: live vertalen, een reiszin aantikken en bewaren op het toestel',
  { skip: geenBrowser(pw) }, async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-vertaler-e2e-'));
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP, ANTHROPIC_API_KEY: '' } });
  let browser;
  try {
    const u = Date.now().toString().slice(-8);
    const reg = await fetch(base + '/api/auth/register', { method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Taallid', email: 've' + u + '@x.nl', phone: '06' + u,
        password: 'geheim123', geboortedatum: '1991-05-05', geslacht: 'm', tier: 'rtg', pasApp: 'rtg' }) }).then(r => r.json());

    browser = await pw.chromium.launch(browserOpties(pw));
    const page = await browser.newPage({viewport:{width:390,height:900},reducedMotion:'reduce'});
    page.setDefaultTimeout(15000);
    const fouten = [];
    letOpFouten(page, fouten);
    await page.goto(base + '/apps/vertaler.html', { waitUntil: 'domcontentloaded' });
    await page.evaluate(t => {
      localStorage.setItem('rtg_member_token', t);
      localStorage.setItem('rtg_lang', 'nl'); localStorage.setItem('rtg_cookieinfo_v1', '1');
    }, reg.token);
    await page.goto(base + '/apps/vertaler.html', { waitUntil: 'domcontentloaded' });

    /* de talen staan klaar en nl->en is de standaard */
    await page.waitForFunction(() => document.querySelectorAll('#taalVan option').length >= 10, null, { timeout: 8000 });
    assert.equal(await page.evaluate(() => document.querySelector('#taalVan').value), 'nl');

    /* typen -> na de rustpauze staat de vertaling er (huiswoordenboek: hallo -> hello) */
    await page.getByLabel('Uw tekst',{exact:true}).fill('hallo');
    await page.waitForFunction(() => /hello/i.test(document.querySelector('#uitPaneel').textContent), null, { timeout: 8000 });

    /* bewaren blijft op het toestel */
    await openActie(page,'Zin op dit toestel bewaren');
    await page.waitForFunction(() => !document.querySelector('#bewaardKop').hidden &&
      /hallo/.test(document.querySelector('#bewaard').textContent), null, { timeout: 8000 });
    assert.ok(await page.evaluate(() => (localStorage.getItem(Object.keys(localStorage).find(k=>k.startsWith('rtg_vertaal_eigen_v1:'))) || '').includes('hallo')),
      'de bewaarde zin staat in localStorage, niet op de server');

    /* een reiszin aantikken vult de invoer en vertaalt */
    await page.locator('#reisZinnen .zin').first().focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('#invoer').value.length > 0, null, { timeout: 8000 });

    await page.waitForFunction(()=>document.querySelector('#invoer').value==='Goedemorgen.');
    await page.waitForFunction(()=>!document.querySelector('#bewaarZin').disabled);
    await page.waitForFunction(()=>!document.querySelector('#melding').classList.contains('zie'));
    assert.equal(await page.locator('.ds-vertaler__talen').evaluate(el=>getComputedStyle(el).display),'grid');
    await weergaven(page,'vertaler');
    await page.reload();
    await page.locator('#bewaard .zin').filter({hasText:'hallo'}).waitFor();

    // Een vertraagd oud antwoord mag de nieuwe tekst niet overschrijven.
    await page.evaluate(() => {
      const original = window.fetch;
      window.vertaalAnnuleringen = 0;
      window.fetch = function (url, options) {
        if (url === '/api/vertaal' && options && options.signal)
          options.signal.addEventListener('abort', () => { window.vertaalAnnuleringen++; }, { once: true });
        return original.apply(this, arguments);
      };
    });
    let oud;
    await page.route('**/api/vertaal',async route=>{
      const tekst=route.request().postDataJSON().tekst;
      if(tekst==='oud') { oud=route;return; }
      if(tekst==='storing') return route.abort();
      await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({tekst:'new',vertaald:true})});
    });
    await page.locator('#invoer').fill('oud');
    await page.waitForRequest(r=>r.url().endsWith('/api/vertaal')&&r.postDataJSON().tekst==='oud');
    await page.locator('#invoer').fill('nieuw');
    assert.equal(await page.locator('#bewaarZin').isDisabled(),true);
    assert.equal(await page.evaluate(()=>window.vertaalAnnuleringen),1,'nieuwe invoer breekt het lopende bronverzoek af');
    await page.waitForFunction(()=>document.querySelector('#uitPaneel').textContent==='new');
    await oud.fulfill({status:200,contentType:'application/json',body:JSON.stringify({tekst:'old',vertaald:true})});
    await page.waitForLoadState('networkidle');
    assert.equal(await page.locator('#uitPaneel').textContent(),'new');
    await openActie(page,'Zin op dit toestel bewaren');
    const bewaard=await page.evaluate(()=>JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.startsWith('rtg_vertaal_eigen_v1:')))).vast);
    assert.deepEqual(bewaard[0],{van:'nieuw',naar:'new'});
    await page.locator('#invoer').fill('storing');
    await page.waitForFunction(()=>document.querySelector('#uitPaneel').textContent.includes('verbinding is onderbroken'));
    assert.equal(await page.locator('#bewaarZin').isDisabled(),true);
    assert.equal(await page.locator('#kopieer').isDisabled(),true);
    // Een mislukte bewaarhandeling blijft een fout. Reeds bevestigd, ongewijzigd
    // werk kan veilig blijven; nieuwe invoer mag zonder opslag geen checkpoint krijgen.
    await page.locator('#invoer').fill('opslagtest');
    await page.waitForFunction(()=>!document.querySelector('#bewaarZin').disabled);
    await page.evaluate(()=>{window.originalStore=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k.startsWith('rtg_vertaal_eigen_v1:'))throw new DOMException('Vol','QuotaExceededError');return window.originalStore.call(this,k,v);};});
    await openActie(page,'Zin op dit toestel bewaren');
    assert.match(await page.locator('#melding').innerText(),/Bewaren is niet gelukt/);
    assert.equal(await page.evaluate(()=>RTGVertaler.edgeCheckpoint().saved),true,'ongewijzigd eerder bevestigd werk vereist geen nieuwe schrijf');
    await page.locator('#invoer').fill('Nog niet bewaard');
    assert.equal(await page.evaluate(()=>RTGVertaler.edgeCheckpoint().saved),false,'nieuwe invoer blijft zonder geslaagde opslag onveilig');
    await page.evaluate(()=>{Storage.prototype.setItem=window.originalStore;delete window.originalStore;});
    assert.equal(await page.evaluate(()=>RTGVertaler.edgeCheckpoint().saved),true);
    await page.locator('#invoer').fill('opslagtest');
    await page.waitForFunction(()=>!document.querySelector('#bewaarZin').disabled);
    assert.equal(await page.evaluate(()=>RTGVertaler.edgeCheckpoint().saved),true);
    await page.evaluate(()=>{const key=Object.keys(localStorage).find(k=>k.startsWith('rtg_vertaal_eigen_v1:'));localStorage.setItem(key,localStorage.getItem(key)+' ');});
    assert.equal(await page.evaluate(()=>RTGVertaler.edgeCheckpoint().saved),false,'een concurrerende bewaarversie wordt niet overschreven');
    page.once('dialog',d=>d.accept());
    await page.reload();await page.waitForFunction(()=>document.querySelector('#invoer').value==='opslagtest');
    const other=await fetch(base+'/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({name:'Ander taallid',email:'other'+u+'@x.nl',phone:'06'+u,password:'geheim123',geboortedatum:'1991-05-05',tier:'rtg',pasApp:'rtg'})}).then(r=>r.json());
    assert.ok(other.token);
    await page.evaluate(token=>{localStorage.setItem('rtg_vertaal_vast',JSON.stringify([{van:'Ongebonden geheim',naar:'Legacy'}]));localStorage.setItem('rtg_member_token',token);dispatchEvent(new StorageEvent('storage',{key:'rtg_member_token'}));},other.token);
    assert.equal(await page.locator('#invoer').inputValue(),'');assert.equal(await page.locator('#bewaard').innerText(),'');
    await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#taalVan option').length>=10);
    assert.equal(await page.locator('#invoer').inputValue(),'');assert.equal(await page.locator('#bewaard').innerText(),'');
    assert.deepEqual(fouten, [], 'geen JS-fouten op de pagina');
  } finally {
    if (browser) try { await browser.close(); } catch (e) {}
    if (child) try { child.kill('SIGKILL'); } catch (e) {}
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
  }
});
