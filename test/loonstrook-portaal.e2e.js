/* Dezelfde echte loonrun doorloopt het eigen scherm, Edge en storing/herstel. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const pw=laadPlaywright();
test('de eigen loonstrook via DS en Edge, inclusief storing en herstel',{skip:geenBrowser(pw)},async()=>{
 await require('./lib/loonstrook-portaal')(async({base,token})=>{

      const browser=await pw.chromium.launch(browserOpties(pw));
      try {
        const page=await browser.newPage({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
        const fouten=letOpFouten(page,[]);
        await page.addInitScript(tok=>{
          localStorage.setItem('rtg_member_token',tok);
          localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');
        },token);
        await page.goto(base+'/apps/loonstrook.html',{waitUntil:'networkidle'});
        await page.locator('[data-dossier]').waitFor();
        assert.match(await page.locator('#stroken').innerText(),/Gebruik deze strook niet als bewijs van inkomen/);
        const actie=await page.locator('[data-dossier] summary').getAttribute('data-ds-actie');
        await page.route('**/api/member/dossier',r=>r.fulfill({status:503,contentType:'text/plain',body:'Niet beschikbaar'}));
        await openActie(page,actie);
        await page.getByText(/Sluit en open deze toelichting/).waitFor();
        await page.unroute('**/api/member/dossier');
        await page.locator('[data-dossier] summary').click();
        await openActie(page,actie);
        await page.locator('[data-dossier]').getByText('Goedgekeurd door',{exact:true}).waitFor();
        assert.match(await page.locator('[data-dossier]').innerText(),/BD-2026-03-0001/);
        await weergaven(page,'loonstrook');
        await page.route('**/api/member/loonstroken',r=>r.fulfill({status:503,contentType:'text/plain',body:'Niet beschikbaar'}));
        await openActie(page,'Loonstroken opnieuw ophalen');
        await page.locator('#stroken').getByText(/De gegevens konden niet worden opgehaald/).waitFor();
        assert.equal(await page.locator('[data-dossier]').count(),0,'geen oude loonstrook of dossieractie na een fout');
        await page.waitForFunction(()=>!document.querySelector('#ververs').disabled);
        await page.unroute('**/api/member/loonstroken');
        await openActie(page,'Loonstroken opnieuw ophalen');
        await page.locator('[data-dossier]').waitFor();
        await page.reload({waitUntil:'networkidle'});
        await page.locator('[data-dossier]').waitFor();
        assert.equal(await page.locator('[data-dossier]').count(),1);
        assert.deepEqual(fouten,[]);
      } finally { await browser.close(); }
 });
});
