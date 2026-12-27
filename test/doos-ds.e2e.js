/* De echte host zonder doos; gecontroleerde antwoorden bewijzen de statusweergave, niet hardwareherstel. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,letOpFouten}=require('./helper');
const {openActie,weergaven}=require('./lib/persoonlijk-ds');
const pw=laadPlaywright();
test('Zaakdoos: Edge ververst, onbereikbaar is geen afwezige doos, herstel toont actuele status',{skip:geenBrowser(pw),timeout:120000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-doos-ds-'));let srv,browser;
 try {
  srv=await startServer({env:{NODE_ENV:'test',RTG_DEMO:'1',RTG_AI_UIT:'1',SMTP_URL:'',RTG_DATA_DIR:dir}});
  browser=await pw.chromium.launch(browserOpties(pw));
  const page=await browser.newPage({viewport:{width:390,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
  await page.addInitScript(()=>{localStorage.setItem('rtg_cookieinfo_v1','1');localStorage.setItem('rtg_lang','nl');});
  const fouten=letOpFouten(page,[]);
  await page.goto(srv.base+'/apps/doos.html');await page.locator('#leeg').waitFor();
  let modus='cloud',fout=false,rapport=true;
  await page.route('**/api/doos/status',r=>fout?r.fulfill({status:503,json:{error:'tijdelijk'}}):r.fulfill({json:{doos:true,modus,journaal:3,kloonLeeftijdMin:12,kasStuks:7,kasBytes:2048,actieveCloud:0,clouds:2}}));
  await page.route('**/api/doos/rapport',r=>r.fulfill({status:rapport?200:503,json:rapport?{rttGem:24,pings:9,uitval:1,lokaalMin:2,nagespeeld:4}:{error:'tijdelijk'}}));
  await openActie(page,'Status verversen');await page.getByText('Online · doorgeefluik naar de cloud',{exact:true}).waitFor();
  await weergaven(page,'doos');
  fout=true;await openActie(page,'Status verversen');await page.getByText('De actuele status is niet beschikbaar. Probeer opnieuw.',{exact:true}).waitFor();
  assert.equal(await page.locator('#paneel').isVisible(),false);assert.equal(await page.locator('#leeg').isVisible(),false);
  await page.reload();await page.getByText('De actuele status is niet beschikbaar. Probeer opnieuw.',{exact:true}).waitFor();
  fout=false;modus='lokaal';rapport=false;await openActie(page,'Status verversen');
  await page.getByText('Lokaal · de lijn is weg, de zaak werkt door',{exact:true}).waitFor();
  await page.getByText('niet beschikbaar',{exact:true}).waitFor();
  assert.equal(await page.locator('#ververs').isEnabled(),true);assert.deepEqual(fouten,[]);
 } finally {if(browser)await browser.close();if(srv)await stop(srv.child);fs.rmSync(dir,{recursive:true,force:true});}
});
